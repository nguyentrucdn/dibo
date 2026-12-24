import { describe, it, expect } from 'vitest';
import type Phaser from 'phaser';
import { drawMonsterTricks, drawNewEnemies } from '../../src/render/fight/enemyArt';
import { drawBigWarnings } from '../../src/render/fight/bossArt';
import { makeBoss, makeGiant } from '../../src/game/bosses';
import { addEnemy, newField } from '../../src/game/enemies';
import type { Heli } from '../../src/game/helicopter';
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
    for (const dig of [undefined, { state: 'under', sec: 1 }, { state: 'rise', sec: 0.5 }, { state: 'up', sec: 1 }] as const) expect(tricks({ kind: 'mole', dig })).toBeGreaterThan(0);
    expect(tricks({ kind: 'witch', brew: { leftSec: 1, kind: 'slime', pos: { x: 20, y: 9 }, skin: 0 } })).toBeGreaterThan(0); expect(tricks({ kind: 'witch' })).toBe(0); expect(tricks({ wings: true })).toBeGreaterThan(0);
    for (const o of [{}, { kind: 'boomBug' }, { kind: 'beetle' }, { kind: 'frog' }] as const) expect(tricks(o)).toBe(0);
  });
  it('a revving Rammer’s path, a rocket and a shield are drawn; today’s machines add nothing', () => {
    const n = (set: (f: ReturnType<typeof newField>) => void) => { const f = newField(1, 0), p = pen(); set(f); drawNewEnemies(p.g, 1.3, f, up); return p.n(); };
    const ram = (state: 'drive' | 'rev' | 'charge' | 'stall') => n(f => { addEnemy(f, 'rammer', { x: 0, y: 0 }).ram = { state, leftSec: 0.5, dir: 1, leftM: 20, next: -1 }; });
    expect(ram('rev')).toBeGreaterThan(0); expect(ram('charge')).toBeGreaterThan(0); expect(ram('stall')).toBeGreaterThan(0); expect(ram('drive')).toBe(0);
    const heli = (state: Heli['state']) => n(f => { addEnemy(f, 'helicopter', { x: 0, y: 0 }).heli = { state, leftSec: 0.5, heading: 1, clock: 0, a: { x: 5, y: 0 }, b: { x: 35, y: 0 }, dir: 0, firedM: 9, burstIn: 0 }; });
    expect(heli('mark')).toBeGreaterThan(0); expect(heli('run')).toBeGreaterThan(0); expect(heli('fly')).toBe(0); expect(heli('hover')).toBe(0);
    for (const armSec of [0.5, 0]) expect(n(f => { f.mines.push({ id: 1, pos: { x: 0, y: 0 }, armSec, leftSec: 9 }); })).toBeGreaterThan(0);
    expect(n(f => { f.rockets.push({ id: 1, pos: { x: 0, y: 0 }, dir: 1, leftSec: 3 }); })).toBeGreaterThan(0);
    const alone = n(f => { addEnemy(f, 'shieldTower', { x: 0, y: 0 }); }), covering = n(f => { addEnemy(f, 'shieldTower', { x: 0, y: 0 }); addEnemy(f, 'turret', { x: 10, y: 0 }); });
    expect(alone).toBeGreaterThan(0); expect(covering).toBeGreaterThan(alone);
    expect(n(f => { addEnemy(f, 'shieldTower', { x: 0, y: 0 }).frozenSec = 2; addEnemy(f, 'turret', { x: 10, y: 0 }); })).toBe(0);
    expect(n(f => { addEnemy(f, 'turret', { x: 0, y: 0 }); })).toBe(0);
    expect(n(f => { addEnemy(f, 'rocketTruck', { x: 0, y: 0 }).cd = 0.5; })).toBeGreaterThan(0); expect(n(f => { addEnemy(f, 'rocketTruck', { x: 0, y: 0 }).cd = 2; })).toBe(0);
  });
  it('a giant’s wind-up and health, falling bombs and the beam are drawn; ordinary machines add nothing', () => {
    const n = (set: (f: ReturnType<typeof newField>) => void) => { const f = newField(1, 0), p = pen(); set(f); drawBigWarnings(p.g, p.g, 1.3, f, up); return p.n(); };
    const giant = (wind: boolean, kind: 'turret' | 'spinner') => n(f => { const e = addEnemy(f, kind, { x: 0, y: 0 }); e.hp = 3; makeGiant(e); if (wind) e.wind = { leftSec: 0.3, dir: 1 }; });
    expect(giant(false, 'turret')).toBeGreaterThan(0); for (const k of ['turret', 'spinner'] as const) expect(giant(true, k)).toBeGreaterThan(giant(false, k));
    const boss = (kind: 'fortress' | 'airship', o: object) => n(f => { const e = addEnemy(f, kind, { x: 0, y: 0 }); makeBoss(e, 1); Object.assign(e.boss!, o); });
    expect(boss('airship', {})).toBe(0); expect(boss('airship', { marks: [{ to: { x: 1, y: 1 }, leftSec: 0.5, ofSec: 1.2, r: 4 }] })).toBeGreaterThan(5);
    const plain = boss('fortress', {}); for (const beam of [{ dir: 0, turn: 1, warnSec: 1, leftSec: 5 }, { dir: 0, turn: -1, warnSec: 0, leftSec: 3 }]) expect(boss('fortress', { beam })).toBeGreaterThan(plain);
    expect(n(f => { addEnemy(f, 'turret', { x: 0, y: 0 }).hp = 3; })).toBe(0);
  });
  it('an outpost’s and a gun tower’s health and the headquarters’ dome are drawn; a tower under the dome shows none', () => {
    const n = (set: (f: ReturnType<typeof newField>) => void) => { const f = newField(1, 0), p = pen(); set(f); drawBigWarnings(p.g, p.g, 1.3, f, up); return p.n(); };
    expect(n(f => { Object.assign(addEnemy(f, 'outpost', { x: 0, y: 0 }), { site: 0, hp: 30, maxHp: 60 }); })).toBeGreaterThan(0);
    const tower = (o: object) => n(f => { Object.assign(addEnemy(f, 'turret', { x: 0, y: 0 }), { tower: true, hp: 30, maxHp: 40, ...o }); });
    expect(tower({})).toBeGreaterThan(0); expect(tower({ idle: true })).toBe(0);
    const hq = (o: object) => n(f => { const e = addEnemy(f, 'hq', { x: 0, y: 0 }); makeBoss(e, 1); Object.assign(e, o); });
    expect(hq({ idle: true, locked: true })).toBeGreaterThan(0); expect(hq({})).toBeGreaterThan(0);
  });
});
