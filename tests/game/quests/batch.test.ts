import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { batchTimeFor, pickupTimeFor } from '../../../src/game/orders';
import { nnTourLength } from '../../../src/game/quests/batch';
import { scoreRun } from '../../../src/game/score';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { MapData } from '../../../src/map/types';
import type { QuestEnv, QuestState, Stop } from '../../../src/game/quests/types';
import { STRINGS } from '../../../src/strings';
import { loadFixtureMap } from '../../fixtures';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const env: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const B = QUESTS.batch;
const drops = (q: QuestState) => q.stops.filter(s => s.role === 'dropoff');
const pickup = (q: QuestState) => q.stops.find(s => s.role === 'pickup')!;
const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const arrive = (q: QuestState, s: Stop, e = env) => B.onArrive(q, s, e, { pos: s.target, packageMood: 100 });

describe('batch run', () => {
  it('3 drops at level 1, 4 from level 4', () => {
    expect(drops(B.start(env, 1).quest)).toHaveLength(3);
    expect(drops(B.start({ ...env, level: 4 }, 1).quest)).toHaveLength(4);
  });
  it('drops are ≥ 200 m from the pickup and ≥ 100 m apart when the map allows', () => {
    for (let seed = 0; seed < 20; seed++) {
      const q = B.start(env, seed).quest, p = pickup(q).poi.pos, ds = drops(q).map(s => s.poi.pos);
      for (const x of ds) expect(d(x, p)).toBeGreaterThanOrEqual(200);
      for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) expect(d(ds[i], ds[j])).toBeGreaterThanOrEqual(100);
      expect(new Set(q.stops.map(s => s.poi.id)).size).toBe(q.stops.length);
    }
  });
  it('drops wait until the pickup is reached, then all become active', () => {
    const q = B.start(env, 2).quest;
    expect(pickup(q).status).toBe('active');
    expect(drops(q).every(s => s.status === 'waiting')).toBe(true);
    arrive(q, pickup(q));
    expect(drops(q).every(s => s.status === 'active')).toBe(true);
    expect(drops(q).map(s => s.num)).toEqual([1, 2, 3]);
  });
  it('drops can be delivered in any order; 10 coins each as delivered', () => {
    const q = B.start(env, 3).quest;
    arrive(q, pickup(q));
    arrive(q, drops(q)[2]);
    expect(q.counters.coins).toBe(10);
    arrive(q, drops(q)[0]);
    expect(q.counters.coins).toBe(20);
    expect(q.over).toBe(false);
    arrive(q, drops(q)[1]);
    expect(q.over).toBe('complete');
  });
  it('clock = pickupTimeFor(start→pickup) + batchTimeFor(nearest-neighbour route)', () => {
    const { quest: q, start } = B.start(env, 4);
    const route = nnTourLength(pickup(q).target, drops(q).map(s => s.target));
    expect(q.totalTimeSec).toBe(pickupTimeFor(d(start, pickup(q).target)) + batchTimeFor(route));
    expect(q.timeLeftSec).toBe(q.totalTimeSec);
  });
  it('nnTourLength always walks to the nearest unvisited point', () => {
    expect(nnTourLength({ x: 0, y: 0 }, [{ x: 10, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 0 }])).toBe(10);
  });
  it('batchTimeFor clamps to 90..480', () => {
    expect(batchTimeFor(0)).toBe(90); expect(batchTimeFor(1800)).toBe(480); expect(batchTimeFor(800)).toBe(240);
  });
  it('all delivered: stars and bonus from scoreRun, coins = 10×N + scoreRun coins', () => {
    const q = B.start(env, 5).quest;
    arrive(q, pickup(q)); drops(q).forEach(s => arrive(q, s));
    q.timeLeftSec = q.totalTimeSec * 0.6;
    const res = B.result(q, 90);
    const sc = scoreRun({ delivered: true, timeLeftSec: q.timeLeftSec, timeLimitSec: q.totalTimeSec, packageMood: 90 });
    expect(res).toMatchObject({ success: true, stars: sc.stars, coins: 30 + sc.coins });
    expect(res.lines).toContain(STRINGS.batchDelivered(3, 3));
  });
  it('timeout after 2 of 3: success false, 0 stars, coins 20, line "2/3 delivered"', () => {
    const q = B.start(env, 6).quest;
    arrive(q, pickup(q)); arrive(q, drops(q)[0]); arrive(q, drops(q)[1]);
    q.over = 'timeout'; q.timeLeftSec = 0;
    expect(B.result(q, 100)).toMatchObject({ success: false, stars: 0, coins: 20, lines: [STRINGS.batchDelivered(2, 3)] });
  });
  it('fact card = first delivered featured drop', () => {
    const featured = new Set(hanoi.pois.map(p => p.id));
    const e = { ...env, featured };
    const q = B.start(e, 7).quest;
    arrive(q, pickup(q), e); arrive(q, drops(q)[1], e);
    q.over = 'timeout';
    expect(B.result(q, 100).factPoiId).toBe(drops(q)[1].poi.id);
  });
  it('hud: "Pick up 3 orders at X", then a ✓/◻ checklist of drop names', () => {
    const q = B.start(env, 8).quest;
    expect(B.hud(q).task).toBe(STRINGS.batchPickup(pickup(q).poi.name, 3));
    arrive(q, pickup(q)); arrive(q, drops(q)[1]);
    const [a, b, c] = drops(q).map(s => s.poi.name);
    expect(B.hud(q).task).toBe(`◻ ${a} · ✓ ${b} · ◻ ${c}`);
  });
});

describe('batch on sparse maps (never throws)', () => {
  const fx = loadFixtureMap();
  const shop = fx.pois.find(p => p.id === 'n60')!;
  const near = (id: string, dx: number) => ({ ...shop, id, name: id, pos: { x: shop.pos.x + dx, y: shop.pos.y } });
  it('three shops 20 m apart: spacing relaxes and the batch has 2 drops', () => {
    const m: MapData = { ...fx, pois: [shop, near('s2', 20), near('s3', -20)] };
    const e = { map: m, index: createSpatialIndex(m), featured: new Set<string>(), level: 1 };
    const q = B.start(e, 1).quest;
    expect(q.kind).toBe('batch');
    expect(drops(q)).toHaveLength(2);
  });
  it('only two places: plays Classic with a note', () => {
    const m: MapData = { ...fx, pois: fx.pois.filter(p => p.id === 'n60' || p.id === 'n62') };
    const e = { map: m, index: createSpatialIndex(m), featured: new Set<string>(), level: 1 };
    const q = B.start(e, 1).quest;
    expect(q.kind).toBe('classic');
    expect(q.note).toBe(STRINGS.batchFallback);
    expect(QUESTS.classic.result(q, 100).lines).toContain(STRINGS.batchFallback);
  });
});
