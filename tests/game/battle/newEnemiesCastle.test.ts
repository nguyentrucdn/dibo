import { describe, it, expect } from 'vitest';
import { ABILITY, newAbilities, pressDash, pressSkill, tickAbilities, type SkillId } from '../../../src/game/abilities';
import { MONSTERS, WALL_M, WAVES, wavesFor } from '../../../src/game/battle/battle';
import { QUESTS } from '../../../src/game/quests';
import type { Monster } from '../../../src/game/quests/types';
import type { Vec2 } from '../../../src/map/types';
import { playMatch } from '../../fixtures/unchanged';
import { O, d, env } from '../../fixtures/street';

/** A quiet solo fight: no spawning, the castle far off unless a test moves it. */
const fight = (skill: SkillId = 'emp', weapon = 2) => {
  const q = QUESTS.fight.start(env, 1).quest, b = q.fight!, ab = (q.abilities = newAbilities(skill));
  b.monsters = []; b.spawnInSec = 1e9; b.toSpawn = 999; b.itemInSec = 1e9; q.counters.weapon = weapon;
  b.castle = { pos: { x: 1e6, y: 1e6 }, r: 10, gates: [] };
  const mon = (kind: Monster['kind'], pos: Vec2): Monster => { const m: Monster = { id: b.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1 }; b.monsters.push(m); return m; };
  const step = (o: { pos?: Vec2; fire?: boolean } = {}, dt = 1 / 60) => { QUESTS.fight.tick!(q, dt, env, { pos: O, heading: 0, fire: false, speed: 0, crashed: false, ...o }); tickAbilities(ab, dt); };
  const run = (sec: number, o: Parameters<typeof step>[0] = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) step(o); };
  const dash = () => { pressDash(ab, O, 0); for (let i = 0; i < 21; i++) step({ pos: { x: i * 0.75, y: 0 } }); };
  return { q, b, ab, mon, step, run, dash, kinds: () => b.monsters.map(m => m.kind), hearts: () => q.counters.hearts, heard: (k: string) => ab.fx.filter(e => e.k === k).length };
};

describe('waves', () => {
  it('solo adds the Splitter in wave 2, the Boom bug, Beetle and Mole in wave 3, the Swamp witch in wave 4; sizes stay', () => {
    const solo = wavesFor('solo');
    expect(solo.map(w => w.kinds)).toEqual([WAVES[0].kinds, [...WAVES[1].kinds, 'splitter'], [...WAVES[2].kinds, 'boomBug', 'beetle', 'mole'], [...WAVES[3].kinds, 'witch']]);
    expect(solo.map(w => [w.count, w.boss])).toEqual(WAVES.map(w => [w.count, w.boss]));
    expect(wavesFor('coop')).toBe(WAVES); expect(wavesFor('versus')).toBe(WAVES);
  });
  it('they turn up in solo', () => {
    const f = fight(), seen = new Set<string>();
    for (const wave of [1, 2]) { Object.assign(f.b, { wave, toSpawn: 40 }); f.b.castle.pos = { x: 0, y: 0 }; for (let i = 0; i < 40; i++) { f.b.over = false; f.b.monsters = []; f.b.spawnInSec = 0; f.step({ pos: { x: 400, y: 0 } }); f.kinds().forEach(k => seen.add(k)); } }
    for (const k of ['splitter', 'boomBug', 'beetle']) expect(seen).toContain(k);
  });
  it('matches never see one, over 5 minutes', () => {
    for (const mode of ['coop', 'versus'] as const) for (const seed of [11, 12, 13]) for (const k of ['splitter', 'mini', 'boomBug', 'beetle']) expect(playMatch(mode, seed, 300, seed % 4).kinds).not.toContain(k);
  }, 60_000);
  it('a wave isn’t over until a Splitter’s small ones are popped', () => {
    const f = fight(); f.b.toSpawn = 0; f.mon('splitter', { x: 20, y: 0 }).hp = 1;
    f.step({ fire: true }); f.run(0.6);
    expect(f.kinds()).toEqual(['mini', 'mini', 'mini']); expect(f.b.wave).toBe(0); expect(f.q.counters.zaps).toBe(1);
    f.b.monsters = []; f.step(); expect(f.b.wave).toBe(1);
  });
  it('a small one or a Boom bug reaching the wall breaks in', () => {
    for (const k of ['mini', 'boomBug'] as const) {
      const f = fight(); f.b.castle = { pos: { x: 300, y: 0 }, r: 20, gates: [] };
      f.mon(k, { x: 300 - 20 - WALL_M + 1, y: 0 }); f.step({ pos: { x: -150, y: 0 } });
      expect(f.q.over).toBe('overrun');
    }
  });
});

describe('fighting them', () => {
  it('a Splitter that touches you still splits; its small ones are harmless for 0.6 s', () => {
    const f = fight(); f.mon('splitter', { x: 2, y: 0 }); f.step();
    expect(f.kinds()).toEqual(['mini', 'mini', 'mini']); expect(f.hearts()).toBe(2);
    const g = fight(); g.mon('mini', { x: 1, y: 0 }).harmlessSec = 0.6;
    g.run(0.55); expect(g.hearts()).toBe(3); g.run(0.1); expect(g.hearts()).toBe(2);
  });
  it('a level 1 blaster can’t hurt a Boom bug or Beetle', () => {
    for (const k of ['boomBug', 'beetle'] as const) {
      const f = fight('emp', 1), m = f.mon(k, { x: 20, y: 0 }); m.stunSec = 99; m.face = 0;
      f.step({ fire: true }); f.run(0.6); expect(m.hp, k).toBe(MONSTERS[k].hp);
    }
  });
  it('but a bug’s blast hurts a brute, and pops count for you', () => {
    const f = fight(), brute = f.mon('brute', { x: 24, y: 0 }); f.mon('boomBug', { x: 20, y: 0 }).hp = 1; f.mon('slime', { x: 20, y: 5 });
    f.step({ fire: true }); f.run(0.6);
    expect(brute.hp).toBe(3); expect(f.kinds()).toEqual(['brute']); expect(f.hearts()).toBe(3); expect(f.q.counters.zaps).toBe(2); expect(f.heard('bugBlast')).toBe(1);
  });
  it('five bugs going off on you cost one heart; the last heart ends it', () => {
    const f = fight(); for (let i = 0; i < 5; i++) f.mon('boomBug', { x: 4, y: i });
    f.run(0.3); expect(f.hearts()).toBe(2); expect(f.kinds()).toEqual([]);
    const g = fight(); g.q.counters.hearts = 1; g.mon('boomBug', { x: 4, y: 0 }); g.step(); expect(g.q.over).toBe('defeated');
  });
  it('whatever a bug’s blast pops counts for you, also when it goes off by itself or against you', () => {
    for (const set of [{ x: 14, fuse: 0.01 }, { x: 4 }]) {
      const f = fight(), m = f.mon('boomBug', { x: set.x, y: 0 }); if (set.fuse) m.fuse = set.fuse;
      f.mon('slime', { x: set.x + 2, y: 3 }); f.mon('slime', { x: set.x + 2, y: -3 }); f.run(0.1);
      expect(f.kinds()).toEqual([]); expect(f.q.fight!.players[0].zaps).toBe(2);
    }
  });
  it('the fuse burns 2.5 s, and an EMP stops it', () => {
    const f = fight(), m = f.mon('boomBug', { x: 14, y: 0 }); m.fuse = 1; m.stunSec = ABILITY.emp.freezeSec;
    f.run(2.9); expect(m.fuse).toBe(1); f.run(1.3); expect(f.kinds()).toEqual([]);
  });
  it('goo clonks off a Beetle’s front, not its back', () => {
    const f = fight(), m = f.mon('beetle', { x: 20, y: 0 }); m.stunSec = 99; m.face = Math.PI;
    f.step({ fire: true }); f.run(0.6); expect(m.hp).toBe(4); expect(f.heard('clonk')).toBe(1);
    m.face = 0; f.step({ fire: true }); f.run(0.6); expect(m.hp).toBe(3);
  });
  it('dash, Deflect and Decoy as in Breakthrough', () => {
    const f = fight(); f.mon('boomBug', { x: 8, y: 0 }); f.mon('beetle', { x: 12, y: 1 }).face = Math.PI; f.dash();
    expect(f.hearts()).toBe(3); expect(f.kinds()).not.toContain('boomBug');
    const g = fight('deflect'), m = g.mon('boomBug', { x: 4, y: 0 }); m.fuse = 1.5; pressSkill(g.ab, g.q, O, 0);
    g.step(); expect(d(m.pos, O)).toBeGreaterThan(12); expect(m.fuse).toBeLessThan(1.5); expect(g.hearts()).toBe(3);
    m.pos = { x: 6, y: 0 }; m.fuse = 0.001; g.step(); expect(g.kinds()).toEqual([]); expect(g.hearts()).toBe(3);
    const h = fight('decoy'); pressSkill(h.ab, h.q, { x: 100, y: 0 }, 0); h.mon('boomBug', { x: 110, y: 0 }); h.run(2.4);
    expect(h.kinds()).toEqual([]); expect(h.hearts()).toBe(3); expect(h.ab.decoy?.hits).toBe(1);
  });
});
