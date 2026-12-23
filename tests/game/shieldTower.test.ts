import { describe, it, expect } from 'vitest';
import { addEnemy, newField, type EnemyKind } from '../../src/game/enemies';

import { newAbilities, pressDash, pressSkill, type Abilities } from '../../src/game/abilities';
import { newCarry, startBreakthrough, stepBreakthrough } from '../../src/game/breakthrough';
import { shieldOf } from '../../src/game/newEnemies';
import { QUESTS } from '../../src/game/quests';
import { startRun } from '../../src/game/run';
import { createFog } from '../../src/game/fog';
import type { Vec2 } from '../../src/map/types';
import { hanoiEnv as env } from '../fixtures/unchanged';

const field = (...at: [EnemyKind, Vec2, number][]) => { const f = newField(1); for (const [k, p, hp] of at) { const e = addEnemy(f, k, p); e.hp = hp; e.cd = 1e9; } return f; };
/** A Survival run by day with these machines round you at the origin's nearest street. */
const survive = (...at: [EnemyKind, Vec2, number][]) => {
  const s = startRun(env, createFog(env.map), 5, 'survival'), q = s.quest, me = { ...s.vehicle.pos };
  q.enemies = field(...at.map(([k, p, hp]): [EnemyKind, Vec2, number] => [k, { x: me.x + p.x, y: me.y + p.y }, hp])); q.counters.spawnIn = 1e9;
  const tick = (n: number, o: object = {}) => { for (let i = 0; i < n; i++) QUESTS.survival.tick!(q, 1 / 60, env, { pos: me, heading: 0, fire: false, speed: 0, crashed: false, ...o }); };
  return { q, a: q.arsenal!, f: q.enemies, me, tick, hp: () => q.enemies!.enemies.map(e => e.hp) };
};
const TOWER: [EnemyKind, Vec2, number] = ['shieldTower', { x: 0, y: 30 }, 5];

describe('the Shield tower', () => {
  it('protects machines within 25 m, but never another tower', () => {
    const f = field(['shieldTower', { x: 0, y: 0 }, 5], ['turret', { x: 25, y: 0 }, 3], ['turret', { x: 26, y: 0 }, 3], ['shieldTower', { x: 5, y: 0 }, 5]);
    f.enemies.pop(); expect(f.enemies.map(e => !!shieldOf(f, e))).toEqual([false, true, false]);
    const two = field(['shieldTower', { x: 0, y: 0 }, 5], ['shieldTower', { x: 5, y: 0 }, 5]);
    expect(two.enemies.map(e => !!shieldOf(two, e))).toEqual([false, false]);
  });
  it('stops the gun, a missile, a bomb, a bounced shot, a dash and the MBT', () => {
    const s = survive(TOWER, ['turret', { x: 8, y: 14 }, 3]), t = s.f.enemies[1], at = t.pos, ab = (s.q.abilities = newAbilities('deflect'));
    s.a.shots.push({ pos: { x: at.x - 4, y: at.y }, dir: { x: 1, y: 0 }, leftM: 20, power: 3, big: false, flownM: 0 });
    s.a.missileList.push({ pos: { x: at.x - 4, y: at.y }, dir: { x: 1, y: 0 }, leftM: 20 });
    s.a.bombList.push({ pos: { ...at }, fuse: 0.01 });
    ab.bounces.push({ pos: { x: at.x + 3, y: at.y }, target: t.id });
    s.tick(30);
    expect(t.hp).toBe(3);
    pressDash(ab, at, 0); s.tick(3, { pos: at }); expect(t.hp).toBe(3);
    ab.dashSec = 0; s.a.tier = 3; s.tick(3, { pos: at, speed: 14 }); expect(s.f.enemies).toContain(t);
    expect(s.a.fx.some(e => e.k === 'shielded')).toBe(true);
    s.f.enemies = [t];                                  // the tower is gone
    s.tick(3, { pos: at, speed: 14 }); expect(s.f.enemies).toHaveLength(0);
  });
  it('a bomb that destroys the tower leaves the machines it protected unhurt', () => {
    for (const order of [0, 1]) {
      const both: [EnemyKind, Vec2, number][] = [['shieldTower', { x: 20, y: 20 }, 5], ['turret', { x: 26, y: 20 }, 3]];
      const s = survive(...(order ? [...both].reverse() : both));
      s.a.bombList.push({ pos: { x: s.me.x + 23, y: s.me.y + 20 }, fuse: 0.001 }); s.tick(2);
      expect(s.f.enemies.map(e => [e.kind, e.hp])).toEqual([['turret', 3]]);
    }
  });
  it('an EMP on the tower opens it for 3 s', () => {
    const f = field(['shieldTower', { x: 10, y: 0 }, 5], ['turret', { x: 30, y: 0 }, 3]), ab: Abilities = newAbilities('emp');
    pressSkill(ab, { enemies: f } as never, { x: 0, y: 0 }, 0);
    expect(shieldOf(f, f.enemies[1])).toBeNull();
    f.enemies[0].frozenSec = 0; expect(shieldOf(f, f.enemies[1])).toBe(f.enemies[0]);
  });
  it('stops Breakthrough’s gun too, using up the shot; the tower itself can be hurt', () => {
    const b = startBreakthrough(env, 7, newCarry('taxi')), { state, field: f, start } = b; state.monsters = []; state.items = [];
    const run = () => { for (let i = 0; i < 60; i++) stepBreakthrough(state, f, 1 / 60, env, { pos: start, heading: 0, speed: 0, fire: i === 0, shot: false }); };
    f.enemies = field(['turret', { x: start.x + 8, y: start.y }, 3], ['shieldTower', { x: start.x, y: start.y + 20 }, 5]).enemies; f.graceSec = 99;
    run(); expect(f.enemies[0].hp).toBe(3); expect(state.shots).toHaveLength(0);
    f.enemies = field(['shieldTower', { x: start.x + 8, y: start.y }, 5]).enemies;
    run(); expect(f.enemies[0].hp).toBe(4);
  });
});
