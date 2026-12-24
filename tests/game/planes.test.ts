import { describe, it, expect } from 'vitest';
import { TIERS, craftOf, newArsenal, pickUp, setTier, tierDef } from '../../src/game/arsenal';
import { MONSTERS } from '../../src/game/battle/battle';
import { makeGiant } from '../../src/game/bosses';
import { addEnemy, type EnemyKind } from '../../src/game/enemies';
import { CRAFT, FLIGHT, FLY_KINDS, UFO, type FlyKind } from '../../src/game/flight';
import { createFog } from '../../src/game/fog';
import { flightDisc } from '../../src/game/quests/arsenalRun';
import type { MonsterKind } from '../../src/game/quests/types';
import { newRaid, stepRaid } from '../../src/game/raid/raid';
import { startRun, stepRun } from '../../src/game/run';
import type { StreetMonster } from '../../src/game/streetMonsters';
import { MAX_SPEED } from '../../src/game/vehicle';
import { insideWorld, surfaceAt } from '../../src/map/spatial';
import type { Vec2 } from '../../src/map/types';
import { O, d, env, grid } from '../fixtures/street';
import { hanoiEnv } from '../fixtures/unchanged';
import { newField } from '../../src/game/enemies';

const FRAME = 1 / 60, ROOF = { x: 25, y: 25 };
const run = (e = env, at: Vec2 = O) => {
  const s = startRun(e, createFog(e.map), 4, 'survival'), q = s.quest, a = q.arsenal!, f = q.enemies!;
  s.vehicle = { pos: { ...at }, heading: 0, speed: 0, wobbleSec: 0 }; f.enemies = []; f.graceSec = 0; a.items = [];
  const step = (o: object = {}) => { q.counters.spawnIn = a.monsterIn = a.streetIn = a.skillIn = a.weaponIn = 1e9; a.giantAt = a.airshipAt = 1e9; stepRun(s, { throttle: 0, steer: 0, honk: false, ...o } as Parameters<typeof stepRun>[1], FRAME, e); };
  const go = (sec: number, o: object = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) step(o); };
  const mon = (kind: MonsterKind, pos: Vec2) => { const m: StreetMonster = { id: a.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1, awake: true, frozenSec: 0 }; a.monsters.push(m); return m; };
  const gun = (kind: EnemyKind, pos: Vec2, hp = 30) => { const x = addEnemy(f, kind, pos); x.hp = hp; x.cd = 1e9; return x; };
  return { s, q, a, f, step, go, mon, gun, fly: (k: FlyKind, sec = 20) => { pickUp(a, k); a.air.sec = sec; step(); } };
};
const solid = (e: typeof env, p: Vec2) => ['building', 'water'].includes(surfaceAt(e.index, p));

describe('planes', () => {
  it('the jet: 20 s, never slower than a cruise, flies straight when you let go, wide turns', () => {
    const r = run(); r.fly('jet'); expect(craftOf(r.a)).toBe('jet'); expect(r.a.air.sec).toBeLessThanOrEqual(FLIGHT.sec); const top = MAX_SPEED * CRAFT.jet.speed;
    r.go(2); expect(r.s.vehicle.speed).toBeCloseTo(top * 0.6, 0); expect(r.s.vehicle.heading).toBeCloseTo(0); r.go(1, { throttle: -1 }); expect(r.s.vehicle.speed).toBeCloseTo(top * 0.6, 0); r.go(2, { throttle: 1 }); expect(r.s.vehicle.speed).toBeCloseTo(top, 0);
    const turned = (k: FlyKind) => { const x = run(); x.fly(k); x.go(0.5, { steer: 1 }); return x.s.vehicle.heading; }; expect(turned('jet')).toBeLessThan(turned('fly') * 0.8);
  });
  it('turns back by itself before the edge of the map, from any side, and never leaves it', () => {
    for (const k of ['jet', 'star'] as const) for (let i = 0; i < 12; i++) {
      const r = run(env, { x: 0, y: 0 }); if (k === 'jet') r.fly('jet', 1e3); else { setTier(r.a, 4, true); r.step(); } r.s.vehicle.heading = i * 0.55; const speeds: number[] = [];
      for (let t = 0; t < 40 * 60; t++) { r.step({ throttle: i % 2 }); if (t > 180) speeds.push(r.s.vehicle.speed); if (!insideWorld(env.index, r.s.vehicle.pos)) throw new Error(`${k} ${i} left`); }
      expect(Math.min(...speeds), `${k} ${i}`).toBeGreaterThan(MAX_SPEED * 0.8);
    }
  });
  it('a web still holds it, and it lands like the helicopter does', () => {
    const r = run(); r.fly('jet'); r.go(1); r.a.stuckSec = 0.5; const at = { ...r.s.vehicle.pos }; r.go(0.3); expect(d(at, r.s.vehicle.pos)).toBeLessThan(1);
    const g = run(); g.fly('jet'); g.s.vehicle.pos = { ...ROOF }; g.a.air.sec = 0.01; g.go(4); expect(g.a.air.up).toBe(false); expect(solid(env, g.s.vehicle.pos)).toBe(false);
  });
  it('a dash drops a line of small bombs; the helicopter’s doesn’t', () => {
    const drop = (k: FlyKind) => { const r = run(), e = r.gun('turret', { x: 14, y: 3 }); r.fly(k); r.step({ dash: true }); let most = 0; for (let i = 0; i < 60; i++) { r.step(); most = Math.max(most, r.a.bombList.length); } return { most, lost: 30 - e.hp! }; };
    const jet = drop('jet'); expect(jet.most).toBeGreaterThanOrEqual(3); expect(jet.lost).toBeGreaterThan(5); expect(drop('fly').most).toBe(0);
    const r = run(); r.fly('jet'); r.step({ dash: true }); r.go(1); r.a.bombList = []; r.q.abilities!.dashCd = 0; r.step({ dash: true }); r.go(0.2); expect(r.a.bombList.length).toBeGreaterThan(1);
  });
});

describe('the Starfighter', () => {
  it('in Survival an upgrade from the MBT is two discs: take one and the other goes', () => {
    for (const kind of ['upgrade', 'scifi'] as const) {
      const r = run(); setTier(r.a, 3); r.a.items = [{ id: 900, kind: 'upgrade', pos: { x: 100, y: 0 } }]; r.step(); expect(r.a.items.map(i => i.kind)).toEqual(['upgrade', 'scifi']);
      const [x, y] = r.a.items; expect(d(x.pos, y.pos)).toBeCloseTo(14); expect(solid(env, y.pos)).toBe(false);
      r.s.vehicle.pos = { ...r.a.items.find(i => i.kind === kind)!.pos }; r.step(); expect(r.a.items).toHaveLength(0); expect(r.a.tier).toBe(4); expect(craftOf(r.a)).toBe(kind === 'scifi' ? 'star' : 'heli'); expect(tierDef(r.a).name).toBe(kind === 'scifi' ? 'Starfighter' : 'Gunship');
    }
  });
  it('twin guns, stays up for good, and lost it drops you back to the MBT', () => {
    const r = run(); setTier(r.a, 4, true); expect(r.a.hearts).toBe(5); r.step(); r.step({ honk: true }); expect(r.a.shots).toHaveLength(2); expect(Math.abs(r.a.shots[0].pos.y - r.a.shots[1].pos.y)).toBeCloseTo(5); r.go(30); expect(r.a.air.up).toBe(true);
    r.a.hearts = 1; r.f.bullets.push({ kind: 'bolt', pos: { ...r.s.vehicle.pos }, vel: { x: 1, y: 0 }, r: 3, leftM: 1, flownM: 0 }); r.step(); expect(TIERS[r.a.tier]).toBe('mbt'); expect(r.a.banner!.text).toBe('Lost the Starfighter — back to an MBT');
  });
  it('shots pass through its barrel roll', () => {
    const r = run(); setTier(r.a, 4, true); r.step(); r.step({ dash: true }); r.f.bullets.push({ kind: 'bolt', pos: { ...r.s.vehicle.pos }, vel: { x: 45, y: 0 }, r: 3, leftM: 10, flownM: 0 }); r.go(0.15); expect(r.a.hearts).toBe(5);
  });
  it('in a raid the fourth outpost leaves a disc that swaps the Gunship for it, and back', () => {
    const f = newField(1), { raid } = newRaid(hanoiEnv, f, 5, 3, 2), ps = [0, 1].map(() => { const ars = newArsenal(1); setTier(ars, 3); return { pos: { ...raid.sites[0].pos }, ars }; }); raid.alert = 3;
    f.enemies = f.enemies.filter(e => e.site !== 0); stepRaid(raid, { field: f, street: ps[0].ars, players: ps }, 0.1, hanoiEnv); expect(ps[0].ars.fallen.at(-1)!.swaps).toBe(2); expect(ps[1].ars.fallen).toHaveLength(0);
    const a = ps[1].ars; expect(tierDef(a).name).toBe('Gunship'); pickUp(a, 'swap'); expect(tierDef(a).name).toBe('Starfighter'); expect(a.hearts).toBe(5); pickUp(a, 'swap'); expect(tierDef(a).name).toBe('Gunship');
  });
  it('a swap disc waits while you have nothing to swap', () => { const r = run(); r.a.items = [{ id: 5, kind: 'swap', pos: O }]; r.step(); expect(r.a.items).toHaveLength(1); setTier(r.a, 4); r.s.vehicle.pos = { ...O }; r.step(); expect(r.a.items).toHaveLength(0); expect(craftOf(r.a)).toBe('star'); });
});

describe('the UFO', () => {
  it('stops and turns at once', () => {
    const r = run(); r.fly('ufo'); r.go(0.6, { throttle: 1 }); expect(r.s.vehicle.speed).toBeCloseTo(MAX_SPEED * CRAFT.ufo.speed, 0); r.go(0.3, { steer: 1 }); expect(r.s.vehicle.heading).toBeGreaterThan(2.5);
  });
  it('picks up the nearest small enemy, holds it helpless, throws it ahead onto a street and hurts what’s there', () => {
    for (const what of ['machine', 'monster']) {
      const r = run(), it = what === 'machine' ? r.gun('turret', { x: 6, y: 0 }) : Object.assign(r.mon('brute', { x: 9.5, y: 0 }), { hp: 30 }), other = r.gun('turret', { x: UFO.throwM, y: 3 }); it && 'cd' in it && what === 'machine' && (it.cd = 0.1);
      r.fly('ufo'); r.go(0.4); expect(d(it.pos, r.s.vehicle.pos), what).toBeLessThan(2); expect(r.a.grab).not.toBeNull(); r.go(0.9); expect(it.pos.x, what).toBeGreaterThan(18); expect(solid(env, it.pos)).toBe(false); expect(it.hp!).toBeLessThan(30); expect(other.hp!).toBeLessThan(30); expect(r.f.hits, what).toBe(0); expect(r.a.hearts).toBe(3);
    }
  });
  it('leaves giants and outposts where they are; when the flight ends what it holds comes down on a street', () => {
    const r = run(), big = r.gun('turret', { x: 6, y: 0 }); makeGiant(big); r.gun('outpost', { x: -6, y: 0 }).site = 0; r.fly('ufo'); r.go(1); expect(r.a.grab).toBeNull();
    const g = run(); const m = g.gun('turret', { x: 24, y: 24 }); g.fly('ufo'); g.s.vehicle.pos = { ...ROOF }; g.go(0.2); expect(g.a.grab).not.toBeNull(); g.a.air.sec = 0.01; g.go(1.5); expect(g.a.grab).toBeNull(); expect(solid(env, m.pos)).toBe(false);
  });
});

describe('the flying disc', () => {
  it('is a helicopter, a jet or now and then a UFO, one at a time', () => {
    const n = { fly: 0, jet: 0, ufo: 0 }, a = newArsenal(9);
    for (let i = 0; i < 300; i++) { a.items = []; a.air.nextIn = 0; flightDisc(a, grid, O); flightDisc(a, grid, O); const got = a.items.filter(x => FLY_KINDS.includes(x.kind as FlyKind)); expect(got).toHaveLength(1); n[got[0].kind as FlyKind]++; }
    expect(n.ufo).toBeGreaterThan(25); expect(n.ufo).toBeLessThan(80); expect(n.fly).toBeGreaterThan(80); expect(n.jet).toBeGreaterThan(80);
  });
});
