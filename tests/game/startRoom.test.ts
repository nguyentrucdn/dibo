import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { createFog } from '../../src/game/fog';
import type { QuestKind } from '../../src/game/quests/types';
import { startRun } from '../../src/game/run';
import { openStart, roomAt } from '../../src/game/startRoom';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const load = (id: string) => { const map = JSON.parse(readFileSync(`public/cities/${id}.json`, 'utf8')) as MapData; return { map, index: createSpatialIndex(map), featured: new Set<string>(), level: 1 }; };
const towns = ['hoi-an-ancient-town', 'lisbon-baixa-alfama', 'saigon-district-1'].map(id => [id, load(id)] as const);
describe('a run starts where there is room', () => {
  for (const [id, env] of towns) it.each(['survival', 'classic', 'taxi', 'fight', 'raid', 'pup'] as QuestKind[])(`${id}: %s: not in a crack between houses, nor facing a wall`, kind => {
    const fog = createFog(env.map);
    for (let seed = 1; seed <= 15; seed++) {
      const { vehicle: v, quest: q } = startRun(env, fog, seed * 7919, kind), room = roomAt(env.index, v.pos, v.heading);
      expect(room.across, `seed ${seed}`).toBeGreaterThanOrEqual(7); expect(room.ahead, `seed ${seed}`).toBeGreaterThanOrEqual(20);
      for (const e of q.enemies?.enemies ?? []) expect(Math.hypot(e.pos.x - v.pos.x, e.pos.y - v.pos.y)).toBeGreaterThan(15);
    }
  });
  it('a start with room stays where it is; one without moves to the nearest that has it, but not up to what it must keep away from', () => {
    const houses = (x0: number, x1: number, y: number) => ({ id: `${x0}${y}`, kind: 'building' as const, ring: [{ x: x0, y }, { x: x1, y }, { x: x1, y: y + Math.sign(y) * 10 }, { x: x0, y: y + Math.sign(y) * 10 }] });
    const map: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 }, pois: [], areas: [houses(-20, 20, 2), houses(-20, 20, -2)], roads: [{ id: 'r', cls: 'minor', widthM: 6, roundabout: false, pts: [{ x: -200, y: 0 }, { x: 200, y: 0 }] }] }, index = createSpatialIndex(map);
    expect(openStart(map, index, { x: 100, y: 0 }, [])).toEqual({ x: 100, y: 0 });
    const a = openStart(map, index, { x: 5, y: 0 }, []); expect(a.y).toBeCloseTo(0); expect(a.x).toBeGreaterThanOrEqual(20); expect(a.x).toBeLessThan(35);
    expect(openStart(map, index, { x: 5, y: 0 }, [{ x: 60, y: 0 }]).x).toBeLessThanOrEqual(-20);
  });
  it('nowhere better near: it stays', () => {
    const map: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 }, pois: [], areas: [{ id: 'a', kind: 'building', ring: [{ x: -250, y: 2 }, { x: 250, y: 2 }, { x: 250, y: 9 }, { x: -250, y: 9 }] }, { id: 'b', kind: 'building', ring: [{ x: -250, y: -9 }, { x: 250, y: -9 }, { x: 250, y: -2 }, { x: -250, y: -2 }] }], roads: [{ id: 'r', cls: 'alley', widthM: 3, roundabout: false, pts: [{ x: -200, y: 0 }, { x: 200, y: 0 }] }] };
    expect(openStart(map, createSpatialIndex(map), { x: 0, y: 0 }, [])).toEqual({ x: 0, y: 0 });
  });
});
