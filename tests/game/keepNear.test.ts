import { describe, it, expect } from 'vitest';
import { addEnemy, keepNear, newField, KEEP_NEAR_M, MIN_FROM_YOU_M } from '../../src/game/enemies';
import { newCarry, startBreakthrough, stepBreakthrough, MIN_MONSTERS_NEAR } from '../../src/game/breakthrough';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';
import type { QuestEnv } from '../../src/game/quests/types';

/** Streets every 50 m over 2 km × 600 m. */
const roads: MapData['roads'] = [];
for (let y = -300; y <= 300; y += 50) roads.push({ id: `h${y}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 41 }, (_, i) => ({ x: -1000 + 50 * i, y })) });
for (let x = -1000; x <= 1000; x += 50) roads.push({ id: `v${x}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 13 }, (_, i) => ({ x, y: -300 + 50 * i })) });
const grid: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 2000, h: 600 }, roads, areas: [], pois: [] };
const env: QuestEnv = { map: grid, index: createSpatialIndex(grid), featured: new Set(), level: 1 };
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

describe('no long quiet stretches', () => {
  it('shooters left far behind are brought ahead of you, never on top of you', () => {
    const f = newField(5);
    for (let i = 0; i < 3; i++) addEnemy(f, 'turret', { x: -900, y: -250 + i * 50 });
    const me = { x: 0, y: 0 };
    for (let t = 0; t < 2; t += 0.1) keepNear(f, grid, me, 0, 0.1);
    const near = f.enemies.filter(e => d(e.pos, me) <= KEEP_NEAR_M);
    expect(near.length).toBeGreaterThanOrEqual(2);
    for (const e of near) { expect(d(e.pos, me)).toBeGreaterThanOrEqual(MIN_FROM_YOU_M); expect(e.pos.x).toBeGreaterThan(0); }   // ahead (heading east)
  });

  it('shooters already near are left alone', () => {
    const f = newField(5);
    const a = addEnemy(f, 'turret', { x: 90, y: 4 }), b = addEnemy(f, 'sniper', { x: -100, y: 54 });
    keepNear(f, grid, { x: 0, y: 0 }, 0, 1);
    expect([a.pos, b.pos]).toEqual([{ x: 90, y: 4 }, { x: -100, y: 54 }]);
  });

  it('Breakthrough: monsters left behind come round ahead again', () => {
    const r = startBreakthrough(env, 3, newCarry('taxi'));
    const b = r.state, f = r.field;
    f.enemies = []; b.items = [];
    b.monsters = b.monsters.slice(0, 5).map((m, i) => ({ ...m, pos: { x: -950, y: -300 + i * 50 }, awake: false }));
    const me = { x: 500, y: 0 };
    for (let t = 0; t < 3; t += 0.1) stepBreakthrough(b, f, 0.1, env, { pos: me, heading: 0, speed: 0, fire: false, shot: false });
    const near = b.monsters.filter(m => d(m.pos, me) <= KEEP_NEAR_M);
    expect(near.length).toBeGreaterThanOrEqual(MIN_MONSTERS_NEAR);
    for (const m of near) expect(d(m.pos, me)).toBeGreaterThanOrEqual(MIN_FROM_YOU_M - 1);
  });
});
