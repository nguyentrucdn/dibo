import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { comboTimeFor } from '../../../src/game/orders';
import { comboCoins, comboStars } from '../../../src/game/quests/combo';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { MapData } from '../../../src/map/types';
import type { QuestEnv, QuestState } from '../../../src/game/quests/types';
import { STRINGS } from '../../../src/strings';
import { loadFixtureMap } from '../../fixtures';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const env: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const C = QUESTS.combo;
const active = (q: QuestState) => q.stops.find(s => s.status === 'active')!;
const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Reach the active pickup, then its dropoff. Returns the dropoff's effect. */
const deliverOne = (q: QuestState, mood = 100, e = env) => {
  const p = active(q); C.onArrive(q, p, e, { pos: p.target, packageMood: mood });
  const dr = active(q); return { drop: dr, fx: C.onArrive(q, dr, e, { pos: dr.target, packageMood: mood }) };
};

describe('combo chain', () => {
  it('comboTimeFor clamps 40..240', () => {
    expect(comboTimeFor(0)).toBe(40); expect(comboTimeFor(400)).toBe(120); expect(comboTimeFor(5000)).toBe(240);
  });
  it('starts with one order: pickup active, dropoff waiting, timer for that order', () => {
    const { quest: q, start } = C.start(env, 1);
    expect(q.stops.map(s => [s.id, s.status])).toEqual([['p1', 'active'], ['d1', 'waiting']]);
    const [p, dr] = q.stops;
    expect(q.totalTimeSec).toBe(comboTimeFor(d(start, p.target) + d(p.poi.pos, dr.poi.pos)));
  });
  it('delivering spawns the next order with a fresh timer; next pickup 150–400 m away when possible', () => {
    for (let seed = 0; seed < 10; seed++) {
      const q = C.start(env, seed).quest;
      q.timeLeftSec = 5;
      const { drop, fx } = deliverOne(q);
      const next = active(q);
      expect(next.id).toBe('p2');
      const nd = d(next.poi.pos, drop.target);
      expect(nd).toBeGreaterThanOrEqual(150); expect(nd).toBeLessThanOrEqual(400);
      const nextDrop = q.stops.find(s => s.id === 'd2')!;
      expect(d(nextDrop.poi.pos, next.poi.pos)).toBeGreaterThanOrEqual(300);
      expect(q.timeLeftSec).toBe(q.totalTimeSec);
      expect(fx).toEqual({ resetMood: true, newChaosWindowSec: q.totalTimeSec });
    }
  });
  it('multiplier = order number, capped at ×10', () => {
    const q = C.start(env, 2).quest;
    expect(C.hud(q).badge).toBe(STRINGS.comboBadge(1, 0));
    deliverOne(q);
    expect(C.hud(q).badge).toBe(STRINGS.comboBadge(2, 1));
    for (let i = 0; i < 11; i++) deliverOne(q);
    expect(C.hud(q).badge).toBe(STRINGS.comboBadge(10, 12));
  });
  it('coins per delivery = 10×mult + ceil(left), ×1.5 rounded when mood ≥ 70', () => {
    expect(comboCoins(3, 12.2, 50)).toBe(43); expect(comboCoins(3, 12.2, 80)).toBe(65);
    const q = C.start(env, 3).quest;
    q.timeLeftSec = 12.2; deliverOne(q, 50);
    expect(q.counters.coins).toBe(comboCoins(1, 12.2, 50));
  });
  it('stars by chain: 0→0, 1→1, 4→2, 8→3', () => {
    expect([0, 1, 3, 4, 7, 8].map(comboStars)).toEqual([0, 1, 1, 2, 2, 3]);
  });
  it('timeout ends the chain: success iff ≥ 1 delivered; result.chain = deliveries', () => {
    const q = C.start(env, 4).quest;
    q.over = 'timeout';
    expect(C.result(q, 100)).toMatchObject({ success: false, stars: 0, chain: 0 });
    const q2 = C.start(env, 4).quest;
    deliverOne(q2); deliverOne(q2); q2.over = 'timeout';
    const r = C.result(q2, 100);
    expect(r).toMatchObject({ success: true, stars: 1, chain: 2, coins: q2.counters.coins });
    expect(r.lines).toContain(STRINGS.comboLine(2, 2));
  });
  it('the hud task follows the active stop', () => {
    const q = C.start(env, 5).quest;
    expect(C.hud(q).task).toBe(STRINGS.pickupAt(active(q).poi.name));
    const p = active(q); C.onArrive(q, p, env, { pos: p.target, packageMood: 100 });
    expect(C.hud(q).task).toBe(STRINGS.deliverTo(active(q).poi.name));
  });
});

describe('combo on sparse maps (never throws)', () => {
  const fx = loadFixtureMap();
  it('if nothing lies 150–400 m away, the next pickup comes from anywhere on the map', () => {
    // Two clusters of shops 560 m apart (each place doubled): no pickup is ever 150–400 m away, yet the chain continues.
    const a = fx.pois.find(p => p.id === 'n60')!, b = fx.pois.find(p => p.id === 'n62')!;
    const m: MapData = { ...fx, pois: [a, { ...a, id: 'a2' }, b, { ...b, id: 'b2' }] };
    const e = { map: m, index: createSpatialIndex(m), featured: new Set<string>(), level: 1 };
    const q = C.start(e, 1).quest;
    deliverOne(q, 100, e);
    expect(q.over).toBe(false);
    expect(active(q).id).toBe('p2');
  });
  it('no reachable next order: over = "exhausted", result line says so', () => {
    const shop = fx.pois.find(p => p.id === 'n60')!, market = fx.pois.find(p => p.id === 'n62')!;
    const m: MapData = { ...fx, pois: [shop, market] };
    const e = { map: m, index: createSpatialIndex(m), featured: new Set<string>(), level: 1 };
    const q = C.start(e, 1).quest;
    deliverOne(q, 100, e);           // the only two places were just used: no next order can be made
    expect(q.over).toBe('exhausted');
    expect(C.result(q, 100).lines).toContain(STRINGS.noMoreOrders);
    expect(C.result(q, 100).success).toBe(true);
  });
});
