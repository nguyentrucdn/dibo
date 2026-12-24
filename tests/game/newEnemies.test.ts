import { describe, it, expect } from 'vitest';
import { NEW, roomFor } from '../../src/game/newEnemies';
import { SHOOTER_HP, newCarry, stageMachines, startBreakthrough } from '../../src/game/breakthrough';
import { survivalMachines } from '../../src/game/quests/survival';
import { addEnemy, keepNear, kindsForLevel, newField, type EnemyField } from '../../src/game/enemies';
import { startRun, stepRun } from '../../src/game/run';
import { createFog } from '../../src/game/fog';
import { hanoiEnv as env } from '../fixtures/unchanged';
import type { Vec2 } from '../../src/map/types';

const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
/** The most of `kind` that any spot could have within 150 m (checked from each of them, and between each pair). */
const mostNear = (f: EnemyField, kind: string) => {
  const at = f.enemies.filter(e => e.kind === kind).map(e => e.pos);
  const spots = [...at, ...at.flatMap(a => at.map(b => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })))];
  return Math.max(0, ...spots.map(s => at.filter(p => d(p, s) <= NEW.nearM).length));
};

describe('when the new machines appear', () => {
  it('deliveries keep their five', () => {
    for (let l = 1; l <= 30; l++) for (const k of ['rammer', 'rocketTruck', 'shieldTower']) expect(kindsForLevel(l)).not.toContain(k);
  });
  it('Breakthrough: Rammer from stage 2, Rocket truck 3, Shield tower and Helicopter 4, Minelayer 5', () => {
    const added = (s: number) => stageMachines(s).filter(k => !kindsForLevel(s + 1).includes(k));
    expect([1, 2, 3, 4, 5].map(added)).toEqual([[], ['rammer'], ['rammer', 'rocketTruck'], ['rammer', 'rocketTruck', 'shieldTower', 'helicopter'], ['rammer', 'rocketTruck', 'shieldTower', 'helicopter', 'minelayer']]);
    for (let s = 1; s <= 5; s++) expect(stageMachines(s)).toEqual(expect.arrayContaining(kindsForLevel(s + 1)));
  });
  it('Survival: after 60, 120 and 180 s', () => {
    const has = (sec: number) => ['rammer', 'rocketTruck', 'shieldTower'].filter(k => (survivalMachines(sec) as string[]).includes(k));
    expect([0, 59, 60, 119, 120, 179, 180].map(s => has(s).length)).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });
  it('their health', () => expect(SHOOTER_HP).toMatchObject({ rammer: 3, rocketTruck: 4, shieldTower: 5, turret: 3 }));
});

describe('never too many near you', () => {
  it('in Breakthrough stages, whose size stays the same', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { field } = startBreakthrough(env, seed, { ...newCarry('taxi'), stage: 6 });
      expect(field.enemies.filter(e => !e.giant && !e.boss)).toHaveLength(23);
      expect(mostNear(field, 'rammer')).toBeLessThanOrEqual(2); expect(mostNear(field, 'shieldTower')).toBeLessThanOrEqual(1);
    }
  });
  it('in ten minutes of Survival', () => {
    const s = startRun(env, createFog(env.map), 4, 'survival');
    let towers = 0;
    for (let i = 0; i < 6000; i++) {
      s.quest.arsenal!.hearts = 3; stepRun(s, { throttle: 0, steer: 0, honk: false }, 0.1, env);
      const f = s.quest.enemies!;
      if (i % 100 === 50) f.enemies.shift();   // somebody has to make room
      if (i % 100 === 0) { towers = Math.max(towers, f.enemies.filter(e => e.kind === 'shieldTower').length); expect(mostNear(f, 'shieldTower')).toBeLessThanOrEqual(1); }
    }
    expect(towers).toBeGreaterThan(0);
  });
  it('one left behind isn’t moved up beside another', () => {
    const f = newField(5), me = { x: 0, y: 0 };
    addEnemy(f, 'shieldTower', { x: 40, y: 0 }); const far = addEnemy(f, 'shieldTower', { x: 5000, y: 0 });
    expect(roomFor(f, 'shieldTower', { x: 100, y: 0 })).toBe(false);
    expect(roomFor(f, 'shieldTower', { x: 100, y: 0 }, f.enemies[0])).toBe(true);
    expect(roomFor(f, 'turret', { x: 40, y: 0 })).toBe(true);
    for (let i = 0; i < 40; i++) keepNear(f, env.map, me, i, 0.5);
    expect(far.pos.x).toBe(5000);
  });
});
