import { describe, it, expect } from 'vitest';
import { stepVehicle, MAX_SPEED, type Vehicle } from '../../src/game/vehicle';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: 0, y: 0 }, { x: 500, y: 0 }] }],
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
    expect(MAX_SPEED).toBe(14);
  });
  it('offroad caps at 40% of max (5.6 m/s)', () => {
    const { v } = drive(v0(0, 100, Math.PI), 3);
    expect(surfaceAt(idx, v.pos)).toBe('offroad');
    expect(v.speed).toBeLessThanOrEqual(5.6 + 1e-6);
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
  it('steering while stopped does not move', () => {
    const { v } = drive(v0(50, 0), 1, 0, 1);
    expect(v.pos).toEqual({ x: 50, y: 0 });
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
