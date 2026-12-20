import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { TAXI_TIME_SEC, RIDERS, fareFor, taxiStars } from '../../../src/game/quests/taxi';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { QuestEnv, QuestState, RiderKind, Stop } from '../../../src/game/quests/types';
import { STRINGS } from '../../../src/strings';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: -200, y: 0 }, { x: 400, y: 0 }] }],
  areas: [], pois: [],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };
const T = QUESTS.taxi;
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const active = (q: QuestState) => q.stops.filter(s => s.status === 'active');
const ctx = (over: Partial<{ pos: Vec2; heading: number; speed: number; crashed: boolean }> = {}) =>
  ({ pos: { x: 0, y: 0 }, heading: 0, fire: false, speed: 5, crashed: false, ...over });
const tick = (q: QuestState, secs: number, over: Parameters<typeof ctx>[0] = {}) => {
  for (let t = 0; t < secs - 1e-9; t += 1 / 60) T.tick!(q, 1 / 60, henv, ctx(over));
};
/** Pick the passenger up (and give them a chosen mood). */
const board = (q: QuestState, rider?: RiderKind) => {
  const p = active(q)[0];
  T.onArrive(q, p, henv, { pos: p.target, packageMood: 100 });
  if (rider) { q.taxi!.rider = rider; q.taxi!.tip = RIDERS[rider].startTip; }
  return q.stops.find(s => s.role === 'dropoff' && s.status === 'active')!;
};

describe('Taxi! quest', () => {
  it('starts a 4-minute shift with one active pickup 80–400 m away and its drop 300–900 m on', () => {
    for (const seed of [1, 2, 3]) {
      const { quest: q, start } = T.start(henv, seed);
      expect(q.totalTimeSec).toBe(TAXI_TIME_SEC); expect(TAXI_TIME_SEC).toBe(240);
      const [p] = active(q);
      expect(active(q)).toHaveLength(1);
      expect(p.role).toBe('pickup');
      expect(d(start, p.target)).toBeGreaterThanOrEqual(80); expect(d(start, p.target)).toBeLessThanOrEqual(400);
      const drop = q.stops.find(s => s.role === 'dropoff')!;
      expect(drop.status).toBe('waiting');
      expect(d(p.target, drop.target)).toBeGreaterThanOrEqual(300); expect(d(p.target, drop.target)).toBeLessThanOrEqual(900);
    }
  });
  it('rider types start with their tip', () => {
    expect(Object.fromEntries(Object.entries(RIDERS).map(([k, v]) => [k, v.startTip]))).toEqual({ hurry: 10, carsick: 10, party: 2 });
  });
  it('fare = 5 + 1 per 100 m (rounded) + tip', () => {
    expect(fareFor(640, 7)).toBe(5 + 6 + 7);
    expect(fareFor(0, 0)).toBe(5);
  });
  it('in a hurry: the tip drops 1 every 4 s riding, never below 0', () => {
    const q = T.start(henv, 1).quest; board(q, 'hurry');
    tick(q, 8); expect(q.taxi!.tip).toBe(8);
    tick(q, 60); expect(q.taxi!.tip).toBe(0);
  });
  it('waiting passengers do not change their tip', () => {
    const q = T.start(henv, 1).quest; q.taxi!.rider = 'hurry'; q.taxi!.tip = 10;
    tick(q, 20); expect(q.taxi!.tip).toBe(10);
  });
  it('carsick: a crash costs 2; a sharp turn at speed costs 1, at most once a second', () => {
    const q = T.start(henv, 1).quest; board(q, 'carsick');
    T.tick!(q, 1 / 60, henv, ctx({ crashed: true })); expect(q.taxi!.tip).toBe(8);
    let h = 0;
    for (let i = 0; i < 180; i++) { h += (Math.PI / 2) / 60; T.tick!(q, 1 / 60, henv, ctx({ heading: h, speed: 10 })); }
    expect(q.taxi!.tip).toBe(5);
    const q2 = T.start(henv, 1).quest; board(q2, 'carsick'); h = 0;
    for (let i = 0; i < 180; i++) { h += (Math.PI / 2) / 60; T.tick!(q2, 1 / 60, henv, ctx({ heading: h, speed: 6 })); }
    expect(q2.taxi!.tip).toBe(10);
  });
  it('party fan: +1 every 2 s above 75% of top speed, up to 15', () => {
    const q = T.start(henv, 1).quest; board(q, 'party');
    tick(q, 4, { speed: 16 }); expect(q.taxi!.tip).toBe(4);
    tick(q, 4, { speed: 13 }); expect(q.taxi!.tip).toBe(4);
    tick(q, 60, { speed: 19 }); expect(q.taxi!.tip).toBe(15);
  });
  it('delivering pays the fare, counts the passenger, and brings the next pickup near you', () => {
    const q = T.start(henv, 1).quest;
    const pickup = active(q)[0];
    const drop = board(q, 'carsick');
    q.taxi!.tip = 7;
    T.onArrive(q, drop, henv, { pos: drop.target, packageMood: 100 });
    expect(q.taxi!.fares).toBe(fareFor(d(pickup.target, drop.target), 7));
    expect(q.taxi!.served).toBe(1);
    expect(q.taxi!.bestTip).toBe(7);
    const [next] = active(q);
    expect(next.role).toBe('pickup');
    expect(d(next.target, drop.target)).toBeGreaterThanOrEqual(80); expect(d(next.target, drop.target)).toBeLessThanOrEqual(400);
    expect(q.over).toBe(false);
  });
  it('a bubble shows the rider\'s line when the tip changes, at most every 3 s', () => {
    const q = T.start(henv, 1).quest; board(q, 'hurry');
    expect(q.taxi!.bubble).toBeNull();
    tick(q, 4.1);
    expect(STRINGS.riderLines.hurry).toContain(q.taxi!.bubble!.text);
    const first = q.taxi!.bubble;
    tick(q, 2.5); expect(q.taxi!.bubble).toBeNull();     // 2 s bubble gone; next change at 8 s is within 3 s of the first? no: 4.1 + 3 = 7.1
    tick(q, 1.5); expect(q.taxi!.bubble).not.toBeNull();
    expect(first).not.toBe(q.taxi!.bubble);
  });
  it('the shift ends at time-out; stars by fares 60 / 35 / 15', () => {
    expect([taxiStars(60), taxiStars(35), taxiStars(15), taxiStars(14)]).toEqual([3, 2, 1, 0]);
    const q = T.start(henv, 1).quest; q.taxi!.fares = 40; q.taxi!.served = 3; q.taxi!.bestTip = 9; q.over = 'timeout';
    expect(T.result(q, 100)).toMatchObject({ success: true, stars: 2, coins: 40, lines: [STRINGS.taxiLine(3, 40), STRINGS.taxiBestTip(9)] });
    const q0 = T.start(henv, 1).quest; q0.over = 'timeout';
    expect(T.result(q0, 100)).toMatchObject({ success: false, stars: 0, coins: 0 });
  });
  it('hud: pickup task, then the drop-off place; the badge shows fares (and the tip while riding)', () => {
    const q = T.start(henv, 1).quest;
    expect(T.hud(q)).toEqual({ task: STRINGS.taxiPickup, badge: STRINGS.taxiBadge(0) });
    const drop = board(q, 'hurry');
    expect(T.hud(q)).toEqual({ task: STRINGS.taxiDropoff(drop.poi.name), badge: STRINGS.taxiBadge(0, 10) });
  });
  it('no usable pickups (tiny map): the shift ends at once with 0 stars', () => {
    const { quest: q } = T.start(yenv, 1);
    T.tick!(q, 1 / 60, yenv, ctx());
    expect(q.over).toBe('exhausted');
    expect(T.result(q, 100)).toMatchObject({ success: false, stars: 0, coins: 0 });
  });
  it('the next passenger may be any kind, chosen from the quest seed', () => {
    const kinds = new Set<string>();
    for (let s = 0; s < 30; s++) kinds.add(T.start(henv, s).quest.taxi!.rider);
    expect(kinds).toEqual(new Set(['hurry', 'carsick', 'party']));
  });
});
export type { Stop };
