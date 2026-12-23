import { describe, it, expect } from 'vitest';
import { newCarry, startBreakthrough, stepBreakthrough, type BMonster, type BreakState } from '../../src/game/breakthrough';
import { ABILITY, newAbilities, pressDash, pressSkill, tickAbilities, type Abilities } from '../../src/game/abilities';
import { MONSTERS } from '../../src/game/battle/battle';
import { addEnemy, type EnemyField, type EnemyKind } from '../../src/game/enemies';
import { QUESTS } from '../../src/game/quests';
import { startRun, stepRun } from '../../src/game/run';
import { createFog } from '../../src/game/fog';
import type { MonsterKind, QuestEnv, QuestState } from '../../src/game/quests/types';
import type { VehicleId } from '../../src/game/vehicles';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';

/** Streets every 50 m over 1000 × 600 m, and a building at x 8–14 just above y = 0's road. */
const roads: MapData['roads'] = [];
for (let y = -300; y <= 300; y += 50) roads.push({ id: `h${y}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 21 }, (_, i) => ({ x: -500 + 50 * i, y })) });
for (let x = -500; x <= 500; x += 50) roads.push({ id: `v${x}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 13 }, (_, i) => ({ x, y: -300 + 50 * i })) });
const grid: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 600 }, roads, pois: [],
  areas: [{ id: 'shop', kind: 'building', ring: [{ x: 10, y: 20 }, { x: 16, y: 20 }, { x: 16, y: 30 }, { x: 10, y: 30 }] }],
};
const env: QuestEnv = { map: grid, index: createSpatialIndex(grid), featured: new Set(), level: 1 };
const O = { x: 0, y: 0 }, d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const stage = (ab: Abilities, vehicle: VehicleId = 'taxi') => {
  const { state: b, field: f } = startBreakthrough(env, 7, newCarry(vehicle));
  b.monsters = []; b.items = []; f.enemies = []; f.graceSec = 0;
  const mon = (kind: MonsterKind, pos: Vec2, awake = true): BMonster => { const m = { id: b.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1, awake, frozenSec: 0 }; b.monsters.push(m); return m; };
  const gun = (kind: EnemyKind, pos: Vec2, hp: number) => { const e = addEnemy(f, kind, pos); e.hp = hp; e.cd = 1e9; return e; };
  const step = (pos: Vec2 = O, dt = 1 / 60) => { stepBreakthrough(b, f, dt, env, { pos, heading: 0, speed: 0, fire: false, shot: false, abilities: ab }); tickAbilities(ab, dt); };
  /** A dash from the origin along x: 0.35 s in 21 frames. */
  const dash = () => { pressDash(ab, O, 0); for (let i = 0; i < 21; i++) step({ x: i * 0.75, y: 0 }); };
  return { b, f, mon, gun, step, dash };
};
const skill = (id: Abilities['skill'], pos: Vec2 = O, q = {} as QuestState) => { const ab = newAbilities(id); pressSkill(ab, q, pos, 0); return ab; };

describe('Breakthrough: dash', () => {
  it('through a brute takes 2 hp once and costs you nothing', () => {
    const s = stage(newAbilities('emp')), m = s.mon('brute', { x: 8, y: 0 });
    s.b.shield = 1;
    s.dash();
    expect(m.hp).toBe(4); expect(s.b.monsters).toContain(m);
    expect([s.b.hearts, s.b.shield]).toEqual([5, 1]);
  });
  it('kills count like gun kills, monsters and shooters alike', () => {
    const s = stage(newAbilities('emp'));
    s.mon('slime', { x: 8, y: 0 }); s.gun('sniper', { x: 12, y: 2 }, 2); s.gun('turret', { x: 12, y: -2 }, 3); s.gun('sniper', { x: 8, y: 9 }, 2);
    s.dash();
    expect(s.b.monsters).toHaveLength(0); expect(s.b.zaps).toBe(2);
    expect(s.f.enemies.map(e => e.hp)).toEqual([1, 2]);   // the turret took 2 once; the far sniper none
  });
});

describe('Breakthrough: Deflect', () => {
  it('throws a touching monster 10 m and spares you', () => {
    const ab = skill('deflect'), s = stage(ab), m = s.mon('brute', { x: 4, y: 0 });
    s.step();
    expect(m.pos.x).toBeGreaterThan(13); expect(m.pos.x).toBeLessThan(14.5);
    expect(s.b.hearts).toBe(5); expect(ab.stopped).toBe(true); expect(m.hp).toBe(6);
  });
  it('never into a building: it goes past it instead; a bat goes straight over', () => {
    for (const kind of ['brute', 'bat'] as const) {
      const s = stage(skill('deflect')), m = s.mon(kind, { x: 7.9, y: 25 });
      s.step({ x: 4, y: 25 });
      if (kind === 'bat') expect(m.pos.x).toBeGreaterThan(17);
      else { expect(d(m.pos, { x: 7.9, y: 25 })).toBeGreaterThan(8); expect(surfaceAt(env.index, m.pos)).not.toBe('building'); }
    }
  });
  it('a bounced shot does 3 damage', () => {
    const ab = skill('deflect'), s = stage(ab), e = s.gun('turret', { x: 30, y: 0 }, 3), big = s.gun('catapult', { x: 0, y: 30 }, 4);
    ab.bounces.push({ pos: { x: 25, y: 0 }, target: e.id }, { pos: { x: 0, y: 25 }, target: big.id });
    for (let i = 0; i < 20; i++) s.step();
    expect(s.f.enemies).toEqual([big]); expect(big.hp).toBe(1); expect(s.b.zaps).toBe(1);
  });
});

describe('Breakthrough: Decoy and EMP', () => {
  it('monsters within 30 m go for the decoy (sleeping ones wake); farther ones come for you', () => {
    const ab = skill('decoy', { x: 100, y: 0 }), s = stage(ab);
    const near = s.mon('bat', { x: 100, y: 29 }), asleep = s.mon('bat', { x: 100, y: -29 }, false), far = s.mon('bat', { x: 100, y: 31 });
    for (let i = 0; i < 30; i++) s.step({ x: 100, y: 200 });
    expect(near.pos.y).toBeLessThan(29); expect(asleep.awake).toBe(true); expect(asleep.pos.y).toBeGreaterThan(-29);
    expect(far.pos.y).toBeGreaterThan(31);
  });
  it('one monster hugging it takes over 2 s to pop it, and stays', () => {
    const ab = skill('decoy', { x: 100, y: 0 }), s = stage(ab), m = s.mon('brute', { x: 101, y: 0 });
    let t = 0;
    while (ab.decoy && t < 6) { s.step({ x: 100, y: 200 }); t += 1 / 60; }
    expect(t).toBeGreaterThan(1.99); expect(t).toBeLessThan(3);
    expect(s.b.monsters).toContain(m);
  });
  it('a stunned monster stays put, then moves again', () => {
    const s = stage(newAbilities('emp')), bat = s.mon('bat', { x: 0, y: 40 }), brute = s.mon('brute', { x: 50, y: 0 });
    bat.stunSec = brute.stunSec = ABILITY.emp.freezeSec;
    for (let i = 0; i < 170; i++) s.step();
    expect(bat.pos).toEqual({ x: 0, y: 40 }); expect(brute.pos).toEqual({ x: 50, y: 0 });
    for (let i = 0; i < 40; i++) s.step();
    expect(bat.pos.y).toBeLessThan(40); expect(d(brute.pos, { x: 50, y: 0 })).toBeGreaterThan(0);
  });
  it('the quest hands its abilities over', () => {
    const run = startRun(env, createFog(grid), 5, 'breakthrough'), b: BreakState = run.quest.breakthrough!, f: EnemyField = run.quest.enemies!;
    b.monsters = [{ id: 900, kind: 'slime', pos: { x: run.vehicle.pos.x + 1, y: run.vehicle.pos.y }, hp: 1, next: -1, awake: true, frozenSec: 0 }]; f.enemies = [];
    stepRun(run, { throttle: 0, steer: 0, honk: false, dash: true }, 1 / 60, env);
    expect(b.monsters).toHaveLength(0); expect(b.hearts).toBe(5); expect(b.zaps).toBe(1);
  });
});

describe('Survival', () => {
  const fresh = () => {
    const s = startRun(env, createFog(grid), 5, 'survival'), q = s.quest;
    q.enemies!.enemies = []; q.enemies!.graceSec = 0; q.counters.spawnIn = 1e9;
    s.vehicle = { pos: { ...O }, heading: 0, speed: 0, wobbleSec: 0 };
    return s;
  };
  const idle = { throttle: 0, steer: 0, honk: false };
  it('a dash hits a shooter once for 2, and a kill counts', () => {
    const s = fresh(), q = s.quest;
    const a = addEnemy(q.enemies!, 'turret', { x: 10, y: 2 }), b = addEnemy(q.enemies!, 'sniper', { x: 10, y: -2 });
    a.hp = 5; b.hp = 2; a.cd = b.cd = 1e9;
    stepRun(s, { ...idle, dash: true }, 1 / 60, env);
    for (let i = 0; i < 25; i++) stepRun(s, idle, 1 / 60, env);
    expect(a.hp).toBe(3); expect(q.enemies!.enemies).toEqual([a]); expect(q.arsenal!.kills).toBe(1);
  });
  it('a bounced shot can kill, and counts', () => {
    const s = fresh(), q = s.quest, e = addEnemy(q.enemies!, 'turret', { x: 10, y: 0 });
    e.hp = 3; e.cd = 1e9;
    q.abilities!.bounces.push({ pos: { x: 8, y: 0 }, target: e.id });
    QUESTS.survival.tick!(q, 1 / 30, env, { pos: O, heading: 0, fire: false, speed: 0, crashed: false });
    expect(q.arsenal!.kills).toBe(1); expect(q.enemies!.enemies).toHaveLength(0);
  });
  it('no heart is lost to a bolt in the middle of a dash', () => {
    const s = fresh(), q = s.quest;
    stepRun(s, { ...idle, dash: true }, 1 / 60, env);
    q.enemies!.bullets.push({ kind: 'bolt', pos: { x: 8, y: 0 }, vel: { x: -34, y: 0 }, r: 2.2, leftM: 50, flownM: 0 });
    for (let i = 0; i < 25; i++) stepRun(s, idle, 1 / 60, env);
    expect(q.arsenal!.hearts).toBe(3);
  });
});
