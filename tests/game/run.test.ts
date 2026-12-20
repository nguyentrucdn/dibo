import { describe, it, expect } from 'vitest';
import { startRun, stepRun, isOver, goalArrows, type RunState } from '../../src/game/run';
import { pickupTimeFor, timeLimitFor } from '../../src/game/orders';
import { QUESTS } from '../../src/game/quests';
import { createFog, percentRevealed } from '../../src/game/fog';
import { createSpatialIndex, surfaceAt, roadAt, nearestRoadPoint } from '../../src/map/spatial';
import { loadFixtureMap } from '../fixtures';

const map = loadFixtureMap();
const index = createSpatialIndex(map);
const idle = { throttle: 0, steer: 0, honk: false };
const env = { map, index, featured: new Set<string>(), level: 1 };
const newRun = (seed = 1, level = 1) => startRun({ ...env, level }, createFog(map), seed, 'classic');
const stop = (r: RunState, id: string) => r.quest.stops.find(s => s.id === id)!;
const step = (r: RunState, dt = 1 / 60, input = idle) => stepRun(r, input, dt, env);

describe('run', () => {
  it('starts pointing along the street, toward the pickup side', () => {
    for (let s = 0; s < 20; s++) {
      const r = newRun(s);
      const road = roadAt(index, r.vehicle.pos)!;
      const h = { x: Math.cos(r.vehicle.heading), y: Math.sin(r.vehicle.heading) };
      expect(Math.abs(h.x * road.dir.x + h.y * road.dir.y)).toBeCloseTo(1, 5);
      const toPickup = { x: stop(r, 'pickup').target.x - r.vehicle.pos.x, y: stop(r, 'pickup').target.y - r.vehicle.pos.y };
      expect(h.x * toPickup.x + h.y * toPickup.y).toBeGreaterThanOrEqual(0);
    }
  });

  it('starts on a road with the full timer', () => {
    for (let s = 0; s < 20; s++) {
      const r = newRun(s);
      expect(surfaceAt(index, r.vehicle.pos)).toBe('road');
      expect(stop(r, 'pickup').status).toBe('active');
      const p = stop(r, 'pickup'), d = stop(r, 'dropoff');
      const toPickup = Math.hypot(p.target.x - r.vehicle.pos.x, p.target.y - r.vehicle.pos.y);
      const order = Math.hypot(p.poi.pos.x - d.poi.pos.x, p.poi.pos.y - d.poi.pos.y);
      expect(r.quest.timeLeftSec).toBe(timeLimitFor(order) + pickupTimeFor(toPickup));
      expect(r.quest.totalTimeSec).toBe(r.quest.timeLeftSec);
    }
  });
  it('a far pickup gets time to reach it (about 4 m/s in a straight line)', () => {
    expect(pickupTimeFor(150)).toBe(58);
    expect(pickupTimeFor(1000)).toBe(240);
    expect(pickupTimeFor(20)).toBe(40);
  });
  it('reaching pickup then dropoff delivers', () => {
    let r = newRun();
    r.vehicle.pos = { ...stop(r, 'pickup').target };
    r = step(r);
    expect(stop(r, 'pickup').status).toBe('done');
    expect(stop(r, 'dropoff').status).toBe('active');
    r.vehicle.pos = { ...stop(r, 'dropoff').target };
    r = step(r);
    expect(r.quest.over).toBe('complete');
    expect(QUESTS.classic.result(r.quest, r.packageMood).stars).toBeGreaterThanOrEqual(1);
  });
  it('dropoff does not count before pickup', () => {
    let r = newRun();
    r.vehicle.pos = { ...stop(r, 'dropoff').target };
    r = step(r);
    expect(stop(r, 'dropoff').status).toBe('waiting');
    expect(isOver(r)).toBe(false);
  });
  it('fails when the timer runs out', () => {
    let r = newRun();
    r.quest.timeLeftSec = 0.01;
    r = step(r, 0.05);
    expect(r.quest.over).toBe('timeout');
    expect(QUESTS.classic.result(r.quest, r.packageMood).stars).toBe(0);
  });
  it('chaos events activate only after their start time', () => {
    let r = newRun(3, 5);
    const first = Math.min(...r.chaos.map(c => c.startAtSec));
    r.vehicle.pos = { x: 99999, y: 99999 }; // keep away from obstacles
    expect(r.chaos.every(c => !c.active)).toBe(true);
    while (r.elapsedSec + 0.05 < first) r = step(r, 0.05);
    expect(r.chaos.every(c => !c.active)).toBe(true);
    r = step(r, 0.05); r = step(r, 0.05);
    expect(r.chaos.some(c => c.active)).toBe(true);
  });
  it('reveals fog as it drives', () => {
    const r = step(newRun());
    expect(percentRevealed(r.fog)).toBeGreaterThan(0);
  });
  it('goalArrows: one per active stop, angle and distance from the scooter', () => {
    const r = newRun(3); const p = stop(r, 'pickup').target;
    r.vehicle.pos = { x: p.x - 100, y: p.y };
    expect(goalArrows(r)).toEqual([{ angle: 0, distM: 100, role: 'pickup', num: 0 }]);
  });
  it('same seed, same run (quest logic is deterministic)', () => {
    expect(JSON.stringify(newRun(9).quest)).toBe(JSON.stringify(newRun(9).quest));
  });
  it('pressing into a wall costs at most one bump per second', () => {
    let r = newRun();
    const b = map.areas.find(a => a.kind === 'building')!;
    const minX = Math.min(...b.ring.map(p => p.x));
    const cy = b.ring.reduce((s, p) => s + p.y, 0) / b.ring.length;
    r.vehicle = { pos: { x: minX - 2, y: cy }, heading: 0, speed: 5, wobbleSec: 0 };
    r.chaos = []; r.chaosStarted = [];
    const before = r.quest.timeLeftSec;
    for (let i = 0; i < 120; i++) r = step(r, 1 / 60, { throttle: 1, steer: 0, honk: false });
    expect(before - r.quest.timeLeftSec).toBeLessThanOrEqual(2 + 3 * 2 + 0.01);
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
    const before = r.quest.timeLeftSec;
    for (let i = 0; i < 120; i++) r = step(r, 1 / 60, { throttle: 1, steer: 0, honk: false });
    expect(before - r.quest.timeLeftSec).toBeCloseTo(2, 1);
    expect(r.packageMood).toBe(100);
  });
  it('a real crash still costs time and mood', () => {
    let r = atWall(10);
    const before = r.quest.timeLeftSec;
    for (let i = 0; i < 10; i++) r = step(r, 1 / 60, { throttle: 1, steer: 0, honk: false });
    expect(before - r.quest.timeLeftSec).toBeGreaterThan(1);
    expect(r.packageMood).toBeLessThan(100);
  });
  it('low frame rates cover the same distance as 60 fps', () => {
    const drive = (fps: number) => {
      let r = newRun(7);
      r.chaos = []; r.chaosStarted = [];
      r.vehicle = { pos: { x: -400, y: map.roads.find(x => x.id === 'w100')!.pts[0].y }, heading: 0, speed: 0, wobbleSec: 0 };
      const x0 = r.vehicle.pos.x;
      for (let i = 0; i < 3 * fps; i++) r = step(r, 1 / fps, { throttle: 1, steer: 0, honk: false });
      return r.vehicle.pos.x - x0;
    };
    const d60 = drive(60), d10 = drive(10);
    expect(d60).toBeGreaterThan(15);
    expect(Math.abs(d10 - d60) / d60).toBeLessThan(0.1);
  });
  it('finished runs ignore further steps', () => {
    let r = newRun();
    r.quest.timeLeftSec = 0.01;
    r = step(r, 0.05);
    const t = r.quest.timeLeftSec;
    r = step(r, 0.05, { throttle: 1, steer: 0, honk: false });
    expect(r.quest.timeLeftSec).toBe(t);
  });
});

import { readFileSync } from 'node:fs';
import type { MapData } from '../../src/map/types';
describe('combo through the run loop', () => {
  const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
  const henv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set<string>(), level: 5 };
  const active = (r: RunState) => r.quest.stops.find(s => s.status === 'active')!;
  const reach = (r: RunState) => { r.vehicle.pos = { ...active(r).target }; return stepRun(r, idle, 1 / 60, henv); };
  it('combo: mood resets each order; unstarted chaos is dropped, started chaos carries on', () => {
    let r = startRun(henv, createFog(hanoi), 11, 'combo');
    expect(r.chaos.length).toBeGreaterThanOrEqual(2);
    r.chaosStarted[0] = true; r.chaos[0].active = true;
    const started = r.chaos[0], unstarted = r.chaos.slice(1);
    r.packageMood = 40;
    r = reach(r); r = reach(r);                       // pickup, then dropoff → next order
    expect(r.quest.counters.chain).toBe(1);
    expect(r.packageMood).toBe(100);
    expect(r.chaos).toContain(started);
    for (const u of unstarted) expect(r.chaos).not.toContain(u);
    expect(r.chaos.length).toBe(r.chaosStarted.length);
    for (const ev of r.chaos) if (ev !== started) expect(ev.startAtSec).toBeGreaterThanOrEqual(r.elapsedSec);
  });
  it('combo: after 10 deliveries chaos stays bounded (≤ 3 new + those still active)', () => {
    let r = startRun(henv, createFog(hanoi), 12, 'combo');
    for (let i = 0; i < 10; i++) { r = reach(r); r = reach(r); }
    expect(r.quest.counters.chain).toBe(10);
    expect(r.chaos.filter((_, i) => !r.chaosStarted[i]).length).toBeLessThanOrEqual(3);
    expect(r.chaos.length).toBeLessThanOrEqual(3 + r.chaosStarted.filter(x => x).length);
  });
});

describe('combo chaos over a long chain (review fix)', () => {
  const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
  const henv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set<string>(), level: 6 };
  const active = (r: RunState) => r.quest.stops.find(s => s.status === 'active')!;
  it('after 10 orders with time passing: at most one giant cat, and spent events are cleared', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let r = startRun(henv, createFog(hanoi), seed, 'combo');
      for (let i = 0; i < 10; i++) {
        // Let every pending event start (park far away so nothing is bumped), then finish the order.
        const until = Math.max(r.elapsedSec, ...r.chaos.map(c => c.startAtSec)) + 0.2;
        const parked = { x: 99999, y: 99999 };
        while (r.elapsedSec < until) { r.vehicle.pos = { ...parked }; r.quest.timeLeftSec = 999; r = stepRun(r, idle, 0.1, henv); }
        r.vehicle.pos = { ...active(r).target }; r = stepRun(r, idle, 1 / 60, henv);
        r.vehicle.pos = { ...active(r).target }; r = stepRun(r, idle, 1 / 60, henv);
      }
      expect(r.quest.counters.chain).toBe(10);
      const cats = r.chaos.filter((c, i) => c.kind === 'giantCat' && r.chaosStarted[i] && c.active && c.obstacles.length > 0);
      expect(cats.length, `seed ${seed}`).toBeLessThanOrEqual(1);
      const spent = r.chaos.filter((c, i) => r.chaosStarted[i] && (!c.active || c.obstacles.length === 0));
      expect(spent, `seed ${seed}`).toHaveLength(0);
    }
  });
});

describe('run hooks used by the street race', () => {
  const hanoi = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
  const henv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set<string>(), level: 1 };
  const go = { throttle: 1, steer: 0, honk: false };
  const race = () => startRun(henv, createFog(hanoi), 1, 'race');
  it('holding (the countdown) freezes the vehicle and the clock but still ticks the quest', () => {
    const r = race(), at = { ...r.vehicle.pos }, left = r.quest.timeLeftSec;
    for (let i = 0; i < 120; i++) stepRun(r, go, 1 / 60, henv);
    expect(r.vehicle.pos).toEqual(at);
    expect(r.quest.timeLeftSec).toBe(left);
    expect(r.quest.race!.countdown).toBeCloseTo(1, 1);
    for (let i = 0; i < 150; i++) stepRun(r, go, 1 / 60, henv);   // 1 s more countdown, then 1.5 s driving
    expect(Math.hypot(r.vehicle.pos.x - at.x, r.vehicle.pos.y - at.y)).toBeGreaterThan(1);
  });
  it('noTimePenalties: crashes cost no seconds', () => {
    const r = race();
    for (let i = 0; i < 200; i++) stepRun(r, idle, 1 / 60, henv);
    // A building right on the street edge: ram it at full speed, five times (a crash costs 2 s elsewhere).
    const wall = hanoi.areas.find((a: { kind: string; ring: { x: number; y: number }[] }) => {
      if (a.kind !== 'building') return false;
      const c = a.ring[0], p = nearestRoadPoint(henv.index, c);
      return p.dist > 1.5 && p.dist < 4;
    });
    const ring: { x: number; y: number }[] = wall.ring;
    const corner = { x: ring.reduce((t, p) => t + p.x, 0) / ring.length, y: ring.reduce((t, p) => t + p.y, 0) / ring.length };
    const road = nearestRoadPoint(henv.index, corner).p;
    const left = r.quest.timeLeftSec, startedAt = r.elapsedSec;
    let crashes = 0;
    for (let k = 0; k < 5; k++) {
      r.vehicle = { pos: { ...road }, heading: Math.atan2(corner.y - road.y, corner.x - road.x), speed: 14, wobbleSec: 0 };
      const before = r.bumpCooldownSec;
      for (let i = 0; i < 72; i++) { stepRun(r, { throttle: 1, steer: 0, honk: false }, 1 / 60, henv); if (r.bumpCooldownSec > before + 0.5) { crashes++; break; } }
      for (let i = 0; i < 70; i++) stepRun(r, idle, 1 / 60, henv);
    }
    expect(crashes).toBeGreaterThanOrEqual(3);
    const elapsed = r.elapsedSec - startedAt;
    expect(left - r.quest.timeLeftSec).toBeCloseTo(elapsed, 1);
  });
  it('arriveM sets the stop radius: 13 m from a gate is not there yet, 11 m is', () => {
    const r = race();
    for (let i = 0; i < 200; i++) stepRun(r, idle, 1 / 60, henv);
    const g = r.quest.stops[0];
    r.vehicle.pos = { x: g.target.x + 13, y: g.target.y }; r.vehicle.speed = 0;
    stepRun(r, idle, 1 / 60, henv); expect(g.status).toBe('active');
    r.vehicle.pos = { x: g.target.x + 11, y: g.target.y }; r.vehicle.speed = 0;
    stepRun(r, idle, 1 / 60, henv); expect(g.status).toBe('done');
  });

  it('goalArrows, Runaway pup: an arrow to the last woof heard; once the pup is close, to the pup itself', () => {
    const r = startRun(env, createFog(map), 3, 'pup');
    const p = r.quest.pup!, me = r.vehicle.pos;
    expect(goalArrows(r)).toEqual([]);                       // nothing heard yet
    p.heard = { x: me.x + 120, y: me.y };
    p.pos = { x: me.x + 130, y: me.y };
    expect(goalArrows(r)).toEqual([{ angle: 0, distM: 120, role: 'woof', num: 0 }]);
    p.pos = { x: me.x, y: me.y + 40 };                       // close (it may still be off a phone screen): point at it
    expect(goalArrows(r)).toEqual([{ angle: Math.PI / 2, distM: 40, role: 'pup', num: 0 }]);
  });
});
