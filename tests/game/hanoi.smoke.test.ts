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
      const r = startRun({ map, index, featured: new Set(), level: 1 + (s % 8) }, createFog(map), s, 'classic');
      expect(surfaceAt(index, r.vehicle.pos)).toBe('road');
      expect(r.chaos.length).toBeGreaterThanOrEqual(1);
    }
  }, 30_000);
  it('start points from the review (seeds 289, 1028) are on a road', () => {
    for (const s of [289, 1028]) expect(surfaceAt(index, startRun({ map, index, featured: new Set(), level: 1 }, createFog(map), s, 'classic').vehicle.pos)).toBe('road');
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

import { CITIES } from '../../src/map/cities';
describe('every city', () => {
  for (const city of CITIES) {
    it(`${city.name}: loads, starts runs on a road, and its facts point at real places`, () => {
      const map = JSON.parse(readFileSync(`public/${city.dataUrl}`, 'utf8'));
      const facts = JSON.parse(readFileSync(`public/${city.factsUrl}`, 'utf8')) as Record<string, unknown>;
      const ids = new Set(map.pois.map((p: { id: string }) => p.id));
      for (const id of Object.keys(facts)) expect(ids.has(id), id).toBe(true);
      const index = createSpatialIndex(map);
      for (let seed = 0; seed < 15; seed++) {
        const r = startRun({ map, index, featured: new Set(Object.keys(facts)), level: 1 }, createFog(map), seed, 'classic');
        expect(surfaceAt(index, r.vehicle.pos)).toBe('road');
        for (const st of r.quest.stops) expect(surfaceAt(index, st.target)).toBe('road');
      }
    }, 60_000);
  }
});

import { stepRun } from '../../src/game/run';
describe('every city × every quest', () => {
  for (const city of CITIES) {
    const map = JSON.parse(readFileSync(`public/${city.dataUrl}`, 'utf8'));
    const facts = JSON.parse(readFileSync(`public/${city.factsUrl}`, 'utf8')) as Record<string, unknown>;
    const env = { map, index: createSpatialIndex(map), featured: new Set(Object.keys(facts)), level: 4 };
    for (const kind of ['classic', 'batch', 'combo', 'fight'] as const)
      it(`${city.name} ${kind}: starts on a road, every stop target is drivable, 15 seeds`, () => {
        for (let seed = 0; seed < 15; seed++) {
          const r = startRun(env, createFog(map), seed, kind);
          expect(r.quest.kind).toBe(kind);
          expect(surfaceAt(env.index, r.vehicle.pos)).toBe('road');
          for (const st of r.quest.stops) expect(surfaceAt(env.index, st.target), `${kind} ${seed} ${st.id}`).toBe('road');
        }
      }, 60_000);
    it(`${city.name}: 10 forced combo deliveries never throw`, () => {
      const idle = { throttle: 0, steer: 0, honk: false };
      let r = startRun(env, createFog(map), 3, 'combo');
      for (let i = 0; i < 20 && r.quest.over === false; i++) {
        r.vehicle.pos = { ...r.quest.stops.find(s => s.status === 'active')!.target };
        r = stepRun(r, idle, 1 / 60, env);
      }
      expect(r.quest.counters.chain).toBe(10);
      for (const st of r.quest.stops) expect(surfaceAt(env.index, st.target)).toBe('road');
    }, 60_000);
  }
});
