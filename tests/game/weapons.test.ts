import { describe, it, expect } from 'vitest';
import { newArsenal, pickUp, setTier, type Arsenal } from '../../src/game/arsenal';
import { MONSTERS } from '../../src/game/battle/battle';
import { makeGiant } from '../../src/game/bosses';
import { addEnemy, newField, type EnemyKind } from '../../src/game/enemies';
import { newAbilities } from '../../src/game/abilities';
import { placeFallen, shootOn, streetSupplies } from '../../src/game/quests/arsenalRun';
import { roadGraph } from '../../src/game/quests/roadGraph';
import type { MonsterKind, QuestState } from '../../src/game/quests/types';
import { WEAPON, WEAPON_KINDS, loadedSpecial } from '../../src/game/weaponData';
import { dronesAt } from '../../src/game/weapons';
import { env, grid, O, d } from '../fixtures/street';

const DT = 1 / 60;
function fight() {
  const a = newArsenal(3), f = newField(1); f.graceSec = 0;
  const q = { kind: 'survival', counters: { hearts: 3 }, enemies: f, arsenal: a, abilities: newAbilities('emp') } as unknown as QuestState;
  const gun = (kind: EnemyKind, x: number, y: number, hp = 50) => { const e = addEnemy(f, kind, { x, y }); e.hp = hp; e.cd = 1e9; return e; };
  const mon = (kind: MonsterKind, x: number, y: number, hp = MONSTERS[kind].hp) => { const m = { id: a.nextId++, kind, pos: { x, y }, hp, next: -1, awake: false, frozenSec: 0 }; a.monsters.push(m); return m; };
  const run = (sec: number, o: object = {}) => { for (let i = 0; i < Math.round(sec / DT); i++) shootOn(q, DT, env, { pos: O, heading: 0, speed: 0, fire: false, crashed: false, ...o }); };
  return { a, f, q, gun, mon, run, heard: (k: string) => a.fx.filter(e => e.k === k).length };
}
const lost = (e: { hp?: number }, from = 50) => from - (e.hp ?? 0);

describe('laser', () => {
  it('goes through everything in line, and only that', () => {
    const s = fight(), one = s.gun('turret', 15, 0), two = s.gun('turret', 35, 0), aside = s.gun('turret', 25, 12), far = s.gun('turret', 60, 0), m = s.mon('slime', 25, 0, 40);
    pickUp(s.a, 'laser'); s.run(1, { fire: true });
    expect(lost(one)).toBeGreaterThan(3); expect(lost(two)).toBeCloseTo(lost(one)); expect(lost(m, 40)).toBeCloseTo(lost(one)); expect(lost(aside)).toBe(0); expect(lost(far)).toBe(0);
    expect(s.a.shots).toHaveLength(0); expect(s.a.beam).toBeCloseTo(WEAPON.laser.rangeM, 0);
  });
  it('stops at a building, but not while you fly', () => {
    for (const up of [false, true]) {
      const s = fight(), e = s.gun('turret', 46, 25); s.a.air.up = up;
      pickUp(s.a, 'laser'); s.run(1, { fire: true, pos: { x: 4, y: 25 } });
      expect(lost(e) > 0, String(up)).toBe(up); if (!up) expect(s.a.beam).toBeLessThan(6);
    }
  });
  it('is off when you let go, and the gun comes back when its time is up', () => {
    const s = fight(); pickUp(s.a, 'laser'); s.run(0.2, { fire: true }); s.run(0.1); expect(s.a.beam).toBe(0);
    s.run(WEAPON.laser.sec); expect(s.a.power).toBeNull(); s.run(0.1, { fire: true }); expect(s.a.shots.length).toBeGreaterThan(0); expect(s.a.beam).toBe(0);
  });
  it('a Shield tower still protects', () => {
    const s = fight(), e = s.gun('turret', 20, 0); s.gun('shieldTower', 20, 10); pickUp(s.a, 'laser'); s.run(0.5, { fire: true });
    expect(lost(e)).toBe(0); expect(s.heard('shielded')).toBeGreaterThan(0);
  });
  it('a better gun and rapid fire make it stronger', () => {
    const hurt = (set: (a: Arsenal) => void) => { const s = fight(), e = s.gun('turret', 15, 0, 500); set(s.a); pickUp(s.a, 'laser'); s.run(1, { fire: true }); return lost(e, 500); };
    const plain = hurt(() => {}); expect(hurt(a => { a.gun = 4; })).toBeGreaterThan(plain * 1.3); expect(hurt(a => { a.boosts.rapid = 9; })).toBeGreaterThan(plain * 1.7);
  });
});

describe('tesla', () => {
  it('jumps from the nearest to three more, weaker each time', () => {
    const s = fight(), es = [15, 28, 41, 54, 67].map(x => s.gun('turret', x, 0)); pickUp(s.a, 'tesla'); s.run(1, { fire: true });
    const hurt = es.map(e => lost(e)); for (let i = 0; i < 3; i++) expect(hurt[i]).toBeGreaterThan(hurt[i + 1]); expect(hurt[3]).toBeGreaterThan(0); expect(hurt[4]).toBe(0);
    expect(s.heard('arc')).toBeGreaterThan(0); expect(s.a.shots).toHaveLength(0);
  });
  it('misses what is behind you, too far, or behind a building', () => {
    const s = fight(), back = s.gun('turret', -10, 0), far = s.gun('turret', 40, 0); pickUp(s.a, 'tesla'); s.run(0.5, { fire: true }); expect(lost(back) + lost(far)).toBe(0);
// Round the corner of the house: near enough, but not in sight.
    const t = fight(), hid = t.gun('turret', 20, 3); pickUp(t.a, 'tesla'); t.run(0.5, { fire: true, pos: { x: 3, y: 20 }, heading: -Math.PI / 4 }); expect(lost(hid)).toBe(0);
    t.a.air.up = true; t.run(0.5, { fire: true, pos: { x: 3, y: 20 }, heading: -Math.PI / 4 }); expect(lost(hid)).toBeGreaterThan(0);
  });
});

describe('drones', () => {
  it('shoot the nearest by themselves, all around, while your gun still works', () => {
    const s = fight(), e = s.gun('turret', -20, 0); pickUp(s.a, 'drones'); s.run(2); expect(lost(e)).toBeGreaterThan(2);
    s.run(0.05, { fire: true }); expect(s.a.shots.some(x => x.dir.x > 0.9)).toBe(true);
    const [p, q] = dronesAt(s.a.power!, O); expect(d(p, O)).toBeCloseTo(WEAPON.drones.orbitM); expect(d(p, q)).toBeCloseTo(2 * WEAPON.drones.orbitM);
  });
  it('hold their fire with nobody in reach, or a building in between', () => {
    const s = fight(); s.gun('turret', 80, 0); s.gun('turret', 30, 3); pickUp(s.a, 'drones'); s.run(1, { pos: { x: 3, y: 30 } }); expect(s.a.shots).toHaveLength(0);
  });
});

describe('black hole', () => {
  it('opens by itself where they bunch up, pulls machines, monsters and shots in, then explodes', () => {
    const s = fight(), e = s.gun('turret', 25, -12), m = s.mon('slime', 25, 0, 60), before = d(e.pos, m.pos);
    s.f.bullets.push({ kind: 'bolt', pos: { x: 30, y: 0 }, vel: { x: -1, y: 0 }, r: 1, leftM: 99, flownM: 0 }); pickUp(s.a, 'holes'); expect(s.a.holes).toBe(1);
    s.run(DT); expect(s.a.holes).toBe(0); expect(s.a.holeList).toHaveLength(1); s.run(1.5);
    expect(d(e.pos, s.a.holeList[0].pos)).toBeLessThan(before - 5 + 12); expect(s.f.bullets).toHaveLength(0); expect(lost(e)).toBe(0);
    s.run(1); expect(s.a.holeList).toHaveLength(0); expect(lost(e)).toBeGreaterThan(5); expect(lost(m, 60)).toBeGreaterThan(5); expect(s.heard('holeOpen')).toBe(1);
  });
  it('waits for a group: not for one alone, one far off, one asleep, or a closed headquarters; a giant is enough', () => {
    const s = fight(), wait = () => { s.run(0.2); expect(s.a.holes).toBe(1); }; pickUp(s.a, 'holes'); wait();
    s.gun('turret', 20, 0); wait(); s.gun('turret', 90, 0); s.gun('turret', 95, 0); wait(); s.gun('sniper', 22, 6).idle = true; wait(); const hq = s.gun('hive', 25, 0); hq.idle = hq.locked = true; wait();
    makeGiant(s.gun('turret', 25, -10)); s.run(DT); expect(s.a.holes).toBe(0);
  });
  it('one at a time, with a pause, and at most three in hand; X never throws one', () => {
    const s = fight(); for (let i = 0; i < 5; i++) pickUp(s.a, 'holes'); expect(s.a.holes).toBe(WEAPON.holes.most); s.run(DT, { special: true }); expect(s.a.holes).toBe(3);
    makeGiant(s.gun('turret', 25, 0, 500)); s.run(1); expect(s.a.holes).toBe(2); s.run(WEAPON.holes.againSec); expect(s.a.holes).toBe(1);
  });
  it('giants and buildings are hurt but stay put, and nothing is pulled into a house', () => {
    const s = fight(), big = s.gun('turret', 25, -10); makeGiant(big); const site = s.gun('outpost', 33, 0), hp = [big.hp, site.hp]; site.site = 0;
    const m = s.mon('slime', 25, 6, 60); pickUp(s.a, 'holes'); s.run(2.5);
    expect(big.pos).toEqual({ x: 25, y: -10 }); expect(site.pos).toEqual({ x: 33, y: 0 }); expect(big.hp).toBeLessThan(hp[0]!); expect(site.hp).toBeLessThan(hp[1]!); expect(m.pos.y).toBeLessThan(8);
  });
  it('X goes between missiles and bombs', () => {
    const s = fight(); s.a.missiles = 2; s.a.holes = 1; expect(loadedSpecial(s.a)).toBe('missiles'); s.run(DT, { swap: true }); expect(loadedSpecial(s.a)).toBe('missiles');
    s.a.bombs = 1; s.run(DT, { swap: true }); expect(loadedSpecial(s.a)).toBe('bombs'); s.run(DT, { swap: true }); expect(loadedSpecial(s.a)).toBe('missiles'); s.a.missiles = 0; expect(loadedSpecial(s.a)).toBe('bombs');
  });
});

describe('weapon discs', () => {
  const discs = (a: Arsenal) => a.items.filter(i => (WEAPON_KINDS as string[]).includes(i.kind));
  it('one at a time: the first after 25 s, the next 40 s after you take one', () => {
    const a = newArsenal(3); for (let t = 0; t < 24; t += 0.5) streetSupplies(a, 0.5, grid, O); expect(discs(a)).toHaveLength(0);
    for (let t = 0; t < 60; t += 0.5) streetSupplies(a, 0.5, grid, O); expect(discs(a)).toHaveLength(1);
    a.items = []; pickUp(a, 'laser'); for (let t = 0; t < 39; t += 0.5) streetSupplies(a, 0.5, grid, O); expect(discs(a)).toHaveLength(0); for (let t = 0; t < 2; t += 0.5) streetSupplies(a, 0.5, grid, O); expect(discs(a)).toHaveLength(1);
  });
  it('they leave the other items’ random numbers alone, and all four turn up', () => {
    const a = newArsenal(3), b = newArsenal(3); b.weaponIn = 1e9; const seen = new Set<string>();
    for (let t = 0; t < 1500; t += 0.5) { for (const x of [a, b]) { x.streetIn = x.skillIn = 1e9; } streetSupplies(a, 0.5, grid, O); streetSupplies(b, 0.5, grid, O); for (const i of discs(a)) { seen.add(i.kind); a.weaponIn = 1; } a.items = []; }
    expect(a.seed).toBe(b.seed); expect([...seen].sort()).toEqual([...WEAPON_KINDS].sort());
  });
  it('a destroyed outpost leaves one for each player', () => {
    const a = newArsenal(3); a.fallen.push({ pos: O, items: 2, boss: false, arms: 3 }); placeFallen(a, roadGraph(grid), 1); expect(a.items).toHaveLength(5); expect(discs(a)).toHaveLength(3);
  });
  it('another disc replaces the weapon; losing a ride keeps it', () => {
    const a = newArsenal(3); setTier(a, 1); pickUp(a, 'laser'); a.power!.sec = 2; pickUp(a, 'laser'); expect(a.power!.sec).toBe(WEAPON.laser.sec); pickUp(a, 'tesla'); expect(a.power!.kind).toBe('tesla'); setTier(a, 0); expect(a.power!.kind).toBe('tesla');
  });
});
