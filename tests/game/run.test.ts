import { describe, it, expect } from 'vitest';
import { startRun, stepRun, finishRun, goalArrow } from '../../src/game/run';
import { pickupTimeFor } from '../../src/game/orders';
import { scoreRun } from '../../src/game/score';
import { createFog, percentRevealed } from '../../src/game/fog';
import { createSpatialIndex, surfaceAt, roadAt } from '../../src/map/spatial';
import { loadFixtureMap } from '../fixtures';

const map = loadFixtureMap();
const index = createSpatialIndex(map);
const idle = { throttle: 0, steer: 0, honk: false };
const newRun = (seed = 1, level = 1) => startRun(map, index, createFog(map), seed, level);

describe('run', () => {
  it('starts pointing along the street, toward the pickup side', () => {
    for (let s = 0; s < 20; s++) {
      const r = newRun(s);
      const road = roadAt(index, r.vehicle.pos)!;
      const h = { x: Math.cos(r.vehicle.heading), y: Math.sin(r.vehicle.heading) };
      expect(Math.abs(h.x * road.dir.x + h.y * road.dir.y)).toBeCloseTo(1, 5);
      const toPickup = { x: r.targets.pickup.x - r.vehicle.pos.x, y: r.targets.pickup.y - r.vehicle.pos.y };
      expect(h.x * toPickup.x + h.y * toPickup.y).toBeGreaterThanOrEqual(0);
    }
  });

  it('starts on a road with the full timer', () => {
    for (let s = 0; s < 20; s++) {
      const r = newRun(s);
      expect(surfaceAt(index, r.vehicle.pos)).toBe('road');
      expect(r.phase).toBe('toPickup');
      const toPickup = Math.hypot(r.targets.pickup.x - r.vehicle.pos.x, r.targets.pickup.y - r.vehicle.pos.y);
      expect(r.timeLeftSec).toBe(r.order.timeLimitSec + pickupTimeFor(toPickup));
    }
  });
  it('a far pickup gets time to reach it (about 4 m/s in a straight line)', () => {
    expect(pickupTimeFor(150)).toBe(58);
    expect(pickupTimeFor(1000)).toBe(240);
    expect(pickupTimeFor(20)).toBe(40);
  });
  it('reaching pickup then dropoff delivers', () => {
    let r = newRun();
    r.vehicle.pos = { ...r.targets.pickup };
    r = stepRun(r, idle, 1 / 60, index);
    expect(r.phase).toBe('toDropoff');
    r.vehicle.pos = { ...r.targets.dropoff };
    r = stepRun(r, idle, 1 / 60, index);
    expect(r.phase).toBe('delivered');
    expect(scoreRun(finishRun(r)).stars).toBeGreaterThanOrEqual(1);
  });
  it('dropoff does not count before pickup', () => {
    let r = newRun();
    r.vehicle.pos = { ...r.targets.dropoff };
    r = stepRun(r, idle, 1 / 60, index);
    expect(r.phase).toBe('toPickup');
  });
  it('fails when the timer runs out', () => {
    let r = newRun();
    r.timeLeftSec = 0.01;
    r = stepRun(r, idle, 0.05, index);
    expect(r.phase).toBe('failed');
    expect(scoreRun(finishRun(r)).stars).toBe(0);
  });
  it('chaos events activate only after their start time', () => {
    let r = newRun(3, 5);
    const first = Math.min(...r.chaos.map(c => c.startAtSec));
    r.vehicle.pos = { x: 99999, y: 99999 }; // keep away from obstacles
    expect(r.chaos.every(c => !c.active)).toBe(true);
    while (r.elapsedSec + 0.05 < first) r = stepRun(r, idle, 0.05, index);
    expect(r.chaos.every(c => !c.active)).toBe(true);
    r = stepRun(r, idle, 0.05, index); r = stepRun(r, idle, 0.05, index);
    expect(r.chaos.some(c => c.active)).toBe(true);
  });
  it('reveals fog as it drives', () => {
    const r = stepRun(newRun(), idle, 1 / 60, index);
    expect(percentRevealed(r.fog)).toBeGreaterThan(0);
  });
  it('goal arrow points at the current target', () => {
    const r = newRun();
    r.vehicle.pos = { x: r.targets.pickup.x - 100, y: r.targets.pickup.y };
    expect(goalArrow(r)).toBeCloseTo(0);
  });
  it('pressing into a wall costs at most one bump per second', () => {
    let r = newRun();
    const b = map.areas.find(a => a.kind === 'building')!;
    const minX = Math.min(...b.ring.map(p => p.x));
    const cy = b.ring.reduce((s, p) => s + p.y, 0) / b.ring.length;
    r.vehicle = { pos: { x: minX - 2, y: cy }, heading: 0, speed: 5, wobbleSec: 0 };
    r.chaos = []; r.chaosStarted = [];
    const before = r.timeLeftSec;
    for (let i = 0; i < 120; i++) r = stepRun(r, { throttle: 1, steer: 0, honk: false }, 1 / 60, index);
    expect(before - r.timeLeftSec).toBeLessThanOrEqual(2 + 3 * 2 + 0.01);
    expect(r.packageMood).toBeGreaterThanOrEqual(100 - 3 * 5);
  });
  const atWall = (speed: number) => {
    const r = newRun();
    const b = map.areas.find(a => a.kind === 'building')!;
    const minX = Math.min(...b.ring.map(p => p.x));
    const cy = b.ring.reduce((s, p) => s + p.y, 0) / b.ring.length;
    r.vehicle = { pos: { x: minX - 0.5, y: cy }, heading: 0, speed, wobbleSec: 0 };
    r.chaos = []; r.chaosStarted = [];
    return r;
  };
  it('nudging a wall at walking pace is free', () => {
    let r = atWall(0);
    const before = r.timeLeftSec;
    for (let i = 0; i < 120; i++) r = stepRun(r, { throttle: 1, steer: 0, honk: false }, 1 / 60, index);
    expect(before - r.timeLeftSec).toBeCloseTo(2, 1);
    expect(r.packageMood).toBe(100);
  });
  it('a real crash still costs time and mood', () => {
    let r = atWall(10);
    const before = r.timeLeftSec;
    for (let i = 0; i < 10; i++) r = stepRun(r, { throttle: 1, steer: 0, honk: false }, 1 / 60, index);
    expect(before - r.timeLeftSec).toBeGreaterThan(1);
    expect(r.packageMood).toBeLessThan(100);
  });
  it('low frame rates cover the same distance as 60 fps', () => {
    const drive = (fps: number) => {
      let r = newRun(7);
      r.chaos = []; r.chaosStarted = [];
      r.vehicle = { pos: { x: -400, y: map.roads.find(x => x.id === 'w100')!.pts[0].y }, heading: 0, speed: 0, wobbleSec: 0 };
      const x0 = r.vehicle.pos.x;
      for (let i = 0; i < 3 * fps; i++) r = stepRun(r, { throttle: 1, steer: 0, honk: false }, 1 / fps, index);
      return r.vehicle.pos.x - x0;
    };
    const d60 = drive(60), d10 = drive(10);
    expect(d60).toBeGreaterThan(15);
    expect(Math.abs(d10 - d60) / d60).toBeLessThan(0.1);
  });
  it('finished runs ignore further steps', () => {
    let r = newRun();
    r.timeLeftSec = 0.01;
    r = stepRun(r, idle, 0.05, index);
    const t = r.timeLeftSec;
    r = stepRun(r, { throttle: 1, steer: 0, honk: false }, 0.05, index);
    expect(r.timeLeftSec).toBe(t);
  });
});
