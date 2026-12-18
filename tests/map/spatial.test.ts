import { describe, it, expect } from 'vitest';
import { createSpatialIndex, surfaceAt, nearestRoadPoint, nearestDrivablePoint, roadAt, streetNameAt } from '../../src/map/spatial';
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
  it('a street passing under a building keeps a drivable lane down its middle', () => {
    expect(surfaceAt(idx, { x: 92, y: 0 })).toBe('road');
    expect(surfaceAt(idx, { x: 92, y: 1.4 })).toBe('road');
  });
  it('building beats road away from the centre line', () => {
    expect(surfaceAt(idx, { x: 92, y: 1.8 })).toBe('building');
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

describe('roadAt / streetNameAt', () => {
  const m: MapData = {
    center: { lat: 0, lon: 0 }, bounds: { w: 200, h: 200 },
    roads: [
      { id: 'a', cls: 'minor', widthM: 8, roundabout: false, name: 'Hàng Bạc', pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }] },
      { id: 'b', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 0, y: 50 }, { x: 0, y: 150 }] },
    ],
    areas: [], pois: [],
  };
  const ix = createSpatialIndex(m);
  it('gives the road and its direction under a point', () => {
    const r = roadAt(ix, { x: 40, y: 2 });
    expect(r?.road.id).toBe('a');
    expect(Math.abs(r!.dir.x)).toBeCloseTo(1);
  });
  it('is null away from roads', () => {
    expect(roadAt(ix, { x: 40, y: 30 })).toBeNull();
  });
  it('names the street you are on, or a nearby one', () => {
    expect(streetNameAt(ix, { x: 40, y: 2 })).toBe('Hàng Bạc');
    expect(streetNameAt(ix, { x: 40, y: 12 })).toBe('Hàng Bạc');
    expect(streetNameAt(ix, { x: 40, y: 40 })).toBeNull();
  });
  it('is null on an unnamed street', () => {
    expect(streetNameAt(ix, { x: 0, y: 100 })).toBeNull();
  });
});

describe('bridges', () => {
  const m: MapData = {
    center: { lat: 0, lon: 0 }, bounds: { w: 200, h: 200 },
    roads: [{ id: 'bridge', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 50, y: -50 }, { x: 50, y: 50 }] }],
    areas: [{ id: 'canal', kind: 'water', ring: sq(0, -10, 100, 10) }],
    pois: [],
  };
  const ix = createSpatialIndex(m);
  it('a road over water (a bridge) is drivable', () => expect(surfaceAt(ix, { x: 50, y: 0 })).toBe('road'));
  it('the canal beside the bridge is still water', () => expect(surfaceAt(ix, { x: 30, y: 0 })).toBe('water'));
});
