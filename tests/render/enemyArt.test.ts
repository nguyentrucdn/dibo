import { describe, it, expect } from 'vitest';
import type Phaser from 'phaser';
import { drawMonsterTricks, drawNewEnemies } from '../../src/render/fight/enemyArt';
import { addEnemy, newField } from '../../src/game/enemies';
import type { Monster } from '../../src/game/quests/types';

/** Counts what is drawn, and refuses fillCircle (far too slow for things drawn many times). */
const pen = () => {
  let n = 0;
  const g: unknown = new Proxy({}, { get: (_, k) => (...a: unknown[]) => { if (k === 'fillCircle') throw new Error('fillCircle'); if (a.flat().some(v => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(k)} NaN`); if (!String(k).endsWith('Style')) n++; return g; } });
  return { g: g as Phaser.GameObjects.Graphics, n: () => n };
};
const up = { x: 0, y: -1 }, mon = (o: Partial<Monster>): Monster => ({ id: 1, kind: 'slime', pos: { x: 5, y: 5 }, hp: 1, next: -1, ...o });
const tricks = (o: Partial<Monster>) => { const p = pen(); drawMonsterTricks(p.g, 1.3, [mon(o)], up); return p.n(); };

describe('warnings for the new enemies', () => {
  it('a lit bug, a beetle’s armour and a frog’s landing are drawn; nothing else is', () => {
    expect(tricks({ kind: 'boomBug', fuse: 1 })).toBeGreaterThan(0); expect(tricks({ kind: 'beetle', face: 1 })).toBeGreaterThan(0);
    expect(tricks({ kind: 'frog', hop: { from: { x: 0, y: 0 }, to: { x: 9, y: 0 }, leftSec: 0.3 } })).toBeGreaterThan(0);
    for (const o of [{}, { kind: 'boomBug' }, { kind: 'beetle' }, { kind: 'frog' }] as const) expect(tricks(o)).toBe(0);
  });
  it('a revving Rammer’s path, a rocket and a shield are drawn; today’s machines add nothing', () => {
    const n = (set: (f: ReturnType<typeof newField>) => void) => { const f = newField(1, 0), p = pen(); set(f); drawNewEnemies(p.g, 1.3, f, up); return p.n(); };
    const ram = (state: 'drive' | 'rev' | 'charge' | 'stall') => n(f => { addEnemy(f, 'rammer', { x: 0, y: 0 }).ram = { state, leftSec: 0.5, dir: 1, leftM: 20, next: -1 }; });
    expect(ram('rev')).toBeGreaterThan(0); expect(ram('charge')).toBeGreaterThan(0); expect(ram('stall')).toBeGreaterThan(0); expect(ram('drive')).toBe(0);
    expect(n(f => { f.rockets.push({ id: 1, pos: { x: 0, y: 0 }, dir: 1, leftSec: 3 }); })).toBeGreaterThan(0);
    const alone = n(f => { addEnemy(f, 'shieldTower', { x: 0, y: 0 }); }), covering = n(f => { addEnemy(f, 'shieldTower', { x: 0, y: 0 }); addEnemy(f, 'turret', { x: 10, y: 0 }); });
    expect(alone).toBeGreaterThan(0); expect(covering).toBeGreaterThan(alone);
    expect(n(f => { addEnemy(f, 'shieldTower', { x: 0, y: 0 }).frozenSec = 2; addEnemy(f, 'turret', { x: 10, y: 0 }); })).toBe(0);
    expect(n(f => { addEnemy(f, 'turret', { x: 0, y: 0 }); })).toBe(0);
    expect(n(f => { addEnemy(f, 'rocketTruck', { x: 0, y: 0 }).cd = 0.5; })).toBeGreaterThan(0); expect(n(f => { addEnemy(f, 'rocketTruck', { x: 0, y: 0 }).cd = 2; })).toBe(0);
  });
});
