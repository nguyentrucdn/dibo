import { describe, it, expect } from 'vitest';
import { createSpatialIndex, surfaceAt, nearestRoadPoint, nearestDrivablePoint } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const sq = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 200, h: 200 },
  roads: [{ id: 'r1', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }] }],
  areas: [
    { id: 'b1', kind: 'building', ring: sq(20, 20, 30, 30) },
    { id: 'w1', kind: 'water', ring: sq(60, 20, 80, 40) },
    { id: 'b2', kind: 'building', ring: sq(90, -2, 95, 2) }, // overlaps road
  ],
  pois: [],
};
const idx = createSpatialIndex(map);

describe('surfaceAt', () => {
  it('road on centerline and within half width', () => {
    expect(surfaceAt(idx, { x: 50, y: 0 })).toBe('road');
    expect(surfaceAt(idx, { x: 50, y: 3.9 })).toBe('road');
  });
  it('offroad just beyond half width', () => {
    expect(surfaceAt(idx, { x: 50, y: 4.1 })).toBe('offroad');
  });
  it('building and water inside polygons', () => {
    expect(surfaceAt(idx, { x: 25, y: 25 })).toBe('building');
    expect(surfaceAt(idx, { x: 70, y: 30 })).toBe('water');
  });
  it('building beats road where they overlap', () => {
    expect(surfaceAt(idx, { x: 92, y: 0 })).toBe('building');
  });
  it('far outside the map is offroad', () => {
    expect(surfaceAt(idx, { x: -5000, y: 9000 })).toBe('offroad');
  });
});

describe('nearestRoadPoint', () => {
  it('projects onto the segment', () => {
    const r = nearestRoadPoint(idx, { x: 50, y: 10 });
    expect(r.roadId).toBe('r1');
    expect(r.p.x).toBeCloseTo(50); expect(r.p.y).toBeCloseTo(0); expect(r.dist).toBeCloseTo(10);
  });
  it('works for points far from any road', () => {
    const r = nearestRoadPoint(idx, { x: 500, y: 500 });
    expect(r.p).toEqual({ x: 100, y: 0 });
  });
});

describe('nearestDrivablePoint', () => {
  it('skips road stretches covered by a building', () => {
    const r = nearestDrivablePoint(idx, { x: 92, y: 6 }, 60)!;
    expect(surfaceAt(idx, r.p)).toBe('road');
  });
  it('returns null when nothing drivable is within range', () => {
    expect(nearestDrivablePoint(idx, { x: 500, y: 500 }, 60)).toBeNull();
  });
});
