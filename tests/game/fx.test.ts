import { describe, it, expect } from 'vitest';
import { FX_CAP, pushFx, type Fx } from '../../src/game/fx';
import { addEnemy, newField, stepEnemies } from '../../src/game/enemies';
import { newCarry, startBreakthrough, stepBreakthrough, SHOOTER_HP } from '../../src/game/breakthrough';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';
import type { QuestEnv } from '../../src/game/quests/types';

const open = () => false;
const roads: MapData['roads'] = [];
for (let y = -300; y <= 300; y += 50) roads.push({ id: `h${y}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 21 }, (_, i) => ({ x: -500 + 50 * i, y })) });
const grid: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 600 }, roads, areas: [], pois: [] };
const env: QuestEnv = { map: grid, index: createSpatialIndex(grid), featured: new Set(), level: 1 };
const kinds = (l: Fx[]) => l.map(e => e.k);

describe('effect events', () => {
  it('the list keeps only the latest events', () => {
    const l: Fx[] = [];
    for (let i = 0; i < 100; i++) pushFx(l, { k: 'pop', pos: { x: i, y: 0 } });
    expect(l).toHaveLength(FX_CAP);
    expect(FX_CAP).toBe(64);
    expect((l[l.length - 1] as { pos: Vec2 }).pos.x).toBe(99);
  });

  it('a turret in range fires: one fire event', () => {
    const f = newField(1);
    const e = addEnemy(f, 'turret', { x: 30, y: 0 }); e.cd = 0;
    stepEnemies(f, 0.01, { x: 0, y: 0 }, { x: 0, y: 0 }, open);
    expect(f.fx).toEqual([{ k: 'fire', kind: 'turret', pos: { x: 30, y: 0 }, dir: Math.PI }]);
  });

  it('a mortar shell lands: fire, then land; a hit is a hurt', () => {
    const f = newField(1);
    const e = addEnemy(f, 'catapult', { x: 30, y: 0 }); e.cd = 0;
    for (let i = 0; i < 200; i++) stepEnemies(f, 0.01, { x: 0, y: 0 }, { x: 0, y: 0 }, open);
    expect(kinds(f.fx).slice(0, 3)).toEqual(['fire', 'land', 'hurt']);
  });

  it('a zapper going live is a zap event', () => {
    const f = newField(1);
    const e = addEnemy(f, 'zapper', { x: 20, y: 0 }); e.cd = 0;
    for (let i = 0; i < 150; i++) stepEnemies(f, 0.01, { x: 0, y: 30 }, { x: 0, y: 0 }, open);
    expect(kinds(f.fx)).toContain('zap');
  });
});

describe('Breakthrough effect events', () => {
  const quiet = () => {
    const r = startBreakthrough(env, 7, newCarry('tank'));
    r.state.monsters = []; r.state.items = []; r.field.enemies = []; r.field.graceSec = 0;
    return r;
  };
  const step = (b: ReturnType<typeof quiet>['state'], f: ReturnType<typeof quiet>['field'], o: Partial<{ pos: Vec2; fire: boolean; shot: boolean }> = {}) =>
    stepBreakthrough(b, f, 1 / 60, env, { pos: { x: 0, y: 0 }, heading: 0, speed: 0, fire: false, shot: false, ...o });

  it('firing is a shoot; destroying a shooter is a boom; a hit that does not destroy is a ding', () => {
    const { state: b, field } = quiet();
    field.enemies.push({ id: 1, kind: 'turret', pos: { x: 20, y: 0 }, cd: 99, burst: 0, waveCd: 0, phase: 0, hp: SHOOTER_HP.turret });
    for (let i = 0; i < 200; i++) step(b, field, { fire: true });
    expect(kinds(b.fx)).toContain('shoot');
    expect(kinds(b.fx)).toContain('ding');
    expect(kinds(b.fx)).toContain('boom');
  });

  it('a monster zapped is a pop', () => {
    const { state: b, field } = quiet();
    b.monsters.push({ id: 9, kind: 'slime', pos: { x: 20, y: 0 }, hp: 1, next: -1, awake: false, frozenSec: 0 });
    for (let i = 0; i < 60; i++) step(b, field, { fire: i === 0 });
    expect(kinds(b.fx)).toContain('pop');
  });

  it('collecting an item is a pickup; a hit the shield takes is a block, otherwise a hurt', () => {
    const { state: b, field } = quiet();
    b.items.push({ id: 5, kind: 'engine', pos: { x: 1, y: 0 } });
    b.shield = 1;
    step(b, field, { shot: true });
    expect(kinds(b.fx)).toEqual(['block', 'pickup']);
    b.fx.length = 0;
    b.monsters.push({ id: 10, kind: 'zombie', pos: { x: 1, y: 0 }, hp: 3, next: -1, awake: true, frozenSec: 0 });
    field.invulnSec = 0;
    step(b, field);
    expect(kinds(b.fx)).toEqual(['hurt']);
  });
});
