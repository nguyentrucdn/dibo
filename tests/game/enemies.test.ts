import { describe, it, expect } from 'vitest';
import {
  newField, addEnemy, START_GRACE_SEC, stepEnemies, kindsForLevel, countForLevel, roadsideSpot, ENEMY, HIT_INVULN_SEC,
  type EnemyField, type EnemyKind,
} from '../../src/game/enemies';
import { createRng } from '../../src/game/rng';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';

/** A long road along y = 0, and a building wall at x 40–42 above it. */
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 61 }, (_, i) => ({ x: -300 + 10 * i, y: 0 })) }],
  areas: [{ id: 'wall', kind: 'building', ring: [{ x: 40, y: 10 }, { x: 42, y: 10 }, { x: 42, y: 60 }, { x: 40, y: 60 }] }],
  pois: [],
};
const index = createSpatialIndex(yard);
const solid = (p: Vec2) => { const s = surfaceAt(index, p); return s === 'building' || s === 'water'; };
const field = (kind: EnemyKind, at: Vec2): EnemyField => { const f = newField(1); addEnemy(f, kind, at); f.enemies[0].cd = 0; return f; };
/** Run `secs` with the player at `pos` (or moving with `move(t)`), counting hits. */
const run = (f: EnemyField, secs: number, pos: (t: number) => Vec2, vel: Vec2 = { x: 0, y: 0 }) => {
  let hits = 0;
  for (let t = 0; t < secs; t += 1 / 60) if (stepEnemies(f, 1 / 60, pos(t), vel, solid).hit) hits++;
  return hits;
};

describe('road shooters', () => {
  it('has the five kinds with their numbers', () => {
    expect(Object.keys(ENEMY)).toEqual(['turret', 'catapult', 'spinner', 'sniper', 'zapper', 'rammer', 'rocketTruck', 'shieldTower', 'helicopter', 'minelayer', 'outpost', 'hq', 'hive', 'silo', 'carrier', 'walker', 'mothership', 'driller', 'eggSac', 'siloHatch', 'fortress', 'airship']);
    expect(ENEMY.turret).toMatchObject({ rangeM: 60, everySec: 1.6 });
    expect(ENEMY.catapult).toMatchObject({ rangeM: 60, everySec: 3 });
    expect(ENEMY.spinner).toMatchObject({ rangeM: 45, everySec: 4 });
    expect(ENEMY.sniper).toMatchObject({ rangeM: 60, everySec: 4 });
    expect(ENEMY.zapper).toMatchObject({ rangeM: 45, everySec: 5 });
    expect(HIT_INVULN_SEC).toBe(1.5);
  });

  it('more and nastier shooters as you level up', () => {
    expect(kindsForLevel(1)).toEqual(['turret', 'catapult']);
    expect(kindsForLevel(3)).toEqual(['turret', 'catapult', 'spinner']);
    expect(kindsForLevel(5)).toEqual(['turret', 'catapult', 'spinner', 'sniper', 'zapper']);
    expect([countForLevel(1), countForLevel(3), countForLevel(5), countForLevel(40)]).toEqual([3, 4, 5, 12]);
  });

  it('a shooter out of range holds its fire', () => {
    for (const k of ['turret', 'catapult', 'spinner', 'sniper', 'zapper'] as const) {
      const f = field(k, { x: 0, y: 8 });
      expect(run(f, 6, () => ({ x: 200, y: 0 })), k).toBe(0);
      expect(f.bullets.length + f.melons.length, k).toBe(0);
    }
  });

  it('a turret hits a player who sits still, then not again for 1.5 s', () => {
    const f = field('turret', { x: 0, y: 8 });
    let firstHit = -1, hits = 0;
    for (let t = 0; t < 1.5; t += 1 / 60) if (stepEnemies(f, 1 / 60, { x: 30, y: 0 }, { x: 0, y: 0 }, solid).hit) { hits++; if (firstHit < 0) firstHit = t; }
    expect(hits).toBe(1);
    expect(f.invulnSec).toBeGreaterThan(0);
  });

  it('a turret misses a player driving fast across its aim', () => {
    const f = field('turret', { x: 0, y: 30 });
    // Moving at 15 m/s along the road: each bolt flies to where you were.
    expect(run(f, 3, t => ({ x: -20 + 15 * t, y: 0 }), { x: 15, y: 0 })).toBe(0);
  });

  it("a catapult's melon lands where you'll be; staying put gets hit, leaving the ring is safe", () => {
    const f = field('catapult', { x: 0, y: 8 });
    expect(run(f, 1.6, () => ({ x: 30, y: 0 }))).toBe(1);
    const g = field('catapult', { x: 0, y: 8 });
    stepEnemies(g, 1 / 60, { x: 30, y: 0 }, { x: 0, y: 0 }, solid);
    expect(g.melons).toHaveLength(1);
    expect(g.melons[0].to).toEqual({ x: 30, y: 0 });
    expect(run(g, 1.6, () => ({ x: 40, y: 0 }))).toBe(0);
  });

  it('a spinner sprays 3 waves of 8 pellets', () => {
    const f = field('spinner', { x: 0, y: 8 });
    let most = 0;
    for (let t = 0; t < 0.6; t += 1 / 60) { stepEnemies(f, 1 / 60, { x: 0, y: 40 }, { x: 0, y: 0 }, solid); most = Math.max(most, f.bullets.length); }
    expect(most).toBe(24);
  });

  it("a sniper aims for a second, then fires along the line; dodging off the line is safe", () => {
    const f = field('sniper', { x: 0, y: 8 });
    stepEnemies(f, 1 / 60, { x: 40, y: 0 }, { x: 0, y: 0 }, solid);
    expect(f.enemies[0].aim).toBeDefined();
    expect(run(f, 2, () => ({ x: 40, y: 0 }))).toBe(1);          // locks at 0.75 s, fires at 1 s, the shot takes ~0.7 s
    const g = field('sniper', { x: 0, y: 8 });
    // Stand still while it aims, then dart sideways in the last quarter second when the line has locked.
    expect(run(g, 1.5, t => (t < 0.8 ? { x: 40, y: 0 } : { x: 40, y: -12 }))).toBe(0);
  });

  it('a zapper warns first, then its beam hits anyone on the stripe', () => {
    const f = field('zapper', { x: 0, y: 8 });
    stepEnemies(f, 1 / 60, { x: 0, y: -20 }, { x: 0, y: 0 }, solid);
    expect(f.enemies[0].zap).toBeDefined();
    expect(run(f, 1.1, () => ({ x: 0, y: -20 }))).toBe(0);       // still only a warning
    expect(run(f, 0.6, () => ({ x: 0, y: -20 }))).toBe(1);       // the beam
    const g = field('zapper', { x: 0, y: 8 });
    stepEnemies(g, 1 / 60, { x: 0, y: -20 }, { x: 0, y: 0 }, solid);
    expect(run(g, 2.2, () => ({ x: 15, y: -20 }))).toBe(0);      // stepped off the stripe
  });

  it('shots fly through buildings: hiding behind one is no cover', () => {
    const f = field('turret', { x: 30, y: 30 });
    // The player is behind the wall (x 40–42): the bolt goes straight through it.
    expect(run(f, 1.5, () => ({ x: 60, y: 30 }))).toBe(1);
  });

  it('places shooters beside the road, inside the ring, the same way for the same seed', () => {
    const a = roadsideSpot(yard, createRng(5), { x: 0, y: 0 }, 50, 120)!;
    const b = roadsideSpot(yard, createRng(5), { x: 0, y: 0 }, 50, 120)!;
    expect(a).toEqual(b);
    const d = Math.hypot(a.x, a.y);
    expect(d).toBeGreaterThanOrEqual(45); expect(d).toBeLessThanOrEqual(125);
    expect(Math.abs(a.y)).toBeGreaterThan(5);           // off the carriageway, at the side
    expect(Math.abs(a.y)).toBeLessThan(12);
  });

  it('holds fire during the grace period at the start of a run', () => {
    const f = newField(1, START_GRACE_SEC); addEnemy(f, 'turret', { x: 0, y: 8 }); f.enemies[0].cd = 0;
    expect(START_GRACE_SEC).toBe(3);
    expect(run(f, 2.9, () => ({ x: 20, y: 0 }))).toBe(0);
    expect(f.bullets).toHaveLength(0);
    expect(run(f, 2, () => ({ x: 20, y: 0 }))).toBe(1);
  });
});
