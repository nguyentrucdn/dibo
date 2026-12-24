import { describe, it, expect } from 'vitest';
import { SURVIVAL_TIERS, TIERS, arsenalMods, pickUp, setTier } from '../../src/game/arsenal';
import { MONSTERS } from '../../src/game/battle/battle';
import { addEnemy, type EnemyKind } from '../../src/game/enemies';
import { FLIGHT, FLY_KINDS, type FlyKind } from '../../src/game/flight';
import { createFog } from '../../src/game/fog';
import { NEW } from '../../src/game/newEnemies';
import type { MonsterKind } from '../../src/game/quests/types';
import type { StreetMonster } from '../../src/game/streetMonsters';
import { startRun, stepRun } from '../../src/game/run';
import { MAX_SPEED } from '../../src/game/vehicle';
import { insideWorld, surfaceAt } from '../../src/map/spatial';
import type { Vec2 } from '../../src/map/types';
import { O, d, env } from '../fixtures/street';
import { hanoiEnv } from '../fixtures/unchanged';

const FRAME = 1 / 60, ROOF = { x: 25, y: 25 };
/** A quiet Survival run through the real game loop: nobody about, you at the origin. The block right of and above it is a building. */
const run = (e = env, at: Vec2 = O) => {
  const s = startRun(e, createFog(e.map), 4, 'survival'), q = s.quest, a = q.arsenal!, f = q.enemies!;
  s.vehicle = { pos: { ...at }, heading: 0, speed: 0, wobbleSec: 0 }; f.enemies = []; f.graceSec = 0; a.items = [];
  const step = (o: object = {}) => { q.counters.spawnIn = a.monsterIn = a.streetIn = a.skillIn = 1e9; a.giantAt = a.airshipAt = 1e9; stepRun(s, { throttle: 0, steer: 0, honk: false, ...o } as Parameters<typeof stepRun>[1], FRAME, e); };
  const go = (sec: number, o: object = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) step(o); };
  const mon = (kind: MonsterKind, pos: Vec2) => { const m: StreetMonster = { id: a.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1, awake: true, frozenSec: 0 }; a.monsters.push(m); return m; };
  const gun = (kind: EnemyKind, pos: Vec2) => { const x = addEnemy(f, kind, pos); x.hp = 9; x.cd = 0; return x; };
  return { s, q, a, f, step, go, mon, gun, fly: () => { pickUp(a, 'fly'); step(); } };
};
const solid = (e: typeof env, p: Vec2) => ['building', 'water'].includes(surfaceAt(e.index, p));

describe('the flight pickup', () => {
  it('a disc near you at 0:45, one at a time; the next 90 s after you land', () => {
    const r = run(hanoiEnv, { ...hanoiEnv.map.roads[40].pts[0] }), discs = () => r.a.items.filter(i => FLY_KINDS.includes(i.kind as FlyKind)); r.go(44.5); expect(discs()).toHaveLength(0); r.go(1); expect(discs()).toHaveLength(1);
    expect(d(discs()[0].pos, r.s.vehicle.pos)).toBeLessThan(115); r.go(30); expect(discs()).toHaveLength(1);
    r.s.vehicle.pos = { ...discs()[0].pos }; r.step(); expect(r.a.air.up).toBe(true); expect(discs()).toHaveLength(0);
    r.go(24); expect(r.a.air.up).toBe(false); r.go(84); expect(discs()).toHaveLength(0); r.go(7); expect(discs()).toHaveLength(1);
  }, 20_000);
  it('20 s at 1.3 times normal speed, over houses, keeping your hearts and gun; whatever you drove', () => {
    for (const tier of [0, 3]) {
      const r = run(); setTier(r.a, tier); r.a.hearts = 2; r.a.gun = 3; r.fly(); expect([r.a.hearts, r.a.gun, r.a.tier]).toEqual([2, 3, tier]); expect(arsenalMods(r.a).speedMul).toBeCloseTo(1.3);
      r.s.vehicle.heading = Math.PI / 4; let over = false; for (let i = 0; i < 180; i++) { r.step({ throttle: 1 }); over ||= solid(env, r.s.vehicle.pos); } expect(over).toBe(true); expect(r.s.vehicle.speed).toBeCloseTo(MAX_SPEED * 1.3, 1);
      r.go(16.5); expect(r.a.air.sec).toBeGreaterThan(0); expect(r.a.air.up).toBe(true); r.go(3); expect(r.a.air.up).toBe(false);
    }
  });
  it('never leaves the map', () => { const r = run(); r.fly(); r.s.vehicle.pos = { x: 440, y: 0 }; r.go(12, { throttle: 1 }); expect(insideWorld(env.index, r.s.vehicle.pos)).toBe(true); });
  it('over open ground you land where you are; over a roof you glide to a street, unhurt, and drive on', () => {
    const r = run(); r.fly(); r.a.air.sec = 0.01; r.step(); expect(r.a.air.up).toBe(false); expect(d(r.s.vehicle.pos, O)).toBeLessThan(0.5);
    const g = run(); g.fly(); g.s.vehicle.pos = { ...ROOF }; g.a.air.sec = 0.01; g.step(); expect(g.a.air.glide).not.toBeNull(); const hearts = g.a.hearts; let t = 0;
    while (g.a.air.up && t < 5) { g.f.bullets.push({ kind: 'bolt', pos: { ...g.s.vehicle.pos }, vel: { x: 1, y: 0 }, r: 2, leftM: 1, flownM: 0 }); g.step({ throttle: 1, steer: 1 }); t += FRAME; }
    expect(t).toBeLessThan(2.5); expect(surfaceAt(env.index, g.s.vehicle.pos)).toBe('road'); expect(g.a.hearts).toBe(hearts); const at = { ...g.s.vehicle.pos }; g.go(2, { throttle: 1 }); expect(d(g.s.vehicle.pos, at)).toBeGreaterThan(5);
  });
  it('from any roof or lake of a real city, it lands on a street', () => {
    let tried = 0;
    for (let i = 0; i < 400 && tried < 25; i++) {
      const p = { x: Math.sin(i * 12.9) * 550, y: Math.cos(i * 78.2) * 550 }; if (!solid(hanoiEnv, p) || !insideWorld(hanoiEnv.index, p)) continue; tried++;
      const r = run(hanoiEnv, p); r.a.air = { ...r.a.air, up: true, sec: 0.01 }; let t = 0; while (r.a.air.up && t < 12) { r.step(); t += FRAME; } expect(solid(hanoiEnv, r.s.vehicle.pos)).toBe(false); expect(t).toBeLessThan(8);
    }
    expect(tried).toBeGreaterThan(15);
  });
});

describe('the Gunship', () => {
  it('comes after the MBT, flies for good, and drops back to the MBT on a street', () => {
    expect(TIERS).toEqual(['scooter', 'car', 'ifv', 'mbt', 'gunship']); expect(SURVIVAL_TIERS.gunship).toMatchObject({ hearts: 6, speed: 1.3, power: 2, crushTier: 0 });
    const r = run(); setTier(r.a, 3); pickUp(r.a, 'upgrade'); r.step(); expect(r.a.tier).toBe(4); expect(r.a.air.up).toBe(true); r.go(40); expect(r.a.air.up).toBe(true); expect(r.a.items.filter(i => i.kind === 'fly' || i.kind === 'upgrade')).toEqual([]);
    r.s.vehicle.pos = { ...ROOF }; r.a.hearts = 1; r.f.bullets.push({ kind: 'bolt', pos: { ...ROOF }, vel: { x: 1, y: 0 }, r: 2, leftM: 1, flownM: 0 }); r.step();
    expect(TIERS[r.a.tier]).toBe('mbt'); expect(r.a.hearts).toBe(9); r.go(3); expect(r.a.air.up).toBe(false); expect(solid(env, r.s.vehicle.pos)).toBe(false);
  });
});

describe('in the air everything can still hit you', () => {
  it('every machine, also over a roof', () => {
    for (const kind of ['turret', 'catapult', 'spinner', 'sniper', 'zapper', 'rammer', 'rocketTruck', 'helicopter'] as const) {
      const r = run(); r.fly(); r.a.air.sec = 1e3; r.s.vehicle.pos = { ...ROOF }; r.gun(kind, { x: 0, y: 25 }); const was = r.f.hits; r.go(14); expect(r.f.hits, kind).toBeGreaterThan(was);
    }
  });
  it('a mine, a web, and every monster but the Swamp witch, which come straight over the houses', () => {
    const r = run(); r.fly(); r.a.air.sec = 1e3; r.s.vehicle.pos = { ...ROOF }; r.f.mines.push({ id: 1, pos: { ...ROOF }, armSec: 0, leftSec: 9 }); const hits = r.f.hits; r.step(); expect(r.f.hits).toBe(hits + 1);
    const w = run(); w.fly(); w.a.air.sec = 1e3; w.s.vehicle.pos = { ...ROOF }; w.a.webs.push({ pos: { x: 12, y: 25 }, dir: { x: 1, y: 0 }, leftM: 30 }); w.go(1); expect(w.a.stuckSec).toBeGreaterThan(0);
    for (const kind of ['slime', 'ghost', 'zombie', 'brute', 'bat', 'frog', 'spider', 'splitter', 'mini', 'boomBug', 'beetle', 'mole'] as const) {
      const s = run(); s.fly(); s.a.air.sec = 1e3; s.s.vehicle.pos = { ...ROOF }; s.a.hearts = 3; const m = s.mon(kind, { x: 25, y: 0 }); let off = 0, t = 0;
      while (s.a.hearts === 3 && t < 16) { s.step(); t += FRAME; off = Math.max(off, Math.abs(m.pos.x - 25)); } expect(s.a.hearts, kind).toBeLessThan(3); expect(off, kind).toBeLessThan(1);
    }
    const s = run(); s.fly(); s.a.air.sec = 1e3; const x = s.mon('witch', { x: 90, y: 60 }); s.go(25); expect(d(x.pos, O)).toBeLessThan(40); expect(d(x.pos, O)).toBeGreaterThan(20);
  });
  it('when you land they all go back to a street, walk again, and a Rammer isn’t stuck on a roof', () => {
    const r = run(); r.fly(); r.a.air.sec = 1e3; const ms = (['slime', 'frog', 'spider', 'beetle', 'witch'] as const).map((k, i) => r.mon(k, { x: 14 + i * 5, y: 26 })), ram = r.gun('rammer', { x: 24, y: 30 }); ram.cd = 1e9; r.s.vehicle.pos = { x: 100, y: 34 }; r.step(); expect(ram.ram?.flew).toBe(true); r.s.vehicle.pos = { x: -200, y: 0 }; r.step(); expect(ms.every(m => m.wings)).toBe(true);
    r.a.air.sec = 0; r.a.hearts = 9; for (let i = 0; i < 60 * 16; i++) { r.a.hearts = 9; r.step(); } for (const m of ms) { expect(m.wings, m.kind).toBeFalsy(); expect(solid(env, m.pos), m.kind).toBe(false); } expect(solid(env, ram.pos)).toBe(false); expect(d(ram.pos, { x: 24, y: 30 })).toBeGreaterThan(10);
  });
  it('on the ground nothing grows wings', () => { const r = run(); const m = r.mon('slime', { x: 60, y: 0 }); r.go(2); expect(m.wings).toBeFalsy(); });
});

describe('your weapons from the air', () => {
  it('goo and missiles pass over roofs and hit what is on the ground; bombs too; you don’t flatten anything', () => {
    const r = run(); r.fly(); r.a.air.sec = 1e3; r.s.vehicle.pos = { x: 0, y: 25 }; const t = r.gun('turret', { x: 50, y: 25 }); t.cd = 1e9; r.step({ honk: true }); r.go(1.5); expect(t.hp).toBe(8);
    r.a.missiles = 1; r.step({ special: true }); r.go(1.6); expect(t.hp).toBe(2); r.s.vehicle.pos = { x: 50, y: 25 }; t.hp = 20; r.a.bombs = 1; r.a.special = 'bombs'; r.step({ special: true }); r.go(1.7); expect(t.hp).toBe(12);
    const g = run(); setTier(g.a, 3); g.fly(); const x = g.gun('turret', { x: 14, y: 0 }); x.cd = 1e9; g.go(1.5, { throttle: 1 }); expect(g.f.enemies).toContain(x); expect(FLIGHT.sec).toBe(20); expect(NEW.nearM).toBe(150);
  });
});
