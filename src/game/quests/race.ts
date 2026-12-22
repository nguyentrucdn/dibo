import { mapCache } from '../../map/mapCaches';
import type { MapData, Poi, Vec2 } from '../../map/types';
import { createRng } from '../rng';
import { STRINGS } from '../../strings';
import { classic } from './classic';
import { dist } from './common';
import { flowFieldTo, roadGraph } from './roadGraph';
import type { QuestDef, QuestState, Stop } from './types';

/** Street race: a fixed course of gates per map; race the clock (and your ghost). */
export const RACE_CAP_SEC = 300, GATE_M = 12, SAMPLE_SEC = 0.1, MAX_SAMPLES = 3000, COUNTDOWN_SEC = 3;
const GATE_MIN_M = 150, GATE_MAX_M = 300, MAX_GATES = 8, MIN_GATES = 3, COURSE_M = 2000, SPREAD_M = 40;
const PAR_SPEED = 9, GO_SEC = 1, BASE_COINS = 20, STAR_COINS = 10;
/** Added by the scene when a finish beats the saved best (the first finish counts). */
export const NEW_BEST_COINS = 15;
/** Frame times summed up land a hair short of whole steps. */
const EPS = 1e-6;

export type Course = { start: Vec2; gates: Vec2[]; lengthM: number };
const courses = mapCache<MapData, Course | null>();

/**
 * The map's course, the same every time (no randomness): start at the street corner nearest the map's middle,
 * then each gate is 150–300 m of road on, as far as possible from every earlier point, until 8 gates or 2 km.
 * Null when fewer than 3 gates fit.
 */
export function raceCourse(map: MapData): Course | null {
  if (courses.has(map)) return courses.get(map)!;
  const g = roadGraph(map);
  const mid = { x: 0, y: 0 };
  const corners = g.nodes.map((_, i) => i).filter(i => g.adj[i].length >= 2).sort((a, b) => dist(g.nodes[a], mid) - dist(g.nodes[b], mid));
  let course: Course | null = null;
  if (corners.length) {
    const pts = [corners[0]];
    let length = 0, cur = corners[0];
    while (pts.length - 1 < MAX_GATES && length < COURSE_M) {
      const road = flowFieldTo(g, [cur]);
      let best = -1, bestSpread = -1;
      road.forEach((r, i) => {
        if (r < GATE_MIN_M || r > GATE_MAX_M) return;
        const spread = Math.min(...pts.map(p => dist(g.nodes[p], g.nodes[i])));
        if (spread >= SPREAD_M && spread > bestSpread) { best = i; bestSpread = spread; }
      });
      if (best < 0) break;
      length += road[best]; pts.push(best); cur = best;
    }
    if (pts.length - 1 >= MIN_GATES) course = { start: { ...g.nodes[pts[0]] }, gates: pts.slice(1).map(i => ({ ...g.nodes[i] })), lengthM: length };
  }
  courses.set(map, course);
  return course;
}

/** Fingerprint of a course (start + gates, to the metre): a saved best only counts on the same course. */
export const courseKey = (pts: Vec2[]) => pts.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(';');
/** Par time: the course at 9 m/s, rounded up to 5 s. */
export const targetFor = (lengthM: number) => Math.ceil(lengthM / PAR_SPEED / 5) * 5;
export const fmtTime = (sec: number) => { const s = Math.floor(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const gatePoi = (p: Vec2, n: number): Poi => ({ id: `gate-${n}`, name: `Gate ${n}`, kind: 'other', pos: { ...p }, tags: {} });

export const race: QuestDef = {
  kind: 'race',
  noChaos: true,
  noTimePenalties: true,
  arriveM: GATE_M,
  start(env, seed) {
    const course = raceCourse(env.map);
    if (!course) return classic.start(env, seed);       // too small a map for a course
    const stops: Stop[] = course.gates.map((p, i) => ({
      id: `g${i + 1}`, role: 'dropoff', poi: gatePoi(p, i + 1), target: { ...p }, status: i === 0 ? 'active' : 'waiting', num: i + 1, featured: false,
    }));
    const quest: QuestState = {
      kind: 'race', stops, timeLeftSec: RACE_CAP_SEC, totalTimeSec: RACE_CAP_SEC, over: false,
      seed: Math.floor(createRng(seed)() * 2 ** 32) >>> 0, counters: {},
      race: {
        gates: course.gates.map(p => ({ ...p })), next: 0, countdown: COUNTDOWN_SEC, raceSec: 0, path: [], sampleClock: 0,
        course: courseKey([course.start, ...course.gates]), targetSec: targetFor(course.lengthM),
      },
    };
    return { quest, start: { ...course.start } };
  },
  holding(q) { return (q.race?.countdown ?? 0) > 0; },
  onArrive(q, stop) {
    const r = q.race!;
    stop.status = 'done';
    r.next += 1;
    const next = q.stops[r.next];
    if (next) next.status = 'active';
    else q.over = 'complete';
    return {};
  },
  tick(q, dt, _env, { pos }) {
    const r = q.race!;
    if (r.countdown > 0) { r.countdown = Math.max(0, r.countdown - dt); return; }
    r.raceSec += dt;
    r.sampleClock += dt;
    if (r.sampleClock >= SAMPLE_SEC - EPS) {
      r.sampleClock -= SAMPLE_SEC;
      if (r.path.length / 2 < MAX_SAMPLES) r.path.push(Math.round(pos.x * 10) / 10, Math.round(pos.y * 10) / 10);
    }
    if (r.raceSec >= RACE_CAP_SEC) q.over = 'timeout';
  },
  result(q) {
    const r = q.race!;
    if (q.over !== 'complete') return { success: false, stars: 0, coins: 0, lines: [STRINGS.raceDnf] };
    const stars = r.raceSec <= r.targetSec + EPS ? 3 : r.raceSec <= r.targetSec * 1.25 + EPS ? 2 : 1;
    return { success: true, stars, coins: BASE_COINS + STAR_COINS * stars, lines: [STRINGS.raceTime(fmtTime(r.raceSec)), STRINGS.raceTarget(fmtTime(r.targetSec))] };
  },
  hud(q) {
    const r = q.race!;
    const task = r.countdown > 0 ? String(Math.ceil(r.countdown - EPS)) : r.raceSec < GO_SEC ? STRINGS.raceGo : STRINGS.raceTask(r.next + 1, r.gates.length);
    return { task, timer: fmtTime(r.raceSec), badge: STRINGS.raceBadge(fmtTime(r.targetSec), r.bestSec === undefined ? undefined : fmtTime(r.bestSec)) };
  },
};
