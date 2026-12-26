import { describe, it, expect } from 'vitest';
import { stepVehicle, MAX_SPEED, type Vehicle } from '../../src/game/vehicle';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  // The road stops short of the wall: a building across a road's middle is a passage, not a wall.
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: 0, y: 0 }, { x: 180, y: 0 }] }],
  areas: [{ id: 'wall', kind: 'building', ring: [{ x: 200, y: -20 }, { x: 202, y: -20 }, { x: 202, y: 20 }, { x: 200, y: 20 }] }],
  pois: [],
};
const idx = createSpatialIndex(map);
const v0 = (x: number, y: number, heading = 0, speed = 0): Vehicle => ({ pos: { x, y }, heading, speed, wobbleSec: 0 });
const drive = (v: Vehicle, secs: number, throttle = 1, steer = 0) => {
  let bumped = false;
  for (let t = 0; t < secs * 60; t++) { const r = stepVehicle(v, { throttle, steer }, 1 / 60, idx); v = r.v; bumped ||= r.bumped; }
  return { v, bumped };
};

describe('stepVehicle', () => {
  it('reaches near max speed on road in 3 s', () => {
    expect(drive(v0(0, 0), 3).v.speed).toBeGreaterThan(MAX_SPEED * 0.9);
    expect(MAX_SPEED).toBe(20);
  });
  it('top speed follows the pedal: half throttle settles near half speed', () => {
    const { v } = drive(v0(0, 0), 6, 0.5);
    expect(v.speed).toBeGreaterThan(MAX_SPEED * 0.5 - 0.5);
    expect(v.speed).toBeLessThan(MAX_SPEED * 0.5 + 0.5);
  });
  it('easing off the pedal at speed slows you down', () => {
    const { v } = drive(v0(0, 0, 0, 14), 4, 0.3);
    expect(v.speed).toBeLessThan(MAX_SPEED * 0.3 + 0.5);
  });
  it('offroad caps at 40% of max (8 m/s)', () => {
    const { v } = drive(v0(0, 100, Math.PI), 3);
    expect(surfaceAt(idx, v.pos)).toBe('offroad');
    expect(v.speed).toBeLessThanOrEqual(8 + 1e-6);
  });
  it('never ends inside a building and reports the bump', () => {
    let v = v0(170, 0, 0, 14), bumped = false;
    for (let t = 0; t < 180; t++) {
      const r = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, idx);
      v = r.v; bumped ||= r.bumped;
      expect(surfaceAt(idx, v.pos)).not.toBe('building');
    }
    expect(bumped).toBe(true);
    expect(v.pos.x).toBeLessThan(200);
  });
  it('a huge dt does not tunnel through a 2 m wall', () => {
    const { v } = stepVehicle(v0(190, 0, 0, 14), { throttle: 1, steer: 0 }, 2, idx);
    expect(v.pos.x).toBeLessThan(200);
  });
  it('bumping sets a wobble', () => {
    const { v, bumped } = stepVehicle(v0(199.9, 0, 0, 10), { throttle: 1, steer: 0 }, 1 / 60, idx);
    expect(bumped).toBe(true);
    expect(v.wobbleSec).toBeCloseTo(0.6);
    expect(v.speed).toBeLessThan(0);
  });
  it('a slow nudge into a wall does not wobble', () => {
    const { v, bumped } = stepVehicle(v0(199.99, 0, 0, 2), { throttle: 1, steer: 0 }, 1 / 60, idx);
    expect(bumped).toBe(true);
    expect(v.wobbleSec).toBe(0);
  });
  it('steering while stopped does not move', () => {
    const { v } = drive(v0(50, 0), 1, 0, 1);
    expect(v.pos).toEqual({ x: 50, y: 0 });
  });
  it('can turn on the spot when stopped', () => {
    const { v } = drive(v0(50, 0), 1, 0, 1);
    expect(v.heading).toBeGreaterThan(Math.PI / 2);
  });
  it('a scooter that starts inside a building can drive out', () => {
    let v = v0(201, 0, 0, 0);
    for (let i = 0; i < 60; i++) v = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, idx).v;
    expect(v.pos.x).toBeGreaterThan(202);
  });
  it('rain (low grip) turns less than dry', () => {
    const dry = stepVehicle(v0(50, 0, 0, 10), { throttle: 0, steer: 1 }, 0.05, idx).v.heading;
    const wet = stepVehicle(v0(50, 0, 0, 10), { throttle: 0, steer: 1 }, 0.05, idx, { grip: 0.4, speedMul: 1 }).v.heading;
    expect(Math.abs(wet)).toBeLessThan(Math.abs(dry));
  });
});

describe('easier driving', () => {
  // A long wall along y = 8..10 beside an open area, for glancing hits.
  const m2: MapData = {
    center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
    roads: [{ id: 'r', cls: 'major', widthM: 20, roundabout: false, pts: [{ x: 0, y: 0 }, { x: 500, y: 0 }] }],
    areas: [{ id: 'side', kind: 'building', ring: [{ x: 0, y: 8 }, { x: 500, y: 8 }, { x: 500, y: 10 }, { x: 0, y: 10 }] }],
    pois: [],
  };
  const idx2 = createSpatialIndex(m2);

  it('a glancing hit slides along the wall without a bump', () => {
    let v = v0(50, 7, 0.5, 10), bumped = false;
    for (let t = 0; t < 30; t++) { const r = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, idx2); v = r.v; bumped ||= r.bumped; }
    expect(bumped).toBe(false);
    expect(v.pos.x).toBeGreaterThan(54);
    expect(surfaceAt(idx2, v.pos)).not.toBe('building');
    expect(v.speed).toBeGreaterThan(5);
  });
  it('a head-on hit still bumps', () => {
    let bumped = false, v = v0(50, 5, Math.PI / 2, 10);
    for (let t = 0; t < 30; t++) { const r = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, idx2); v = r.v; bumped ||= r.bumped; }
    expect(bumped).toBe(true);
  });
  it('turns usefully at low speed (3 m/s)', () => {
    const { v } = stepVehicle(v0(50, 0, 0, 3), { throttle: 0, steer: 1 }, 0.05, idx);
    expect(v.heading).toBeGreaterThan(0.1);
  });
  it('lines up with the street when not steering', () => {
    const { v } = drive(v0(20, 0, 0.25, 8), 1);
    expect(Math.abs(v.heading)).toBeLessThan(0.08);
  });
  it('does not fight the player when they steer', () => {
    const { v } = drive(v0(20, 0, 0, 8), 0.3, 1, 1);
    expect(v.heading).toBeGreaterThan(0.5);
  });
  it('does not align when crossing a street at a steep angle', () => {
    const { v } = drive(v0(20, -3, 1.2, 8), 0.2);
    expect(v.heading).toBeCloseTo(1.2, 5);
  });
});

import { keysToDrive } from '../../src/input/joystick';
describe('getting unstuck', () => {
  it('nose against a wall, pressing the other way drives you out within 3 s (offroad here)', () => {
    let v = v0(199, 0, 0, 0), bumps = 0;
    for (let t = 0; t < 180; t++) {
      const r = stepVehicle(v, keysToDrive({ up: false, down: false, left: true, right: false }, v.heading), 1 / 60, idx);
      v = r.v; if (r.bumped) bumps++;
    }
    expect(v.pos.x).toBeLessThan(192);
    expect(bumps).toBeLessThanOrEqual(1);
  });
  it('with fly it passes through a building', () => {
    let v: Vehicle = { pos: { x: 190, y: 0 }, heading: 0, speed: 10, wobbleSec: 0 };
    for (let i = 0; i < 120; i++) v = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, idx, { grip: 1, speedMul: 1, fly: true }).v;
    expect(v.pos.x).toBeGreaterThan(203);   // the wall is x 200–202
  });
  it('the edge of the drawn map (60 m past its bounds) is a wall: you cannot drive off into nothing', () => {
    // bounds 600 × 300: the drawn map ends at x = ±360, y = ±210.
    let { v, bumped } = drive(v0(0, 100, Math.PI / 2), 30);
    expect(v.pos.y).toBeLessThanOrEqual(210);
    expect(v.pos.y).toBeGreaterThan(200);
    expect(bumped).toBe(true);
    ({ v } = drive(v0(-100, 100, Math.PI * 0.75), 40));     // at an angle: slides along it, still inside
    expect(Math.abs(v.pos.x)).toBeLessThanOrEqual(360);
    expect(Math.abs(v.pos.y)).toBeLessThanOrEqual(210);
  });
  it('flying does not get past the map edge either', () => {
    let v = v0(0, 100, Math.PI / 2);
    for (let i = 0; i < 1800; i++) v = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, idx, { grip: 1, speedMul: 1, fly: true }).v;
    expect(v.pos.y).toBeLessThanOrEqual(210);
    expect(v.pos.y).toBeGreaterThan(200);                     // it really got there
  });
});

describe('tight streets at an angle', () => {
  // A straight 4 m lane between two rows of houses, turned by `rad`.
  const lane = (rad: number) => {
    const at = (x: number, y: number) => ({ x: x * Math.cos(rad) - y * Math.sin(rad), y: x * Math.sin(rad) + y * Math.cos(rad) });
    const row = (id: string, y0: number, y1: number) => ({ id, kind: 'building' as const, ring: [at(-150, y0), at(150, y0), at(150, y1), at(-150, y1)] });
    const m: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 600 }, pois: [], areas: [row('l', 2.2, 12), row('r', -12, -2.2)],
      roads: [{ id: 'r', cls: 'alley', widthM: 4, roundabout: false, pts: [at(-150, 0), at(150, 0)] }] };
    return { index: createSpatialIndex(m), at };
  };
  const angles = [0, 0.3, Math.PI / 4, 1.1, Math.PI / 2, 2.5];

  it.each(angles)('brushing a wall slides along it, never throws you back (street at %f rad)', rad => {
    const { index, at } = lane(rad);
    for (const off of [-0.7, -0.4, 0.4, 0.7]) {
      let v: Vehicle = { pos: at(-100, 0), heading: rad + off, speed: 12, wobbleSec: 0 };
      for (let t = 0; t < 90; t++) {
        const r = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, index); v = r.v;
        expect(r.bumped).toBe(false);
        expect(surfaceAt(index, v.pos)).not.toBe('building');
      }
      expect(Math.hypot(v.pos.x - at(-100, 0).x, v.pos.y - at(-100, 0).y)).toBeGreaterThan(14);
      expect(Math.abs(Math.sin(v.heading - rad))).toBeLessThan(0.15);   // and it points down the street again
    }
  });
  it.each(angles)('straight into a wall is still a crash (street at %f rad)', rad => {
    const { index } = lane(rad);
    let v: Vehicle = { pos: { x: 0, y: 0 }, heading: rad + Math.PI / 2, speed: 10, wobbleSec: 0 }, bumped = false;
    for (let t = 0; t < 30; t++) { const r = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, index); v = r.v; bumped ||= r.bumped; }
    expect(bumped).toBe(true);
  });
  it.each(angles)('nose against a wall, just holding go brings you round and down the street (street at %f rad)', rad => {
    const { index, at } = lane(rad);
    for (const off of [-1.5, 1.5]) {
      let v: Vehicle = { pos: at(0, 0), heading: rad + off, speed: 5, wobbleSec: 0 };
      for (let t = 0; t < 240; t++) v = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, index).v;
      expect(Math.hypot(v.pos.x, v.pos.y)).toBeGreaterThan(15);
    }
  });
  it('hands off in a narrow street, you drift to its middle; in a wide one you keep your side', () => {
    const { index, at } = lane(0.3);
    let v: Vehicle = { pos: at(-100, 1.5), heading: 0.3, speed: 12, wobbleSec: 0 };
    for (let t = 0; t < 120; t++) v = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, index).v;
    expect(Math.abs(-v.pos.x * Math.sin(0.3) + v.pos.y * Math.cos(0.3))).toBeLessThan(0.5);
    expect(drive(v0(20, 3, 0, 8), 2).v.pos.y).toBeCloseTo(3, 5);
  });
});
