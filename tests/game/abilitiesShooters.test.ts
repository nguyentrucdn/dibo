import { describe, it, expect } from 'vitest';
import { addEnemy, newField, stepEnemies, MELON_SEC, type EnemyField, type EnemyKind } from '../../src/game/enemies';
import { ABILITY, hitDecoy, newAbilities, pressDash, pressSkill, stepBounces, tickAbilities, type Abilities, type SkillId } from '../../src/game/abilities';
import { hullAt } from '../../src/game/hull';
import type { Monster, QuestState } from '../../src/game/quests/types';
import type { Vec2 } from '../../src/map/types';

const ME = { x: 0, y: 0 }, open = () => false;
const field = (...at: [EnemyKind, Vec2][]): EnemyField => { const f = newField(1); for (const [k, p] of at) addEnemy(f, k, p).cd = 1e9; return f; };
const quest = (f?: EnemyField, o: object = {}) => ({ enemies: f, ...o }) as unknown as QuestState;
const step = (f: EnemyField, ab?: Abilities, dt = 1 / 60) => stepEnemies(f, dt, ME, { x: 0, y: 0 }, open, hullAt(ME, 0), ab).hit;
const run = (f: EnemyField, ab: Abilities, sec: number) => { let hits = 0; for (let t = 0; t < sec; t += 1 / 60) { if (step(f, ab)) hits++; tickAbilities(ab, 1 / 60); } return hits; };
/** A bolt one step away from hitting you, coming from the right. */
const bolt = (f: EnemyField) => { f.bullets.push({ kind: 'bolt', pos: { x: 5, y: 0 }, vel: { x: -60, y: 0 }, r: 2.2, leftM: 50, flownM: 0 }); };
const melon = (f: EnemyField, to: Vec2 = ME) => { f.melons.push({ from: { x: 30, y: 0 }, to: { ...to }, leftSec: 0.001 }); };
const beam = (f: EnemyField) => { f.enemies[0].zap = { a: { ...f.enemies[0].pos }, b: { x: -10, y: 0 }, warnSec: 0, beamSec: 0.8 }; };
const using = (skill: SkillId, q: QuestState = quest()) => { const ab = newAbilities(skill); pressSkill(ab, q, ME, 0); return ab; };
const mon = (id: number, kind: Monster['kind'], pos: Vec2): Monster => ({ id, kind, pos, hp: 5, next: -1 });

describe('dash against shooters', () => {
  it('bolts, shells and beams do nothing', () => {
    for (const threat of [bolt, melon, beam]) {
      const f = field(['zapper', { x: 20, y: 0 }]), ab = newAbilities('deflect');
      threat(f); pressDash(ab, ME, 0);
      expect(step(f, ab), threat.name).toBe(false);
      expect(f.invulnSec).toBe(0); expect(f.hits).toBe(0);
      if (threat === bolt) expect(f.bullets).toHaveLength(1);
      const g = field(['zapper', { x: 20, y: 0 }]); threat(g);
      expect(step(g), `${threat.name} without a dash`).toBe(true);
    }
  });
  it('wins over Deflect: the bolt passes', () => {
    const f = field(['turret', { x: 20, y: 0 }]), ab = using('deflect');
    bolt(f); pressDash(ab, ME, 0);
    expect(step(f, ab)).toBe(false);
    expect(f.bullets).toHaveLength(1); expect(ab.bounces).toHaveLength(0); expect(ab.stopped).toBe(false);
  });
});

describe('Deflect against shooters', () => {
  it('bounces a bolt and a shell to the nearest shooter', () => {
    for (const threat of [bolt, melon]) {
      const f = field(['turret', { x: 50, y: 0 }], ['turret', { x: 0, y: 30 }]), ab = using('deflect');
      threat(f);
      expect(step(f, ab), threat.name).toBe(false);
      expect(f.bullets).toHaveLength(0); expect(f.melons).toHaveLength(0);
      expect(ab.bounces.map(b => b.target)).toEqual([f.enemies[1].id]);
      const reached = [];
      for (let i = 0; i < 60; i++) reached.push(...stepBounces(ab, f, 1 / 60));
      expect(reached).toEqual([f.enemies[1]]);
      expect(ab.bounces).toHaveLength(0);
    }
  });
  it('blocks a beam without a bounce', () => {
    const f = field(['zapper', { x: 20, y: 0 }]), ab = using('deflect');
    beam(f);
    for (let i = 0; i < 5; i++) expect(step(f, ab)).toBe(false);
    expect(ab.stopped).toBe(true); expect(ab.bounces).toHaveLength(0);
    expect(ab.fx.filter(e => e.k === 'bounce')).toHaveLength(1);   // one flash, not one per frame
  });
  it('recharges in 4 s from the press, however much it stopped', () => {
    const f = field(['turret', { x: 20, y: 0 }]), ab = using('deflect');
    tickAbilities(ab, 0.1);
    for (let i = 0; i < 3; i++) { bolt(f); step(f, ab); }
    expect(ab.bounces).toHaveLength(3);
    expect(ab.skillCd).toBeCloseTo(3.9, 5);
  });
  it('a bounced shot whose shooter is gone finds another, or vanishes with none within 80 m', () => {
    const f = field(['turret', { x: 30, y: 0 }], ['turret', { x: 0, y: 50 }]), ab = using('deflect');
    ab.bounces.push({ pos: { ...ME }, target: 999 });
    stepBounces(ab, f, 1 / 60);
    expect(ab.bounces[0].target).toBe(f.enemies[0].id);
    f.enemies = []; addEnemy(f, 'turret', { x: 200, y: 0 });
    stepBounces(ab, f, 1 / 60);
    expect(ab.bounces).toHaveLength(0);
  });
});

describe('EMP', () => {
  it('freezes shooters within 25 m for 3 s and clears the shots landing or flying inside', () => {
    const f = field(['turret', { x: 24, y: 0 }], ['turret', { x: 26, y: 0 }]);
    const at = (x: number) => f.bullets.push({ kind: 'bolt', pos: { x, y: 0 }, vel: { x: 0, y: 1 }, r: 1, leftM: 9, flownM: 0 });
    at(10); at(40); melon(f, { x: 20, y: 0 }); melon(f, { x: 30, y: 0 });
    using('emp', quest(f));
    expect(f.enemies.map(e => e.frozenSec ?? 0)).toEqual([3, 0]);
    expect(f.bullets.map(b => b.pos.x)).toEqual([40]); expect(f.melons.map(m => m.to.x)).toEqual([30]);
  });
  it('stops an aiming railgun, a burning beam and a drone mid-burst: nothing fires while frozen', () => {
    const f = field(['zapper', { x: 20, y: 0 }], ['sniper', { x: 20, y: 5 }], ['spinner', { x: 20, y: -5 }]);
    for (const e of f.enemies) e.cd = 0;
    beam(f); f.enemies[1].aim = { dir: Math.PI, leftSec: 0.1 }; f.enemies[2].burst = 2;
    const ab = using('emp', quest(f));
    expect(run(f, ab, 2.9)).toBe(0);
    expect(f.bullets).toHaveLength(0);
    for (const e of f.enemies) { expect(e.aim).toBeUndefined(); expect(e.zap).toBeUndefined(); expect(e.burst).toBe(0); }
  });
  it('freezes monsters 3 s (the king 1 s) and clears webs, in the castle fight and in Breakthrough', () => {
    for (const mode of ['fight', 'breakthrough']) {
      const monsters = [mon(1, 'slime', { x: 10, y: 0 }), mon(2, 'king', { x: 0, y: 10 }), mon(3, 'slime', { x: 26, y: 0 })];
      const state = { monsters, webs: [{ pos: { x: 5, y: 0 } }, { pos: { x: 50, y: 0 } }] };
      using('emp', quest(undefined, { [mode]: state }));
      expect(monsters.map(m => m.stunSec ?? 0), mode).toEqual([3, 1, 0]);
      if (mode === 'fight') expect(state.webs).toHaveLength(1);
    }
  });
});

describe('Decoy', () => {
  it('shooters in range of it fire at it; one out of its range still fires at you', () => {
    const f = field(['turret', { x: 0, y: 40 }], ['turret', { x: -55, y: 0 }]), ab = newAbilities('decoy');
    pressSkill(ab, quest(f), { x: 30, y: 0 }, 0);
    for (const e of f.enemies) e.cd = 0;
    step(f, ab);
    const dir = f.bullets.map(b => Math.atan2(b.vel.y, b.vel.x));
    expect(dir[0]).toBeCloseTo(Math.atan2(-40, 30), 5);
    expect(dir[1]).toBeCloseTo(0, 5);
  });
  it('a bolt, a shell and a beam each count one hit, and the third pops it', () => {
    const f = field(['zapper', { x: 60, y: 0 }]), ab = newAbilities('decoy');
    pressSkill(ab, quest(f), { x: 40, y: 0 }, 0);
    f.bullets.push({ kind: 'bolt', pos: { x: 45, y: 0 }, vel: { x: -60, y: 0 }, r: 2.2, leftM: 50, flownM: 0 });
    step(f, ab);
    expect(ab.decoy!.hits).toBe(1); expect(f.bullets).toHaveLength(0);
    f.enemies[0].zap = { a: { x: 60, y: 0 }, b: { x: 30, y: 0 }, warnSec: 0, beamSec: 0.8 };
    for (let i = 0; i < 30; i++) step(f, ab);
    expect(ab.decoy!.hits).toBe(2);
    melon(f, { x: 41, y: 0 }); step(f, ab);
    expect(ab.decoy).toBeNull();
    expect(ab.fx.filter(e => e.k === 'decoyPop')).toHaveLength(1);
    hitDecoy(ab);   // nothing left to hit: no crash
  });
  it('shells aimed at it land on it, not ahead of it', () => {
    const f = field(['catapult', { x: 30, y: 20 }]), ab = newAbilities('decoy');
    pressSkill(ab, quest(f), { x: 30, y: 0 }, 0);
    f.enemies[0].cd = 0;
    stepEnemies(f, 1 / 60, ME, { x: 20, y: 0 }, open, undefined, ab);
    expect(f.melons[0].to).toEqual({ x: 30, y: 0 }); expect(f.melons[0].leftSec).toBeCloseTo(MELON_SEC, 1);
  });
  it('uses the table', () => { expect(ABILITY.decoy).toMatchObject({ sec: 5, chaseM: 30, hits: 3 }); });
});
