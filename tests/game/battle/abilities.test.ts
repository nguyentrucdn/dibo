import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { JUMP_SEC, MONSTERS, WALL_M, startBattle, stepBattle } from '../../../src/game/battle/battle';
import type { BattleMode, PlayerInput } from '../../../src/game/battle/types';
import { newAbilities, pressDash, pressSkill, tickAbilities, type SkillId } from '../../../src/game/abilities';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { Monster, QuestEnv } from '../../../src/game/quests/types';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 900, h: 300 }, areas: [], pois: [],
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 81 }, (_, i) => ({ x: -400 + 10 * i, y: 0 })) }],
};
const env: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };
const O = { x: 0, y: 0 }, d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** A quiet solo fight: no spawning, the castle far off unless a test moves it. */
const yardFight = (skill: SkillId = 'deflect') => {
  const q = QUESTS.fight.start(henv, 1).quest, b = q.fight!, ab = (q.abilities = newAbilities(skill));
  b.monsters = []; b.spawnInSec = 1e9; b.toSpawn = 999; b.itemInSec = 1e9;
  b.castle = { pos: { x: 1e6, y: 1e6 }, r: 10, gates: [] };
  const mon = (kind: Monster['kind'], pos: Vec2): Monster => { const m: Monster = { id: b.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1 }; b.monsters.push(m); return m; };
  const step = (pos: Vec2 = O, dt = 1 / 60) => { QUESTS.fight.tick!(q, dt, env, { pos, heading: 0, fire: false, speed: 0, crashed: false }); tickAbilities(ab, dt); };
  const dash = () => { pressDash(ab, O, 0); for (let i = 0; i < 21; i++) step({ x: i * 0.75, y: 0 }); };
  return { q, b, ab, me: b.players[0], mon, step, dash };
};
const web = (from: Vec2, dir: Vec2) => ({ pos: { ...from }, dir, leftM: 30 });

describe('Defend the castle: dash', () => {
  it('hurts a brute or the king for 2 at blaster level 1, and costs no heart', () => {
    for (const kind of ['brute', 'king'] as const) {
      const f = yardFight(), m = f.mon(kind, { x: 8, y: 0 });
      f.dash();
      expect(m.hp, kind).toBe(MONSTERS[kind].hp - 2); expect(f.b.monsters).toContain(m);
      expect(f.q.counters.hearts).toBe(3);
    }
  });
  it('a kill counts, and a tougher monster drops a power-up', () => {
    const f = yardFight(), m = f.mon('zombie', { x: 8, y: 0 });
    m.hp = 2;
    f.dash();
    expect(f.b.monsters).toHaveLength(0); expect(f.q.counters.zaps).toBe(1); expect(f.me.weapon).toBe(2);   // dropped, and picked up on the way through
  });
  it('webs pass a dashing tank and stop at Deflect', () => {
    const a = yardFight();
    a.b.webs = [web({ x: 5, y: 0 }, { x: -1, y: 0 })]; pressDash(a.ab, O, 0);
    a.step(); a.step();
    expect(a.me.stuckSec).toBe(0); expect(a.b.webs).toHaveLength(1);
    const c = yardFight();
    c.b.webs = [web({ x: 5, y: 0 }, { x: -1, y: 0 })]; pressSkill(c.ab, c.q, O, 0);
    c.step(); c.step();
    expect(c.me.stuckSec).toBe(0); expect(c.b.webs).toHaveLength(0); expect(c.ab.stopped).toBe(true); expect(c.ab.skillCd).toBeLessThan(4);
  });
});

describe('Defend the castle: Deflect', () => {
  it('throws a touching monster, and a frog landing on you, without costing a heart', () => {
    const f = yardFight(), m = f.mon('zombie', { x: 4, y: 0 });
    pressSkill(f.ab, f.q, O, 0); f.step();
    expect(m.pos.x).toBeGreaterThan(13); expect(f.q.counters.hearts).toBe(3); expect(f.b.monsters).toContain(m);
    const g = yardFight(), frog = g.mon('frog', { x: 4, y: 0 });
    frog.hop = { from: { x: 20, y: 0 }, to: { x: 4, y: 0 }, leftSec: 0.001 };
    pressSkill(g.ab, g.q, O, 0); g.step();
    expect(frog.pos.x).toBeGreaterThan(13); expect(g.q.counters.hearts).toBe(3);
  });
  it('never throws a monster onto the castle', () => {
    for (const kind of ['zombie', 'bat'] as const) for (const me of [{ x: 4, y: 0 }, { x: -4, y: 0 }]) {
      const f = yardFight();
      // The wall ring starts 5 m past the monster.
      f.b.castle = { pos: { x: -30 - WALL_M, y: 0 }, r: 25, gates: [] };
      const m = f.mon(kind, O);
      pressSkill(f.ab, f.q, me, 0); f.step(me);
      expect(f.q.over).toBe(false);
      expect(d(m.pos, f.b.castle.pos)).toBeGreaterThan(25 + WALL_M);
    }
  });
});

describe('Defend the castle: Decoy and EMP', () => {
  it('monsters within 30 m chase the decoy; others head for the castle', () => {
    const f = yardFight('decoy');
    f.b.castle = { pos: { x: 400, y: 0 }, r: 10, gates: [] };
    pressSkill(f.ab, f.q, O, 0);
    const near = f.mon('bat', { x: 29, y: 0 }), far = f.mon('bat', { x: 45, y: 0 });
    for (let i = 0; i < 30; i++) f.step({ x: 0, y: 140 });
    expect(near.pos.x).toBeLessThan(29); expect(far.pos.x).toBeGreaterThan(45);
  });
  it('spiders spit at it, and a web that hits it counts', () => {
    const f = yardFight('decoy'), spider = f.mon('spider', { x: 20, y: 0 });
    spider.cd = 0;
    pressSkill(f.ab, f.q, O, 0); f.step({ x: 20, y: 25 });
    expect(f.b.webs[0].dir.x).toBeCloseTo(-1, 5);
    f.b.monsters = [];
    for (let i = 0; i < 90; i++) f.step({ x: 20, y: 25 });
    expect(f.ab.decoy!.hits).toBe(1); expect(f.b.webs).toHaveLength(0); expect(f.me.stuckSec).toBe(0);
  });
  it('one monster hugging it takes over 2 s to pop it', () => {
    const f = yardFight('decoy'), m = f.mon('brute', { x: 1, y: 0 });
    pressSkill(f.ab, f.q, O, 0);
    let t = 0;
    while (f.ab.decoy && t < 6) { f.step({ x: 0, y: 140 }); t += 1 / 60; }
    expect(t).toBeGreaterThan(1.99); expect(t).toBeLessThan(3); expect(f.b.monsters).toContain(m);
  });
  it('frozen monsters stay put: a bat, a spider (no web) and a frog in the air', () => {
    const f = yardFight('emp'), bat = f.mon('bat', { x: 15, y: 0 }), spider = f.mon('spider', { x: 0, y: 20 }), frog = f.mon('frog', { x: -15, y: 0 });
    spider.cd = 0; frog.hop = { from: { x: -20, y: 0 }, to: { x: 0, y: 0 }, leftSec: JUMP_SEC / 2 };
    pressSkill(f.ab, f.q, O, 0);
    for (let i = 0; i < 170; i++) f.step();
    expect([bat.pos, spider.pos, frog.pos]).toEqual([{ x: 15, y: 0 }, { x: 0, y: 20 }, { x: -15, y: 0 }]);
    expect(f.b.webs).toHaveLength(0);
    for (let i = 0; i < 20; i++) f.step();
    expect(bat.pos.x).toBeLessThan(15);
  });
});

describe('matches', () => {
  it('ignore it all', () => {
    const play = (mode: BattleMode, extra: object) => {
      const { battle: b, starts } = startBattle(henv, 9, mode, [{ id: 'a', name: 'A', role: 'defender' }, { id: 'b', name: 'B', role: mode === 'versus' ? 'attacker' : 'defender' }]);
      for (let i = 0; i < 300; i++) {
        const inp = (id: string): PlayerInput => ({ pos: starts[id], heading: i / 40, fire: true, ...extra });
        stepBattle(b, 1 / 30, henv, { a: inp('a'), b: inp('b') });
      }
      return b;
    };
    for (const mode of ['coop', 'versus'] as const) {
      const plain = play(mode, {});
      expect(play(mode, { dash: true, ability: true })).toEqual(plain);
      expect(plain.monsters.some(m => 'stunSec' in m)).toBe(false);
    }
  });
});
