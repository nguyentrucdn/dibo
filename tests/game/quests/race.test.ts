import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { raceCourse, courseKey, targetFor, fmtTime, RACE_CAP_SEC, GATE_M, SAMPLE_SEC, MAX_SAMPLES, COUNTDOWN_SEC } from '../../../src/game/quests/race';
import { roadGraph, nearestNode, flowFieldTo } from '../../../src/game/quests/roadGraph';
import { createSpatialIndex, surfaceAt } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { QuestEnv, QuestState } from '../../../src/game/quests/types';
import { STRINGS } from '../../../src/strings';

const load = (id: string): MapData => JSON.parse(readFileSync(`public/cities/${id}.json`, 'utf8'));
const hanoi = load('hanoi-old-quarter');
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: -200, y: 0 }, { x: 400, y: 0 }] }],
  areas: [], pois: [{ id: 'a', name: 'A', kind: 'food', pos: { x: -150, y: 5 }, tags: {} }, { id: 'b', name: 'B', kind: 'shop', pos: { x: 350, y: 5 }, tags: {} }],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };
const R = QUESTS.race;
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const tick = (q: QuestState, secs: number, pos: Vec2 = { x: 0, y: 0 }, crashed = false) => {
  for (let t = 0; t < secs - 1e-9; t += 1 / 60) R.tick!(q, 1 / 60, henv, { pos, heading: 0, fire: false, speed: 10, crashed });
};
const go = (q: QuestState) => tick(q, COUNTDOWN_SEC + 1 / 60);

describe('Street race quest', () => {
  it('constants', () => {
    expect([RACE_CAP_SEC, GATE_M, SAMPLE_SEC, MAX_SAMPLES, COUNTDOWN_SEC]).toEqual([300, 12, 0.1, 3000, 3]);
    expect(targetFor(1234)).toBe(140);              // 1234 / 9 = 137.1 → up to the next 5 s
    expect(fmtTime(75.4)).toBe('1:15'); expect(fmtTime(9)).toBe('0:09');
  });
  it('the course is the same every time for the same map, whatever the seed', () => {
    expect(raceCourse(hanoi)).toEqual(raceCourse(load('hanoi-old-quarter')));
    const a = R.start(henv, 1).quest, b = R.start(henv, 99).quest;
    expect(a.race!.gates).toEqual(b.race!.gates);
    expect(a.race!.course).toBe(courseKey([R.start(henv, 1).start, ...a.race!.gates]));
  });
  it('6–8 gates, each 150–300 m of road from the last, 1.2–2.3 km in all, spread out, starting near the middle', () => {
    for (const id of ['hanoi-old-quarter', 'amsterdam-canal-ring', 'lisbon-baixa-alfama']) {
      const map = load(id), g = roadGraph(map), c = raceCourse(map)!;
      expect(c.gates.length, id).toBeGreaterThanOrEqual(6); expect(c.gates.length, id).toBeLessThanOrEqual(8);
      expect(c.lengthM, id).toBeGreaterThanOrEqual(1200); expect(c.lengthM, id).toBeLessThanOrEqual(2300);
      const pts = [c.start, ...c.gates];
      for (let i = 1; i < pts.length; i++) {
        const road = flowFieldTo(g, [nearestNode(g, pts[i - 1])])[nearestNode(g, pts[i])];
        expect(road, `${id} gate ${i}`).toBeGreaterThanOrEqual(150); expect(road, `${id} gate ${i}`).toBeLessThanOrEqual(300);
        for (let j = 0; j < i; j++) expect(d(pts[i], pts[j]), `${id} ${i}/${j}`).toBeGreaterThanOrEqual(40);
      }
      expect(d(c.start, { x: 0, y: 0 }), id).toBeLessThan(200);
    }
  });
  it('gates are stops in order: only the next one is active, each labelled with its number', () => {
    const { quest: q, start } = R.start(henv, 1);
    expect(q.stops.map(s => s.num)).toEqual(q.race!.gates.map((_, i) => i + 1));
    expect(q.stops.map(s => s.status)).toEqual(q.stops.map((_, i) => (i === 0 ? 'active' : 'waiting')));
    expect(q.stops.map(s => s.target)).toEqual(q.race!.gates);
    expect(surfaceAt(henv.index, start)).toBe('road');
    expect(R.arriveM).toBe(GATE_M);
    expect(R.noChaos).toBe(true); expect(R.noTimePenalties).toBe(true);
  });
  it('the countdown holds you for 3 s, then race time counts real time from "Go!"', () => {
    const q = R.start(henv, 1).quest;
    expect(R.holding!(q)).toBe(true);
    tick(q, 2.9); expect(R.holding!(q)).toBe(true); expect(q.race!.raceSec).toBe(0);
    tick(q, 0.2); expect(R.holding!(q)).toBe(false);
    tick(q, 10); expect(q.race!.raceSec).toBeCloseTo(10.1, 1);
  });
  it('crashes add no seconds', () => {
    const q = R.start(henv, 1).quest; go(q);
    tick(q, 5, { x: 0, y: 0 }, true);
    expect(q.race!.raceSec).toBeCloseTo(5, 1);
  });
  it('passing a gate activates the next; the last one finishes the race', () => {
    const q = R.start(henv, 1).quest; go(q);
    const n = q.stops.length;
    for (let i = 0; i < n; i++) {
      const s = q.stops[i];
      expect(s.status).toBe('active');
      R.onArrive(q, s, henv, { pos: s.target, packageMood: 100 });
      expect(s.status).toBe('done');
      if (i < n - 1) expect(q.stops[i + 1].status).toBe('active');
    }
    expect(q.over).toBe('complete');
    expect(q.race!.next).toBe(n);
  });
  it('the path samples your position every 0.1 s (rounded to 0.1 m), at most 3000 samples', () => {
    const q = R.start(henv, 1).quest; go(q);
    tick(q, 1, { x: 1.234, y: -5.678 });
    expect(q.race!.path.length / 2).toBeGreaterThanOrEqual(9); expect(q.race!.path.length / 2).toBeLessThanOrEqual(11);
    expect(q.race!.path.slice(0, 2)).toEqual([1.2, -5.7]);
    tick(q, 330);
    expect(q.race!.path.length / 2).toBeLessThanOrEqual(MAX_SAMPLES);
  });
  it('5 minutes without finishing ends the race: no stars, no coins', () => {
    const q = R.start(henv, 1).quest; go(q);
    tick(q, 300.1);
    expect(q.over).toBe('timeout');
    expect(R.result(q, 100)).toEqual({ success: false, stars: 0, coins: 0, lines: [STRINGS.raceDnf] });
  });
  it('stars against the target time; coins 20 + 10 per star', () => {
    const q = R.start(henv, 1).quest; q.over = 'complete';
    const target = q.race!.targetSec;
    expect(target).toBe(targetFor(raceCourse(hanoi)!.lengthM));
    q.race!.raceSec = target;
    expect(R.result(q, 100)).toEqual({ success: true, stars: 3, coins: 50, lines: [STRINGS.raceTime(fmtTime(target)), STRINGS.raceTarget(fmtTime(target))] });
    q.race!.raceSec = target * 1.25; expect(R.result(q, 100)).toMatchObject({ stars: 2, coins: 40 });
    q.race!.raceSec = target * 1.3; expect(R.result(q, 100)).toMatchObject({ stars: 1, coins: 30 });
  });
  it('hud: 3, 2, 1, Go! then Gate n/N; the main timer counts UP; the badge shows Best (or the target before you have one)', () => {
    const q = R.start(henv, 1).quest, n = q.stops.length;
    expect(R.hud(q).task).toBe('3');
    expect(R.hud(q).timer).toBe('0:00');
    tick(q, 1.05); expect(R.hud(q).task).toBe('2');
    tick(q, 1); expect(R.hud(q).task).toBe('1');
    tick(q, 1); expect(R.hud(q).task).toBe(STRINGS.raceGo);
    tick(q, 1); expect(R.hud(q).task).toBe(STRINGS.raceTask(1, n));
    tick(q, 11); expect(R.hud(q).timer).toBe('0:12');
    expect(R.hud(q).badge).toBe(STRINGS.raceBadge(fmtTime(q.race!.targetSec)));
    q.race!.bestSec = 95; expect(R.hud(q).badge).toBe(STRINGS.raceBadge(fmtTime(q.race!.targetSec), '1:35'));
  });
  it('a map too small for 3 gates falls back to Classic', () => {
    expect(raceCourse(yard)).toBeNull();
    expect(R.start(yenv, 1).quest.kind).toBe('classic');
  });
  it('building a course takes under 50 ms (best of 3, so a busy test machine does not flake)', () => {
    const times = [0, 1, 2].map(() => {
      const lis = load('lisbon-baixa-alfama'); roadGraph(lis);
      const t0 = performance.now(); raceCourse(lis);
      return performance.now() - t0;
    });
    expect(Math.min(...times)).toBeLessThan(50);
  });
});
