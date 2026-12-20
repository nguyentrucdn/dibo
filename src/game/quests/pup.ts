import type { Vec2 } from '../../map/types';
import { createRng, type Rng } from '../rng';
import { STRINGS } from '../../strings';
import { dist, takeRng } from './common';
import { flowFieldTo, nearestNode, roadGraph, type RoadGraph } from './roadGraph';
import type { PupState, QuestDef, QuestState } from './types';

/** Runaway pup: three pups got loose; find each with woofs and warmer/colder hints, and catch it. */
export const PUP_TIME_SEC = 240, PUPS = 3;
export const WANDER_SPEED = 4, FLEE_SPEED = 9, TIRED_SPEED = 5;
export const FLEE_M = 35, CATCH_M = 4, SEE_M = 60;
export const WOOF_EVERY_SEC = 5, WOOF_JITTER_M = 25;
/** A new pup woofs almost at once, so there's always somewhere to head for. */
const FIRST_WOOF_SEC = 0.5;
export const FLEE_MAX_SEC = 6, TIRED_SEC = 3;
const SPAWN_MIN_M = 150, SPAWN_MAX_M = 300, GOAL_MIN_M = 60, GOAL_MAX_M = 200;
const SNIFF_MIN_SEC = 1, SNIFF_MAX_SEC = 2, REST_SEC = 1.5, WOOF_TTL_SEC = 2.5;
const POOF_SEC = 0.8, HINT_EVERY_SEC = 2, HINT_DEADBAND_M = 3, PUP_COINS = 15, TIME_COINS = 2;
/** Frame times summed up land a hair short of whole seconds. */
const EPS = 1e-6;

/** A road node `min`–`max` m from `from`; else the node farthest from it (tiny maps). */
function nodeAround(g: RoadGraph, rng: Rng, from: Vec2, min: number, max: number): number {
  const ok: number[] = [];
  g.nodes.forEach((n, i) => { const d = dist(n, from); if (d >= min && d <= max) ok.push(i); });
  if (ok.length) return ok[Math.floor(rng() * ok.length)];
  let best = 0;
  g.nodes.forEach((n, i) => { if (dist(n, from) > dist(g.nodes[best], from)) best = i; });
  return best;
}

/**
 * A road node 150–300 m from the player *by road* (straight-line distance would put pups across a lake);
 * else the farthest reachable one (tiny maps).
 */
function spawnNode(g: RoadGraph, rng: Rng, player: Vec2): number {
  const road = flowFieldTo(g, [nearestNode(g, player)]);
  const ok: number[] = [];
  let far = nearestNode(g, player);
  road.forEach((r, i) => {
    if (r >= SPAWN_MIN_M && r <= SPAWN_MAX_M) ok.push(i);
    if (Number.isFinite(r) && r > road[far]) far = i;
  });
  return ok.length ? ok[Math.floor(rng() * ok.length)] : far;
}

function freshPup(g: RoadGraph, rng: Rng, player: Vec2, caught: number): PupState {
  const at = spawnNode(g, rng, player);
  return {
    pos: { ...g.nodes[at] }, from: at, to: at, goal: at, mode: 'sniff', modeSec: SNIFF_MIN_SEC, fleeSec: 0, caught,
    woof: null, woofInSec: FIRST_WOOF_SEC, heard: null, poof: null, hint: 'same', hintClock: 0, lastDist: dist(player, g.nodes[at]),
  };
}

/** Next node while running from the player: the neighbour farthest from them, never straight back unless it's a dead end. */
function fleeNext(g: RoadGraph, p: PupState, player: Vec2): number {
  const opts = g.adj[p.to].map(e => e.to);
  if (!opts.length) return p.to;
  const ahead = opts.length > 1 ? opts.filter(n => n !== p.from) : opts;
  return ahead.reduce((a, b) => (dist(g.nodes[b], player) > dist(g.nodes[a], player) ? b : a));
}

/** Next node while wandering: one step closer (by road) to the goal; at the goal, stop. */
function wanderNext(g: RoadGraph, p: PupState, rng: Rng): number {
  if (p.to === p.goal) return p.to;
  const field = flowFieldTo(g, [p.goal]), opts = g.adj[p.to].map(e => e.to);
  if (!opts.length) return p.to;
  const best = opts.reduce((a, b) => (field[b] < field[a] ? b : a));
  return Number.isFinite(field[best]) ? best : opts[Math.floor(rng() * opts.length)];
}

/** Trot along the streets at `speed`; at each node, `next` picks where to go (returning the same node = stop). */
function walk(g: RoadGraph, p: PupState, speed: number, dt: number, next: () => number) {
  let budget = speed * dt;
  for (let guard = 0; budget > 1e-9 && guard < 20; guard++) {
    const goal = g.nodes[p.to], d = dist(p.pos, goal);
    if (d > budget) { p.pos = { x: p.pos.x + ((goal.x - p.pos.x) / d) * budget, y: p.pos.y + ((goal.y - p.pos.y) / d) * budget }; return; }
    p.pos = { ...goal }; budget -= d;
    const n = next();
    if (n === p.to) return;
    p.from = p.to; p.to = n;
  }
}

const startSniff = (p: PupState, sec: number) => { p.mode = 'sniff'; p.modeSec = sec; };

export const pup: QuestDef = {
  kind: 'pup',
  start(env, seed) {
    const rng = createRng(seed), g = roadGraph(env.map);
    // Start at a street corner if there is one, so there's somewhere to go.
    const corners = g.nodes.map((_, i) => i).filter(i => g.adj[i].length >= 3);
    const pool = corners.length ? corners : g.nodes.map((_, i) => i);
    const start = { ...g.nodes[pool[Math.floor(rng() * pool.length)]] };
    const quest: QuestState = {
      kind: 'pup', stops: [], timeLeftSec: PUP_TIME_SEC, totalTimeSec: PUP_TIME_SEC, over: false,
      seed: Math.floor(rng() * 2 ** 32) >>> 0, counters: {}, pup: freshPup(g, rng, start, 0),
    };
    return { quest, start };
  },
  onArrive() { return {}; },
  tick(q, dt, env, { pos }) {
    const g = roadGraph(env.map), p = q.pup!;
    if (p.poof) { p.poof.ttl -= dt; if (p.poof.ttl <= EPS) p.poof = null; }
    const near = dist(pos, p.pos);
    if (near <= CATCH_M) {
      const poof = { pos: { ...p.pos }, ttl: POOF_SEC };
      p.caught += 1;
      if (p.caught < PUPS) Object.assign(p, freshPup(g, takeRng(q), pos, p.caught));
      else q.over = 'complete';
      p.poof = poof;
      return;
    }

    // Moods: wander ⇄ sniff; you get close → flee; a long chase → tired → a short rest (no bolting) → wander.
    if ((p.mode === 'wander' || (p.mode === 'sniff' && p.fleeSec === 0)) && near <= FLEE_M) { p.mode = 'flee'; p.fleeSec = 0; }
    if (p.mode === 'sniff') {
      p.modeSec -= dt;
      if (p.modeSec <= 0) {
        p.mode = 'wander'; p.fleeSec = 0;
        p.goal = nodeAround(g, takeRng(q), p.pos, GOAL_MIN_M, GOAL_MAX_M);
      }
    } else if (p.mode === 'wander') {
      const rng = takeRng(q);
      walk(g, p, WANDER_SPEED, dt, () => wanderNext(g, p, rng));
      if (p.to === p.goal && dist(p.pos, g.nodes[p.goal]) < 1e-6) startSniff(p, SNIFF_MIN_SEC + rng() * (SNIFF_MAX_SEC - SNIFF_MIN_SEC));
    } else if (p.mode === 'flee') {
      walk(g, p, FLEE_SPEED, dt, () => fleeNext(g, p, pos));
      p.fleeSec += dt;
      if (p.fleeSec >= FLEE_MAX_SEC - EPS) { p.mode = 'tired'; p.modeSec = TIRED_SEC; }
    } else {
      walk(g, p, TIRED_SPEED, dt, () => fleeNext(g, p, pos));
      p.modeSec -= dt;
      if (p.modeSec <= EPS) startSniff(p, REST_SEC);   // fleeSec stays set, so this rest can't be interrupted
    }

    // Hints: a woof near the pup every few seconds, and warmer/colder every 2 s.
    p.woofInSec -= dt;
    if (p.woof) { p.woof.ttl -= dt; if (p.woof.ttl <= 0) p.woof = null; }
    if (p.woofInSec <= EPS) {
      const rng = takeRng(q), a = rng() * Math.PI * 2, r = rng() * WOOF_JITTER_M;
      p.woof = { pos: { x: p.pos.x + Math.cos(a) * r, y: p.pos.y + Math.sin(a) * r }, ttl: WOOF_TTL_SEC };
      p.heard = { ...p.woof.pos };
      p.woofInSec += WOOF_EVERY_SEC;
    }
    p.hintClock += dt;
    if (p.hintClock >= HINT_EVERY_SEC - EPS) {
      p.hintClock -= HINT_EVERY_SEC;
      const now = dist(pos, p.pos), change = p.lastDist - now;
      p.hint = change > HINT_DEADBAND_M ? 'warmer' : change < -HINT_DEADBAND_M ? 'colder' : 'same';
      p.lastDist = now;
    }
  },
  result(q) {
    const p = q.pup!, won = q.over === 'complete';
    const left = Math.max(0, q.timeLeftSec), ratio = left / q.totalTimeSec;
    return {
      success: won,
      stars: won ? (ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1) : 0,
      coins: PUP_COINS * p.caught + (won ? TIME_COINS * Math.floor(left) : 0),
      lines: [STRINGS.pupLine(p.caught)],
    };
  },
  hud(q) {
    const p = q.pup!;
    return { task: STRINGS.pupTask(p.caught), badge: p.hint === 'warmer' ? STRINGS.pupWarmer : p.hint === 'colder' ? STRINGS.pupColder : STRINGS.pupSame };
  },
};

