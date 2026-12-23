import { describe, it, expect } from 'vitest';
import { newCarry, startBreakthrough, stepBreakthrough } from '../../src/game/breakthrough';
import { newArsenal, stepCombat } from '../../src/game/arsenal';
import { newField } from '../../src/game/enemies';
import type { Fx } from '../../src/game/fx';
import type { QuestEnv } from '../../src/game/quests/types';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const roads: MapData['roads'] = [];
for (let y = -300; y <= 300; y += 50) roads.push({ id: `h${y}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 21 }, (_, i) => ({ x: -500 + 50 * i, y })) });
const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 600 }, roads, pois: [],
  areas: [{ id: 'wall', kind: 'building', ring: [{ x: 20, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 40 }, { x: 20, y: 40 }] }],
};
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const splashes = (fx: Fx[]) => fx.filter(e => e.k === 'splash');

/** One shot fired along `heading` from (0, 25), followed until it's gone. */
const inBreakthrough = (heading: number) => {
  const { state: b, field: f } = startBreakthrough(env, 7, newCarry('taxi')); b.monsters = []; f.enemies = []; b.items = [];
  for (let i = 0; i < 150; i++) stepBreakthrough(b, f, 1 / 60, env, { pos: { x: 0, y: 25 }, heading, speed: 0, fire: i === 0, shot: false });
  return splashes(b.fx);
};
const inSurvival = (heading: number) => {
  const a = newArsenal(1), f = newField(1);
  for (let i = 0; i < 150; i++) stepCombat(a, f, 1 / 60, env, { pos: { x: 0, y: 25 }, heading, fire: i === 0, special: false, swap: false });
  return splashes(a.fx);
};

describe.each([['Breakthrough', inBreakthrough], ['Survival', inSurvival]])('wall splashes in %s', (_n, shoot) => {
  it('one per shot, at the wall, facing the way it flew', () => {
    const got = shoot(0);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ dir: 0 });
    expect((got[0] as { pos: { x: number } }).pos.x).toBeGreaterThanOrEqual(19); expect((got[0] as { pos: { x: number } }).pos.x).toBeLessThan(21.1);
  });
  it('none for a shot that runs out of range', () => expect(shoot(Math.PI)).toHaveLength(0));
});
