import { describe, it, expect } from 'vitest';
import { BALL, SCIFI_TIERS, SURVIVAL_TIERS, craftOf, pickUp, setTier, tierDef, type TierId } from '../../src/game/arsenal';
import { MONSTERS } from '../../src/game/battle/battle';
import { addEnemy, type EnemyKind } from '../../src/game/enemies';
import { STOMP } from '../../src/game/flight';
import { createFog } from '../../src/game/fog';
import { placeFallen } from '../../src/game/quests/arsenalRun';
import { roadGraph } from '../../src/game/quests/roadGraph';
import type { MonsterKind, QuestEnv } from '../../src/game/quests/types';
import { startRun, stepRun } from '../../src/game/run';
import type { StreetMonster } from '../../src/game/streetMonsters';
import { MAX_SPEED } from '../../src/game/vehicle';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';
import { O, d, grid } from '../fixtures/street';

/** The streets of the fixture, with a lake in the block left of and above the origin (−42…−8). */
const map: MapData = { ...grid, areas: [...grid.areas, { id: 'lake', kind: 'water', ring: [{ x: -42, y: 8 }, { x: -8, y: 8 }, { x: -8, y: 42 }, { x: -42, y: 42 }] }] };
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 }, FRAME = 1 / 60, LAKE = { x: -25, y: 25 };
const run = (tier: number, scifi = true, at: Vec2 = O) => {
  const s = startRun(env, createFog(map), 4, 'survival'), q = s.quest, a = q.arsenal!, f = q.enemies!; setTier(a, tier, scifi); a.banner = null;
  s.vehicle = { pos: { ...at }, heading: 0, speed: 0, wobbleSec: 0 }; f.enemies = []; f.graceSec = 0; a.items = [];
  const step = (o: object = {}) => { q.counters.spawnIn = a.monsterIn = a.streetIn = a.skillIn = a.weaponIn = 1e9; a.giantAt = a.airshipAt = 1e9; a.tierSec = 0; a.air.nextIn = 1e9; stepRun(s, { throttle: 0, steer: 0, honk: false, ...o } as Parameters<typeof stepRun>[1], FRAME, env); };
  const go = (sec: number, o: object = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) step(o); };
  const mon = (kind: MonsterKind, pos: Vec2) => { const m: StreetMonster = { id: a.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1, awake: true, frozenSec: 0 }; a.monsters.push(m); return m; };
  const gun = (kind: EnemyKind, pos: Vec2, hp = 60, cd = 1e9) => { const x = addEnemy(f, kind, pos); x.hp = hp; x.cd = cd; return x; };
  return { s, q, a, f, step, go, mon, gun };
};
const surf = (r: ReturnType<typeof run>) => surfaceAt(env.index, r.s.vehicle.pos);

describe('sci-fi ground rides', () => {
  it('every step but the scooter offers one, with about the same hearts', () => {
    expect(Object.keys(SCIFI_TIERS).sort()).toEqual(['car', 'gunship', 'ifv', 'mbt']); for (const [k, t] of Object.entries(SCIFI_TIERS)) expect(Math.abs(t.hearts - SURVIVAL_TIERS[k as TierId].hearts)).toBeLessThanOrEqual(1);
    const r = run(0, false); r.a.items = [{ id: 900, kind: 'upgrade', pos: { x: 100, y: 0 } }]; r.step(); r.s.vehicle.pos = { ...r.a.items.find(i => i.kind === 'scifi')!.pos }; r.step(); expect(tierDef(r.a).name).toBe('Hoverbike'); expect(r.a.hearts).toBe(3);
    setTier(r.a, 2, true); r.a.hearts = 1; setTier(r.a, 1); expect(tierDef(r.a).name).toBe('Hoverbike');
  });
  it('the Hoverbike and the Hover tank cross water at full speed; the others and houses stop as ever', () => {
    const cross = (tier: number, scifi: boolean) => { const r = run(tier, scifi, { x: -4, y: 25 }); r.s.vehicle.heading = Math.PI; let wet = false, top = 0; for (let i = 0; i < 260; i++) { r.step({ throttle: 1 }); if (surf(r) === 'water') { wet = true; top = Math.max(top, r.s.vehicle.speed); } } return { wet, top, x: r.s.vehicle.pos.x }; };
    for (const tier of [1, 3]) { const c = cross(tier, true); expect(c.wet).toBe(true); expect(c.x).toBeLessThan(-42); expect(c.top).toBeGreaterThan(MAX_SPEED * 0.6); }
    for (const [tier, sf] of [[1, false], [2, true], [3, false]] as const) expect(cross(tier, sf).wet, `${tier}`).toBe(false);
    const h = run(1, true, { x: 4, y: 25 }); h.go(2, { throttle: 1 }); expect(surf(h)).not.toBe('building');
  });
  it('the Hoverbike glides over mines and webs; the Hover tank and the car don’t', () => {
    for (const [tier, sf, safe] of [[1, true, true], [3, true, false], [1, false, false]] as const) {
      const r = run(tier, sf), hearts = r.a.hearts; r.step(); r.f.mines.push({ id: 1, pos: { ...O }, armSec: 0, leftSec: 9 }); r.a.webs.push({ pos: { x: -14, y: 0 }, dir: { x: 1, y: 0 }, leftM: 30 }); r.go(0.6);
      expect(r.a.hearts === hearts, `mine ${tier}`).toBe(safe); expect(r.a.stuckSec === 0, `web ${tier}`).toBe(safe);
    }
  });
  it('out on the water you’re not safe: machines’ shots reach you and monsters fly out to you, and you can shoot back', () => {
    const r = run(3, true, LAKE); for (const x of [-60, -50, 0, 6]) r.gun('turret', { x, y: 25 }, 60, 0); r.step(); r.go(8); expect(r.f.hits).toBeGreaterThan(0);
    const w = run(3, true, LAKE); w.gun('rammer', { x: -25, y: 0 }, 60, 0); w.go(10); expect(w.f.hits).toBeGreaterThan(0);
    const m = run(3, true, LAKE), z = m.mon('slime', { x: -25, y: 0 }); m.step(); m.go(12); expect(m.a.hearts).toBeLessThan(9); expect(m.a.monsters).not.toContain(z);
    const g = run(1, true, LAKE), e = g.gun('turret', { x: 0, y: 25 }); g.go(2, { honk: true }); expect(e.hp!).toBeLessThan(60);
  });
  it('losing the ride over water, or landing there, takes you to a street, unhurt', () => {
    const r = run(1, true, LAKE); r.step(); setTier(r.a, 0); r.step(); expect(r.a.air.hop).toBe(true); expect(craftOf(r.a)).toBeNull(); const next = r.a.air.nextIn; r.go(4); expect(r.a.air.up).toBe(false); expect(r.a.air.hop).toBeUndefined(); expect(surf(r)).toBe('road'); expect(r.a.hearts).toBe(3); expect(r.a.air.nextIn).toBeGreaterThan(next - 5);
    const s = run(1, true, LAKE); s.step(); pickUp(s.a, 'swap'); s.go(4); expect(tierDef(s.a).name).toBe('Car'); expect(surf(s)).toBe('road');
  });
  it('the Mech’s dash is a jump that slams what is around it when it lands', () => {
    const slam = (scifi: boolean) => { const r = run(2, scifi), side = r.gun('turret', { x: 16, y: 2 - STOMP.r }), far = r.gun('turret', { x: 16, y: 26 }); r.step({ dash: true }); r.go(0.2); expect(side.hp).toBe(60); r.go(0.5); return [60 - side.hp!, 60 - far.hp!]; };
    expect(slam(true)).toEqual([STOMP.dmg, 0]); expect(slam(false)).toEqual([0, 0]);
  });
  it('the Hover tank’s plasma balls are slower and burst on what they hit; it flattens nothing', () => {
    const r = run(3), a = r.gun('turret', { x: 30, y: 0 }), b = r.gun('turret', { x: 30, y: 3.5 }); r.step({ honk: true }); expect(r.a.shots[0].ball).toBe(true); const x = r.a.shots[0].pos.x; r.go(0.5); expect(r.a.shots[0].pos.x - x).toBeCloseTo(BALL.speed / 2, 0);
    r.go(1); expect(r.a.shots).toHaveLength(0); expect(60 - a.hp!).toBeCloseTo(3 * BALL.power); expect(b.hp).toBe(a.hp);
    const c = run(3), t = c.gun('turret', { x: 14, y: 0 }, 5); c.go(2, { throttle: 1 }); expect(c.f.enemies).toContain(t);
    const f = run(3); pickUp(f.a, 'fly'); f.step(); f.step({ honk: true }); expect(f.a.shots[0].ball).toBeUndefined();
  });
  it('in a raid the swap disc lies apart from the rewards, and each player can use it once', () => {
    const r = run(1, false), g = roadGraph(map), b = run(2, false); r.a.fallen.push({ pos: { ...O }, items: 2, boss: false, arms: 2, swaps: 2 }); placeFallen(r.a, g, 1);
    const swap = r.a.items.filter(i => i.kind === 'swap'); expect(swap).toHaveLength(1); for (const i of r.a.items) if (i.kind !== 'swap') expect(d(i.pos, swap[0].pos)).toBeGreaterThan(14);
    r.a.items = b.a.items = swap; r.s.vehicle.pos = { ...swap[0].pos }; r.go(0.5); expect(tierDef(r.a).name).toBe('Hoverbike'); expect(r.a.items).toHaveLength(1); b.s.vehicle.pos = { ...swap[0].pos }; b.go(0.5); expect(tierDef(b.a).name).toBe('Mech'); expect(b.a.items).toHaveLength(0);
  });
});
