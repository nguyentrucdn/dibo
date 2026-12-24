import { describe, it, expect } from 'vitest';
import {
  startBreakthrough, stepBreakthrough, newCarry, stageFits, monsterKindsFor, ITEM_CAPS, WAKE_M, SHOOTER_HP,
  type Carry, type BreakState,
} from '../../src/game/breakthrough';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';
import type { QuestEnv } from '../../src/game/quests/types';
import type { EnemyField } from '../../src/game/enemies';

/** A grid of streets 1000 × 600 m, every 50 m. */
const roads: MapData['roads'] = [];
for (let y = -300; y <= 300; y += 50) roads.push({ id: `h${y}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 21 }, (_, i) => ({ x: -500 + 50 * i, y })) });
for (let x = -500; x <= 500; x += 50) roads.push({ id: `v${x}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 13 }, (_, i) => ({ x, y: -300 + 50 * i })) });
const grid: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 600 }, roads, areas: [], pois: [] };
const env: QuestEnv = { map: grid, index: createSpatialIndex(grid), featured: new Set(), level: 1 };
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const quiet = (carry: Carry) => {
  const r = startBreakthrough(env, 7, carry);
  r.state.monsters = []; r.state.items = []; r.field.enemies = []; r.field.graceSec = 0;
  return r;
};
const step = (b: BreakState, f: EnemyField, o: Partial<{ pos: Vec2; heading: number; speed: number; fire: boolean; shot: boolean }> = {}, dt = 1 / 60) =>
  stepBreakthrough(b, f, dt, env, { pos: { x: 0, y: 0 }, heading: 0, speed: 0, fire: false, shot: false, ...o });

describe('Breakthrough stage', () => {
  it('a long way from the start to the flag, through monsters, shooters and items', () => {
    const { state: b, field, start, flag } = startBreakthrough(env, 3, newCarry('taxi'));
    expect(d(start, flag)).toBeGreaterThanOrEqual(400);
    expect(b.monsters).toHaveLength(14);                 // 10 + 4 × stage 1
    expect(field.enemies).toHaveLength(8);               // 5 + 3 × stage 1
    expect(b.items.length).toBeGreaterThanOrEqual(7);
    for (const m of b.monsters) expect(d(m.pos, start)).toBeGreaterThanOrEqual(60);
    for (const e of field.enemies) { expect(d(e.pos, start)).toBeGreaterThanOrEqual(60); expect(e.hp).toBe(SHOOTER_HP[e.kind]); }
    for (const m of b.monsters) expect(monsterKindsFor(1)).toContain(m.kind);
    expect(b.hearts).toBe(5);
  });

  it('later stages: more of everything, and tougher monsters', () => {
    const late = startBreakthrough(env, 3, { ...newCarry('taxi'), stage: 5 });
    expect(late.state.monsters).toHaveLength(30);     // 10 + 4 × 5
    expect(late.field.enemies).toHaveLength(20);      // 5 + 3 × 5
    expect(monsterKindsFor(1)).toEqual(['slime', 'bat']);
    expect(monsterKindsFor(4)).toEqual(['slime', 'bat', 'ghost', 'frog', 'splitter', 'zombie', 'spider', 'boomBug', 'brute', 'beetle', 'mole']);
  });

  it('carries hearts, upgrades and zaps over from the last stage', () => {
    const { state: b } = startBreakthrough(env, 3, { ...newCarry('scooter'), stage: 2, hearts: 2, weapon: 3, engine: 1, shield: 2, zaps: 17 });
    expect([b.hearts, b.maxHearts, b.weapon, b.engine, b.shield, b.zaps, b.stage]).toEqual([2, 3, 3, 1, 2, 17, 2]);
  });

  it('goo kills a monster and counts the zap', () => {
    const { state: b, field } = quiet(newCarry('taxi'));
    b.monsters.push({ id: 900, kind: 'slime', pos: { x: 20, y: 0 }, hp: 1, next: -1, awake: false, frozenSec: 0 });
    for (let i = 0; i < 60; i++) step(b, field, { fire: i === 0 });
    expect(b.monsters).toHaveLength(0);
    expect(b.zaps).toBe(1);
  });

  it('a shooter takes several hits, then goes', () => {
    const { state: b, field } = quiet(newCarry('taxi'));
    field.enemies.push({ id: 1, kind: 'sniper', pos: { x: 20, y: 0 }, cd: 99, burst: 0, waveCd: 0, phase: 0, hp: SHOOTER_HP.sniper });
    expect(SHOOTER_HP).toMatchObject({ turret: 3, catapult: 4, spinner: 4, sniper: 2, zapper: 3 });
    for (let i = 0; i < 120; i++) step(b, field, { fire: true });
    expect(field.enemies).toHaveLength(0);
    expect(b.zaps).toBe(1);
  });

  it('touching a monster costs a heart, but the shield takes it first', () => {
    const { state: b, field } = quiet(newCarry('taxi'));
    b.shield = 1;
    b.monsters.push({ id: 901, kind: 'zombie', pos: { x: 1, y: 0 }, hp: 3, next: -1, awake: true, frozenSec: 0 });
    step(b, field);
    expect([b.hearts, b.shield]).toEqual([5, 0]);
    field.invulnSec = 0;
    b.monsters.push({ id: 902, kind: 'zombie', pos: { x: 1, y: 0 }, hp: 3, next: -1, awake: true, frozenSec: 0 });
    step(b, field);
    expect(b.hearts).toBe(4);
  });

  it('a shooter hit (from the road shooters) costs a heart too', () => {
    const { state: b, field } = quiet(newCarry('taxi'));
    step(b, field, { shot: true });
    expect(b.hearts).toBe(4);
  });

  it('the tank drives over slimes but not zombies; the truck over zombies too', () => {
    for (const [v, kind, hurt] of [['tank', 'slime', false], ['tank', 'zombie', true], ['truck', 'zombie', false]] as const) {
      const { state: b, field } = quiet(newCarry(v));
      b.monsters.push({ id: 903, kind, pos: { x: 1, y: 0 }, hp: 3, next: -1, awake: true, frozenSec: 0 });
      step(b, field, { speed: 8 });
      expect(b.hearts < b.maxHearts, `${v} vs ${kind}`).toBe(hurt);
      expect(b.monsters, `${v} vs ${kind}`).toHaveLength(0);
    }
  });

  it('monsters sleep until you come close, then chase you', () => {
    const { state: b, field } = quiet(newCarry('taxi'));
    b.monsters.push({ id: 904, kind: 'zombie', pos: { x: 100, y: 0 }, hp: 3, next: -1, awake: false, frozenSec: 0 });
    for (let i = 0; i < 60; i++) step(b, field);
    expect(b.monsters[0].pos.x).toBeCloseTo(100, 3);
    expect(WAKE_M).toBe(45);
    for (let i = 0; i < 60; i++) step(b, field, { pos: { x: 60, y: 0 } });
    expect(b.monsters[0].awake).toBe(true);
    expect(b.monsters[0].pos.x).toBeLessThan(99);
  });

  it('items: repair, blaster, engine and shield, each up to its cap', () => {
    const { state: b, field } = quiet(newCarry('taxi'));
    b.hearts = 4;
    for (const kind of ['repair', 'blaster', 'engine', 'shield'] as const) b.items.push({ id: b.nextId++, kind, pos: { x: 2, y: 0 } });
    step(b, field);
    expect([b.hearts, b.weapon, b.engine, b.shield]).toEqual([5, 2, 1, 2]);
    expect(b.items).toHaveLength(0);
    expect(ITEM_CAPS).toEqual({ hearts: 2, weapon: 4, engine: 4, shield: 4 });
    b.weapon = 4; b.engine = 4; b.shield = 4; b.hearts = b.maxHearts + 2;
    for (const kind of ['repair', 'blaster', 'engine', 'shield'] as const) b.items.push({ id: b.nextId++, kind, pos: { x: 2, y: 0 } });
    step(b, field);
    expect([b.hearts, b.weapon, b.engine, b.shield]).toEqual([b.maxHearts + 2, 4, 4, 4]);
  });

  it('the ambulance heals a heart every 25 s, up to its starting hearts', () => {
    const { state: b, field } = quiet(newCarry('ambulance'));
    b.hearts = 2;
    for (let t = 0; t < 26; t += 0.1) step(b, field, {}, 0.1);
    expect(b.hearts).toBe(3);
    for (let t = 0; t < 100; t += 0.1) step(b, field, {}, 0.1);
    expect(b.hearts).toBe(4);
  });

  it("the ice-cream van's goo freezes: monsters slow down, shooters stop firing", () => {
    const { state: b, field } = quiet(newCarry('icecream'));
    b.monsters.push({ id: 905, kind: 'brute', pos: { x: 20, y: 0 }, hp: 6, next: -1, awake: true, frozenSec: 0 });
    field.enemies.push({ id: 2, kind: 'turret', pos: { x: 0, y: 20 }, cd: 99, burst: 0, waveCd: 0, phase: 0, hp: 3 });
    for (let i = 0; i < 40; i++) step(b, field, { fire: i === 0, heading: 0 });
    expect(b.monsters[0].frozenSec).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) step(b, field, { fire: i === 0, heading: Math.PI / 2 });
    expect(field.enemies[0].frozenSec ?? 0).toBeGreaterThan(0);
  });

  it('out of hearts: the run is over', () => {
    const { state: b, field } = quiet(newCarry('sports'));
    step(b, field, { shot: true }); field.invulnSec = 0;
    const r = step(b, field, { shot: true });
    expect(b.hearts).toBe(0);
    expect(r.dead).toBe(true);
  });
});

describe('Breakthrough start and flag', () => {
  // A long main street, and past a gap at its east end a short street that doesn't join it (across a river, say).
  const line = (id: string, x0: number, x1: number) => ({ id, cls: 'minor' as const, widthM: 8, roundabout: false, pts: Array.from({ length: (x1 - x0) / 10 + 1 }, (_, i) => ({ x: x0 + 10 * i, y: 0 })) });
  const split: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 200 }, roads: [line('main', -500, 250), line('island', 300, 500)], areas: [], pois: [] };
  const splitEnv: QuestEnv = { map: split, index: createSpatialIndex(split), featured: new Set(), level: 1 };

  it('are always joined by road: both sit on the biggest connected street network', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { start, flag } = startBreakthrough(splitEnv, seed, newCarry('taxi'));
      expect(start.x).toBeLessThanOrEqual(250);
      expect(flag.x).toBeLessThanOrEqual(250);
      expect(d(start, flag)).toBeGreaterThanOrEqual(300);
    }
  });

  it('stay far apart even when the street network covers only part of the map', () => {
    // 400 m of street at the west end of a 1000 m map: the ±0.33 targets would land only 230 m apart.
    const west: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 200 }, roads: [line('main', -500, -100)], areas: [], pois: [] };
    const westEnv: QuestEnv = { map: west, index: createSpatialIndex(west), featured: new Set(), level: 1 };
    for (let seed = 1; seed <= 10; seed++) {
      const { start, flag } = startBreakthrough(westEnv, seed, newCarry('taxi'));
      expect(d(start, flag)).toBeGreaterThanOrEqual(390);
    }
    expect(stageFits(west)).toBe(true);
  });

  it('a place whose streets are too small for a stage does not fit', () => {
    const tiny: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 200 }, roads: [line('main', -100, 100)], areas: [], pois: [] };
    expect(stageFits(tiny)).toBe(false);
    expect(stageFits(split)).toBe(true);
  });
});
