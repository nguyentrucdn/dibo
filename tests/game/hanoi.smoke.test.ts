import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { MapData } from '../../src/map/types';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import { createFog } from '../../src/game/fog';
import { startRun, poiTarget } from '../../src/game/run';

const map: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const facts: Record<string, unknown> = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.facts.json', 'utf8'));
const index = createSpatialIndex(map);

describe('Hanoi Old Quarter data', () => {
  it('starts runs on roads for many seeds', () => {
    for (let s = 0; s < 30; s++) {
      const r = startRun(map, index, createFog(map), s, 1 + (s % 8));
      expect(surfaceAt(index, r.vehicle.pos)).toBe('road');
      expect(r.chaos.length).toBeGreaterThanOrEqual(1);
    }
  }, 30_000);
  it('start points from the review (seeds 289, 1028) are on a road', () => {
    for (const s of [289, 1028]) expect(surfaceAt(index, startRun(map, index, createFog(map), s, 1).vehicle.pos)).toBe('road');
  }, 30_000);
  it('every POI target is on a drivable road, and every fact POI is reachable', () => {
    for (const p of map.pois) {
      const t = poiTarget(index, p, p.id in facts);
      if (t) expect(surfaceAt(index, t), p.name).toBe('road');
    }
    for (const id of Object.keys(facts)) expect(poiTarget(index, map.pois.find(p => p.id === id)!, true), id).not.toBeNull();
  }, 30_000);
  it('every fact id exists as a POI', () => {
    const ids = new Set(map.pois.map(p => p.id));
    for (const id of Object.keys(facts)) expect(ids.has(id), id).toBe(true);
  });
});
