import { describe, it, expect } from 'vitest';
import { QUESTS } from '../../../src/game/quests';
import { startRun, goalArrows } from '../../../src/game/run';
import { createFog } from '../../../src/game/fog';
import { MAX_SHOOTERS } from '../../../src/game/quests/survival';
import { SHOOTER_HP } from '../../../src/game/breakthrough';
import { TIERS, setTier } from '../../../src/game/arsenal';
import { addEnemy } from '../../../src/game/enemies';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { QuestEnv, QuestState, TickCtx } from '../../../src/game/quests/types';
import type { Vec2 } from '../../../src/map/types';
import { loadFixtureMap } from '../../fixtures';

const map = loadFixtureMap();
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const fresh = () => startRun(env, createFog(map), 5, 'survival');
const tick = (q: QuestState, pos: Vec2, o: Partial<TickCtx> = {}, dt = 1 / 30) =>
  QUESTS.survival.tick!(q, dt, env, { pos, heading: 0, fire: false, speed: 0, crashed: false, ...o });
const tickFor = (q: QuestState, pos: Vec2, secs: number) => { for (let i = 0; i < secs * 30; i++) tick(q, pos); };

describe('Survival with the arsenal', () => {
  it('starts on a scooter with 3 hearts', () => {
    const a = fresh().quest.arsenal!;
    expect(TIERS[a.tier]).toBe('scooter'); expect(a.hearts).toBe(3);
  });
  it('a shot costs a heart; the last one on the scooter ends the run', () => {
    const s = fresh(), q = s.quest;
    tick(q, s.vehicle.pos, { shot: true });
    expect(q.arsenal!.hearts).toBe(2); expect(q.counters.hearts).toBe(2);
    q.arsenal!.hearts = 1;
    tick(q, s.vehicle.pos, { shot: true });
    expect(q.over).toBe('defeated');
  });
  it('in a car, the last heart drops you to the scooter instead of ending', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!;
    setTier(a, 1); a.hearts = 1;
    tick(q, s.vehicle.pos, { shot: true });
    expect(q.over).toBe(false); expect(TIERS[a.tier]).toBe('scooter'); expect(a.hearts).toBe(3); expect(q.counters.hearts).toBe(3);
  });
  it('a street item appears about every 20 s, 80–200 m away', () => {
    const s = fresh(), q = s.quest;
    q.arsenal!.skillIn = 1e9;   // skill discs come closer, on their own clock
    tickFor(q, s.vehicle.pos, 41);
    const items = q.arsenal!.items.filter(i => i.kind !== 'upgrade');
    expect(items.length).toBeGreaterThanOrEqual(2);
    for (const it of items) { expect(d(it.pos, s.vehicle.pos)).toBeGreaterThanOrEqual(80 - 1e-6); expect(d(it.pos, s.vehicle.pos)).toBeLessThanOrEqual(200 + 1e-6); }
  });
  it('items left more than 300 m behind are cleared; a far crate comes back closer', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!, p = s.vehicle.pos;
    a.items = [
      { id: 901, kind: 'speed', pos: { x: p.x + 400, y: p.y } },
      { id: 902, kind: 'armour', pos: { x: p.x + 50, y: p.y } },
      { id: 903, kind: 'upgrade', pos: { x: p.x - 500, y: p.y } },
    ];
    a.tierSec = 80;
    tickFor(q, p, 1.1);
    expect(a.items.some(i => i.id === 901)).toBe(false);
    expect(a.items.some(i => i.id === 902)).toBe(true);
    const crates = a.items.filter(i => i.kind === 'upgrade');
    expect(crates).toHaveLength(1);
    expect(d(crates[0].pos, p)).toBeLessThanOrEqual(200 + 1e-6);
  });
  it('the first upgrade, off the scooter, comes sooner: after 45 s', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!, crates = () => a.items.filter(i => i.kind === 'upgrade').length;
    a.tierSec = 44; tickFor(q, s.vehicle.pos, 0.5); expect(crates()).toBe(0);
    tickFor(q, s.vehicle.pos, 2); expect(crates()).toBe(1);
  });
  it('from the car up, an upgrade crate appears after 75 s, only one at a time, none on the Gunship', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!;
    setTier(a, 1); a.tierSec = 74; tickFor(q, s.vehicle.pos, 0.5);
    expect(a.items.filter(i => i.kind === 'upgrade')).toHaveLength(0);
    tickFor(q, s.vehicle.pos, 2);
    const crates = a.items.filter(i => i.kind === 'upgrade');
    expect(crates).toHaveLength(1);
    expect(d(crates[0].pos, s.vehicle.pos)).toBeGreaterThanOrEqual(100 - 1e-6); expect(d(crates[0].pos, s.vehicle.pos)).toBeLessThanOrEqual(200 + 1e-6);
    tickFor(q, s.vehicle.pos, 3);
    expect(a.items.filter(i => i.kind === 'upgrade')).toHaveLength(1);
    expect(goalArrows(s).some(r => r.role === 'upgrade')).toBe(true);
    setTier(a, 4); a.items = []; a.tierSec = 200;
    tickFor(q, s.vehicle.pos, 2);
    expect(a.items.filter(i => i.kind === 'upgrade')).toHaveLength(0);
  });
  it('driving onto an item picks it up', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!;
    a.items.push({ id: 99, kind: 'missiles', pos: { x: s.vehicle.pos.x + 2, y: s.vehicle.pos.y } });
    tick(q, s.vehicle.pos);
    expect(a.missiles).toBe(3); expect(a.items.find(i => i.id === 99)).toBeUndefined();
  });
  it('shooters get +1 hp and the cap +3 per tier', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!, f = q.enemies!;
    setTier(a, 2); f.enemies = []; q.counters.spawnIn = 0;
    tick(q, s.vehicle.pos);
    expect(f.enemies).toHaveLength(1);
    expect(f.enemies[0].hp).toBe(SHOOTER_HP[f.enemies[0].kind] + 2);
    // The cap: full at the scooter's 20, room for more at the IFV's 26.
    const fill = (n: number) => { f.enemies = []; for (let i = 0; i < n; i++) addEnemy(f, 'turret', { x: s.vehicle.pos.x + 30, y: s.vehicle.pos.y }); };
    fill(MAX_SHOOTERS); q.counters.spawnIn = 0; tick(q, s.vehicle.pos);
    expect(f.enemies.length).toBe(MAX_SHOOTERS + 1);
    setTier(a, 0); fill(MAX_SHOOTERS); q.counters.spawnIn = 0; tick(q, s.vehicle.pos);
    expect(f.enemies.length).toBe(MAX_SHOOTERS);
  });
  it('the MBT drives over shooters; the scooter does not', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!, f = q.enemies!;
    f.enemies = []; addEnemy(f, 'turret', { ...s.vehicle.pos }).hp = 9;
    tick(q, s.vehicle.pos, { speed: 10 });
    expect(f.enemies).toHaveLength(1);
    setTier(a, 3);
    tick(q, s.vehicle.pos, { speed: 10 });
    expect(f.enemies).toHaveLength(0); expect(a.kills).toBe(1);
  });
  it('coins add 2 per kill, and the result counts them', () => {
    const q = fresh().quest;
    q.counters.sec = 130; q.over = 'defeated'; q.arsenal!.kills = 5;
    const r = QUESTS.survival.result(q, 100);
    expect(r.coins).toBe(75); expect(r.lines).toContain('Destroyed 5 shooters');
  });
  it('the badge shows hearts and the vehicle', () => {
    const q = fresh().quest;
    expect(QUESTS.survival.hud(q).badge).toBe('♥♥♥ · Scooter');
  });
  it('the fire and special buttons reach the arsenal', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!;
    a.missiles = 2;
    tick(q, s.vehicle.pos, { fire: true, special: true });
    expect(a.shots.length).toBeGreaterThan(0); expect(a.missiles).toBe(1);
  });
});
