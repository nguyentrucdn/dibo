import { describe, it, expect } from 'vitest';
import { newArsenal, setTier, type Arsenal } from '../../src/game/arsenal';
import { newAbilities } from '../../src/game/abilities';
import { MONSTERS } from '../../src/game/battle/battle';
import { bodyR, makeBoss, makeGiant } from '../../src/game/bosses';
import { addEnemy, newField, type Enemy, type EnemyKind } from '../../src/game/enemies';
import { shootOn } from '../../src/game/quests/arsenalRun';
import type { MonsterKind, QuestState } from '../../src/game/quests/types';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const map = { center: { lat: 0, lon: 0 }, bounds: { w: 900, h: 900 }, roads: [], areas: [], pois: [] } as unknown as MapData;
const env = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 } as never;
/** Something 40 m ahead and `side` m off the line of fire; you shoot straight on. Whether it was hurt. */
function shoot(side: number, put: (a: Arsenal, f: ReturnType<typeof newField>, at: { x: number; y: number }) => { hp?: number }, set: (a: Arsenal) => void = () => {}, o: object = { fire: true }) {
  const a = newArsenal(3), f = newField(1); f.graceSec = 99; a.air.up = true; set(a);
  const q = { kind: 'survival', counters: { hearts: 3 }, enemies: f, arsenal: a, abilities: newAbilities('emp') } as unknown as QuestState, t = put(a, f, { x: 40, y: side }), hp = t.hp!;
  for (let i = 0; i < 130; i++) shootOn(q, 1 / 60, env, { pos: { x: 0, y: 0 }, heading: 0, speed: 0, fire: false, crashed: false, ...(i === 0 ? o : {}) } as never);
  return t.hp! < hp;
}
const machine = (kind: EnemyKind, more: (e: Enemy) => void = () => {}) => (_: Arsenal, f: ReturnType<typeof newField>, at: { x: number; y: number }) => { const e = addEnemy(f, kind, at); e.hp = 50; more(e); e.cd = 1e9; return e; };
const monster = (kind: MonsterKind) => (a: Arsenal, _: unknown, at: { x: number; y: number }) => { const m = { id: 7, kind, pos: { ...at }, hp: 90, next: -1, awake: false, frozenSec: 0, stunSec: 99 }; a.monsters.push(m as never); return m; };

describe('a shot that crosses what you see of an enemy hits it', () => {
  it('machines: to the edge of the drawing (about 6 m), not beyond', () => {
    for (const k of ['turret', 'catapult', 'spinner', 'sniper', 'zapper', 'rammer', 'rocketTruck', 'minelayer', 'shieldTower', 'helicopter'] as EnemyKind[]) {
      expect(shoot(5, machine(k)), k).toBe(true); expect(shoot(-5, machine(k)), k).toBe(true); expect(shoot(7.5, machine(k)), k).toBe(false);
    }
  });
  it('giants, outposts and bosses, to their own size', () => {
    const e = (kind: EnemyKind, more: (e: Enemy) => void) => { const x = addEnemy(newField(1), kind, { x: 0, y: 0 }); x.hp = 9; more(x); return bodyR(x); };
    expect(e('turret', makeGiant)).toBeCloseTo(9.9); expect(e('outpost', x => { x.site = 1; })).toBeCloseTo(8.5);
    expect(e('fortress', x => makeBoss(x, 1))).toBeGreaterThan(12); expect(e('airship', x => makeBoss(x, 1))).toBeGreaterThan(10); expect(e('hq', x => makeBoss(x, 1))).toBeGreaterThan(15);
    expect(shoot(9, machine('turret', makeGiant))).toBe(true);
  });
  it('monsters: by their size', () => {
    for (const k of ['slime', 'zombie', 'brute', 'spider', 'mini', 'dragon', 'wasp'] as MonsterKind[]) { const s = MONSTERS[k].size; expect(shoot(4.2 * s, monster(k)), k).toBe(true); expect(shoot(5.5 * s, monster(k)), k).toBe(false); }
  });
  it('what bursts on the edge of a big one still hurts it', () => {
    const missile = (a: Arsenal) => { a.missiles = 1; a.special = 'missiles'; };
    for (const k of ['slime', 'brute', 'dragon'] as MonsterKind[]) expect(shoot(0, monster(k), missile, { special: true }), k).toBe(true);
    for (const more of [() => {}, makeGiant]) expect(shoot(0, machine('turret', more), missile, { special: true })).toBe(true);
    const ball = (a: Arsenal) => { setTier(a, 2); setTier(a, 3, true); a.air.up = false; };
    expect(shoot(4, machine('turret'), ball)).toBe(true); expect(shoot(6, monster('brute'), ball)).toBe(true);
  });
});
