import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { createFog } from '../../src/game/fog';
import type { QuestKind } from '../../src/game/quests/types';
import { roadGraph } from '../../src/game/quests/roadGraph';
import { startRun } from '../../src/game/run';
import { stepVehicle, type Vehicle } from '../../src/game/vehicle';
import { solidHouses } from '../../src/map/fitHouses';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';
import { squaresOf } from '../../src/render/sky/cityMesh';

const load = (id: string) => JSON.parse(readFileSync(`public/cities/${id}.json`, 'utf8')) as MapData;
describe('every house is solid', () => {
  const map: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 400, h: 400 }, roads: [{ id: 'r', cls: 'minor', widthM: 6, roundabout: false, pts: [{ x: -100, y: 0 }, { x: 100, y: 0 }] }], areas: [], pois: [], houses: [[20, 20, 40, 20, 40, 40, 20, 40]] };
  it('a house from the air is a building like any other: you crash into it, and it is drawn once in 3D', () => {
    const m = solidHouses(map), index = createSpatialIndex(m); let v: Vehicle = { pos: { x: 30, y: 10 }, heading: Math.PI / 2, speed: 8, wobbleSec: 0 }, bumped = false;
    for (let i = 0; i < 150; i++) { const r = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, index); v = r.v; bumped ||= r.bumped; expect(surfaceAt(index, v.pos)).not.toBe('building'); }
    expect(bumped).toBe(true); expect(m.areas).toHaveLength(1); expect(m.houses).toBeUndefined(); expect(m.overture).toBe(true);
    expect(squaresOf(m, { x0: -200, y0: -200, x1: 200, y1: 200 }).flatMap(s => s.buildings)).toHaveLength(1);
  });
  it('the map it came from stays as it was; doing it again, or without such houses, changes nothing', () => {
    const m = solidHouses(map); expect(map.areas).toHaveLength(0); expect(map.houses).toHaveLength(1); expect(solidHouses(m)).toBe(m);
    const { houses: _h, ...plain } = map; expect(solidHouses(plain)).toBe(plain);
  });
  for (const id of ['da-lat-centre', 'can-tho-ninh-kieu', 'ha-giang-town', 'saigon-district-1']) it(`${id}: no crossing is shut in, and nothing stands inside a house when a game starts`, () => {
    const m = solidHouses(load(id)), was = createSpatialIndex(load(id)), index = createSpatialIndex(m), env = { map: m, index, featured: new Set<string>(), level: 3 }, fog = createFog(m);
    for (const n of roadGraph(m).nodes) if (surfaceAt(was, n) === 'road') expect(surfaceAt(index, n)).toBe('road');
    for (const kind of ['survival', 'classic', 'batch', 'taxi', 'fight', 'raid', 'pup', 'race'] as QuestKind[]) for (let seed = 1; seed <= 5; seed++) {
      const { quest: q, vehicle: v } = startRun(env, fog, seed * 7919, kind);
      expect(surfaceAt(index, v.pos), kind).toBe('road');
      for (const s of q.stops) expect(surfaceAt(index, s.target), `${kind} stop`).not.toBe('building');
      for (const e of q.enemies?.enemies ?? []) expect(surfaceAt(index, e.pos), `${kind} ${e.kind}`).not.toBe('building');
      for (const g of q.race?.gates ?? []) expect(surfaceAt(index, g), 'gate').not.toBe('building');
    }
  });
});
