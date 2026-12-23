import { describe, it, expect } from 'vitest';
import { goldenAt, lookOf } from '../../src/game/looks';
import { newAbilities } from '../../src/game/abilities';
import { startBattle } from '../../src/game/battle/battle';
import { newCarry, startBreakthrough } from '../../src/game/breakthrough';
import { splitInto } from '../../src/game/monsterTricks';
import { QUESTS } from '../../src/game/quests';
import type { Monster, MonsterKind } from '../../src/game/quests/types';
import { O, env, stage } from '../fixtures/street';
import { playMatch } from '../fixtures/unchanged';

const share = (kind: MonsterKind) => { let n = 0; for (let i = 0; i < 20000; i++) if (goldenAt(kind, i % 200, { x: i * 3.7, y: i * 1.3 })) n++; return n / 20000; };

describe('looks', () => {
  it('three about equally common, 92% to 108% in size, and always the same for one enemy', () => {
    const n = [0, 0, 0], sizes: number[] = [];
    for (let id = 1; id <= 3000; id++) { const l = lookOf(id); n[l.skin]++; sizes.push(l.scale); expect(lookOf(id)).toEqual(l); }
    for (const c of n) expect(c).toBeGreaterThan(850);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.92); expect(Math.min(...sizes)).toBeLessThan(0.93); expect(Math.max(...sizes)).toBeLessThanOrEqual(1.08); expect(Math.max(...sizes)).toBeGreaterThan(1.07);
  });
  it('about 1 monster in 25 is golden; never the King, a small one or a Boom bug', () => {
    for (const k of ['slime', 'zombie', 'splitter'] as const) { expect(share(k)).toBeGreaterThan(0.03); expect(share(k)).toBeLessThan(0.05); }
    for (const k of ['king', 'mini', 'boomBug'] as const) expect(share(k)).toBe(0);
  });
  it('small ones have the colour of the Splitter they came from', () => {
    let id = 100; const m: Monster = { id: 7, kind: 'splitter', pos: O, hp: 1, next: -1, golden: true };
    for (const x of splitInto(m, () => id++)) { expect(x.skin).toBe(lookOf(7).skin); expect(x.golden).toBeUndefined(); }
  });
});

describe('golden monsters', () => {
  it('turn up in each solo fight, and never in a match', () => {
    let bt = 0, castle = 0, sv = 0;
    for (let s = 1; s <= 30; s++) {
      bt += startBreakthrough(env, s, { ...newCarry('taxi'), stage: 5 }).state.monsters.filter(m => m.golden).length;
      const q = QUESTS.fight.start(env, s).quest, b = q.fight!; b.castle.pos = { x: 0, y: 0 };
      for (let i = 0; i < 20; i++) { b.over = false; b.toSpawn = 9; b.monsters = []; b.spawnInSec = 0; QUESTS.fight.tick!(q, 1 / 60, env, { pos: { x: 400, y: 0 }, heading: 0, fire: false, speed: 0, crashed: false }); castle += b.monsters.filter(m => m.golden).length; }
      const r = QUESTS.survival.start(env, s), a = r.quest.arsenal!; r.quest.enemies!.enemies = []; r.quest.counters.spawnIn = 1e9; r.quest.counters.sec = 100;
      for (let i = 0; i < 20; i++) { a.monsters = []; a.monsterIn = 0; a.hearts = 3; QUESTS.survival.tick!(r.quest, 1 / 60, env, { pos: r.start, heading: 0, fire: false, speed: 0, crashed: false }); sv += a.monsters.filter(m => m.golden).length; }
    }
    for (const n of [bt, castle, sv]) { expect(n).toBeGreaterThan(5); expect(n).toBeLessThan(80); }
    for (const mode of ['coop', 'versus'] as const) for (let s = 1; s <= 30; s++) expect(startBattle(env, s, mode, [{ id: 'a', name: '', role: 'defender' }]).battle.monsters.some(m => m.golden)).toBe(false);
    expect(playMatch('coop', 1, 120, 0).end).toBe('a1ee0c5a');
  });
  it('always drop an item when you pop them, even an easy one or one you drive over', () => {
    for (let i = 0; i < 10; i++) {
      const s = stage(); s.mon('slime', { x: 20, y: 0 }).golden = true; s.step({ fire: true }); s.run(0.6); expect(s.b.items).toHaveLength(1);
      const t = stage(newAbilities('emp'), 'tank'); t.mon('slime', { x: 3, y: 0 }).golden = true; t.f.invulnSec = 9; t.step({ speed: 8 }); expect(t.b.zaps).toBe(1); expect(t.b.items.length + t.b.poofs.length).toBeGreaterThan(1);
    }
    const plain = stage(); plain.mon('slime', { x: 20, y: 0 }); plain.step({ fire: true }); plain.run(0.6); expect(plain.b.items).toHaveLength(0);
  });
  it('in the castle game a blaster power-up, in Survival a random item; one that gets you drops nothing', () => {
    const q = QUESTS.fight.start(env, 1).quest, b = q.fight!; b.monsters = []; b.toSpawn = 9; b.spawnInSec = b.itemInSec = 1e9; b.castle = { pos: { x: 1e6, y: 0 }, r: 10, gates: [] };
    b.items = Array.from({ length: 9 }, (_, i) => ({ id: 500 + i, pos: { x: -300, y: 0 }, ttl: 99 }));
    b.monsters.push({ id: 900, kind: 'slime', pos: { x: 20, y: 0 }, hp: 1, next: -1, golden: true });
    for (let i = 0; i < 40; i++) QUESTS.fight.tick!(q, 1 / 60, env, { pos: O, heading: 0, fire: i === 0, speed: 0, crashed: false });
    expect(b.monsters).toEqual([]); expect(b.items).toHaveLength(10);
    const sv = QUESTS.survival.start(env, 1).quest, a = sv.arsenal!; sv.enemies!.enemies = []; sv.enemies!.graceSec = 0; a.monsterIn = a.streetIn = a.skillIn = sv.counters.spawnIn = 1e9;
    const put = (x: number) => a.monsters.push({ id: a.nextId++, kind: 'slime', pos: { x, y: 0 }, hp: 1, next: -1, awake: true, frozenSec: 0, golden: true });
    put(20); for (let i = 0; i < 40; i++) QUESTS.survival.tick!(sv, 1 / 60, env, { pos: O, heading: 0, fire: i === 0, speed: 0, crashed: false });
    expect(a.kills).toBe(1); expect(a.items).toHaveLength(1);
    a.items = []; put(1); QUESTS.survival.tick!(sv, 1 / 60, env, { pos: O, heading: 0, fire: false, speed: 0, crashed: false }); expect(a.monsters).toEqual([]); expect(a.items).toEqual([]);
  });
});
