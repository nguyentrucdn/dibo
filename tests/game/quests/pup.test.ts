import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { PUP_TIME_SEC, PUPS, WANDER_SPEED, FLEE_SPEED, TIRED_SPEED, FLEE_M, CATCH_M, WOOF_EVERY_SEC, WOOF_JITTER_M, FLEE_MAX_SEC, TIRED_SEC } from '../../../src/game/quests/pup';
import { roadGraph, nearestNode, stepToward, flowFieldTo } from '../../../src/game/quests/roadGraph';
import { createSpatialIndex, surfaceAt } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { QuestEnv, QuestState } from '../../../src/game/quests/types';
import { STRINGS } from '../../../src/strings';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: -200, y: 0 }, { x: 400, y: 0 }] }],
  areas: [], pois: [],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };
const P = QUESTS.pup;
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const FAR = { x: 1e5, y: 1e5 };
/** Road distance from a point (its nearest node) to another (its nearest node). */
const roadDist = (env: QuestEnv, a: Vec2, b: Vec2) => { const g = roadGraph(env.map); return flowFieldTo(g, [nearestNode(g, a)])[nearestNode(g, b)]; };
const step = (q: QuestState, at: Vec2, env = henv, dt = 1 / 60) => P.tick!(q, dt, env, { pos: at, heading: 0, fire: false, speed: 0, crashed: false });
const run = (q: QuestState, secs: number, at: Vec2, env = henv) => { for (let t = 0; t < secs - 1e-9; t += 1 / 60) step(q, at, env); };

/** A player who drives the streets straight at the pup at top speed; returns seconds to catch (or Infinity). */
function chase(q: QuestState, env: QuestEnv, start: Vec2, limitSec: number): number {
  const g = roadGraph(env.map), me = { pos: { ...start }, next: -1 };
  const before = q.pup!.caught;
  for (let t = 0; t < limitSec; t += 1 / 30) {
    stepToward(g, me, [nearestNode(g, q.pup!.pos)], q.pup!.pos, 14, 1 / 30, 6);
    P.tick!(q, 1 / 30, env, { pos: me.pos, heading: 0, fire: false, speed: 14, crashed: false });
    if (q.pup!.caught > before) return t;
  }
  return Infinity;
}

describe('Runaway pup quest', () => {
  it('starts with a pup 150–300 m away by road, 4 minutes, and no stops (so no arrow)', () => {
    expect([PUP_TIME_SEC, PUPS, WANDER_SPEED, FLEE_SPEED, TIRED_SPEED, FLEE_M, CATCH_M, WOOF_EVERY_SEC, WOOF_JITTER_M, FLEE_MAX_SEC, TIRED_SEC])
      .toEqual([240, 3, 4, 9, 5, 35, 4, 5, 25, 6, 3]);
    for (const seed of [1, 2, 3]) {
      const { quest: q, start } = P.start(henv, seed);
      expect(q.stops).toEqual([]);
      expect(q.totalTimeSec).toBe(240);
      const rd = roadDist(henv, start, q.pup!.pos);
      expect(rd).toBeGreaterThanOrEqual(150); expect(rd).toBeLessThanOrEqual(300);
      expect(surfaceAt(henv.index, q.pup!.pos)).toBe('road');
    }
  });
  it('wanders at 4 m/s between road nodes and sniffs 1–2 s at each goal', () => {
    const q = P.start(henv, 5).quest; const p = q.pup!;
    let measured = 0, sniffs = 0, wasSniff = false, sniffStart = 0;
    for (let t = 0; t < 120; t += 1 / 60) {
      const before = { ...p.pos }, mode = p.mode;
      step(q, FAR);
      if (mode === 'wander' && p.mode === 'wander') measured = Math.max(measured, d(before, p.pos) * 60);
      if (p.mode === 'sniff' && !wasSniff) sniffStart = t;
      if (p.mode !== 'sniff' && wasSniff) { sniffs++; const len = t - sniffStart; expect(len).toBeGreaterThanOrEqual(0.95); expect(len).toBeLessThanOrEqual(2.05); }
      wasSniff = p.mode === 'sniff';
    }
    expect(measured).toBeCloseTo(4, 0);
    expect(sniffs).toBeGreaterThanOrEqual(1);
  });
  it('flees at 9 m/s when you are within 35 m, never doubling back at a junction', () => {
    const g = roadGraph(hanoi);
    const q = P.start(henv, 6).quest; const p = q.pup!;
    const me = { x: p.pos.x + 30, y: p.pos.y };
    step(q, me);
    expect(p.mode).toBe('flee');
    const seq: number[] = [p.from];
    let fastest = 0;
    for (let i = 0; i < 300 && p.mode === 'flee'; i++) {
      const before = { ...p.pos };
      step(q, me);
      fastest = Math.max(fastest, d(before, p.pos) * 60);
      if (seq[seq.length - 1] !== p.from) seq.push(p.from);
    }
    expect(fastest).toBeCloseTo(9, 0);
    for (let i = 2; i < seq.length; i++) if (seq[i] === seq[i - 2]) expect(g.adj[seq[i - 1]].length).toBe(1);
  });
  it('after 6 s fleeing it tires: 5 m/s for 3 s, then sniffs 1.5 s, then wanders', () => {
    const q = P.start(henv, 7).quest; const p = q.pup!;
    const near = { x: p.pos.x + 20, y: p.pos.y };
    step(q, near);
    for (let t = 0; t < 6.05; t += 1 / 60) step(q, FAR);
    expect(p.mode).toBe('tired');
    const before = { ...p.pos }; step(q, FAR);
    expect(d(before, p.pos) * 60).toBeLessThanOrEqual(5.01);
    run(q, 3, FAR); expect(p.mode).toBe('sniff');
    run(q, 1.6, { x: p.pos.x + 20, y: p.pos.y }); expect(p.mode).toBe('flee');   // rested: you're close, so it bolts again
  });
  it('the post-chase sniff is a real rest: it does not bolt while resting', () => {
    const q = P.start(henv, 7).quest; const p = q.pup!;
    step(q, { x: p.pos.x + 20, y: p.pos.y });
    run(q, 9.1, FAR); expect(p.mode).toBe('sniff');
    run(q, 1, { x: p.pos.x + 20, y: p.pos.y }); expect(p.mode).toBe('sniff');
  });
  it('catching it (within 4 m) counts it and frees the next pup 150–300 m away; 3 caught wins', () => {
    const q = P.start(henv, 8).quest; const p = q.pup!;
    step(q, { ...p.pos });
    expect(p.caught).toBe(1);
    expect(d(p.pos, p.pos)).toBe(0);
    expect(q.over).toBe(false);
    step(q, { ...p.pos }); step(q, { ...p.pos });
    expect(p.caught).toBe(3);
    expect(q.over).toBe('complete');
  });
  it('the next pup appears 150–300 m by road from where you caught the last one', () => {
    const q = P.start(henv, 9).quest; const at = { ...q.pup!.pos };
    step(q, at);
    const rd = roadDist(henv, at, q.pup!.pos);
    expect(rd).toBeGreaterThanOrEqual(150); expect(rd).toBeLessThanOrEqual(300);
  });
  it('a chasing player catches it within 60 s', () => {
    for (const seed of [11, 12, 13, 14, 15]) {
      const { quest: q, start } = P.start(henv, seed);
      expect(chase(q, henv, start, 60), `seed ${seed}`).toBeLessThan(60);
    }
  });
  it('tiny road network: the pup stays finite and on the road, and a chaser still catches it', () => {
    const { quest: q, start } = P.start(yenv, 1);
    for (let t = 0; t < 30; t += 1 / 30) {
      P.tick!(q, 1 / 30, yenv, { pos: FAR, heading: 0, fire: false, speed: 0, crashed: false });
      expect(Number.isFinite(q.pup!.pos.x) && Number.isFinite(q.pup!.pos.y)).toBe(true);
      expect(Math.abs(q.pup!.pos.y)).toBeLessThan(0.01);
      expect(q.pup!.pos.x).toBeGreaterThanOrEqual(-200.01); expect(q.pup!.pos.x).toBeLessThanOrEqual(400.01);
    }
    expect(chase(q, yenv, start, 60)).toBeLessThan(60);
  });
  it('warmer / colder from the distance change over 2 s, with a ±3 m dead-band', () => {
    const q = P.start(henv, 10).quest; const p = q.pup!;
    p.mode = 'sniff'; p.modeSec = 1e9;                         // hold it still
    const far = { x: p.pos.x + 200, y: p.pos.y };
    run(q, 2.05, far);
    run(q, 2, { x: p.pos.x + 150, y: p.pos.y }); expect(p.hint).toBe('warmer');
    run(q, 2, { x: p.pos.x + 152, y: p.pos.y }); expect(p.hint).toBe('same');
    run(q, 2, { x: p.pos.x + 190, y: p.pos.y }); expect(p.hint).toBe('colder');
  });
  it('the first woof comes right away, then one every 5 s, within 25 m of the pup', () => {
    const q = P.start(henv, 3).quest; const p = q.pup!;
    const at: number[] = [];
    let had = false;
    for (let t = 0; t < 20.9; t += 1 / 60) {
      step(q, FAR);
      if (p.woof && !had) { at.push(t); expect(d(p.woof.pos, p.pos)).toBeLessThanOrEqual(25 + 4); }
      had = !!p.woof;
    }
    expect(at[0]).toBeLessThan(1);
    expect(at).toHaveLength(5);
    expect(at[1] - at[0]).toBeCloseTo(5, 1);
  });
  it('remembers where the last woof was heard, after the bubble fades; a new pup starts unheard', () => {
    const q = P.start(henv, 3).quest; const p = q.pup!;
    expect(p.heard).toBeNull();
    run(q, 1, FAR);
    const spot = { ...p.woof!.pos };
    run(q, 3, FAR);                                  // the bubble is gone (2.5 s)…
    expect(p.woof).toBeNull();
    expect(p.heard).toEqual(spot);                   // …but you still know where it came from
    step(q, p.pos);                                  // caught: the next pup hasn't woofed yet
    expect(p.caught).toBe(1);
    expect(p.heard).toBeNull();
  });
  it('result: coins 15 per pup (+2 per second left when all 3 are caught); stars by time left', () => {
    const q = P.start(henv, 1).quest;
    q.pup!.caught = 3; q.over = 'complete'; q.timeLeftSec = 130.7;
    expect(P.result(q, 100)).toMatchObject({ success: true, stars: 3, coins: 45 + 260, lines: [STRINGS.pupLine(3)] });
    q.timeLeftSec = 70; expect(P.result(q, 100).stars).toBe(2);
    q.timeLeftSec = 10; expect(P.result(q, 100).stars).toBe(1);
    const q2 = P.start(henv, 1).quest; q2.pup!.caught = 2; q2.over = 'timeout'; q2.timeLeftSec = 0;
    expect(P.result(q2, 100)).toMatchObject({ success: false, stars: 0, coins: 30, lines: [STRINGS.pupLine(2)] });
  });
  it('hud: catch task with the count; the badge is the warmer/colder hint', () => {
    const q = P.start(henv, 1).quest;
    expect(P.hud(q)).toEqual({ task: STRINGS.pupTask(0), badge: STRINGS.pupSame });
    q.pup!.hint = 'warmer'; expect(P.hud(q).badge).toBe(STRINGS.pupWarmer);
    q.pup!.hint = 'colder'; expect(P.hud(q).badge).toBe(STRINGS.pupColder);
  });
});

describe('catch feedback', () => {
  it('catching a pup leaves a heart poof where it was, which fades after a moment', () => {
    const q = P.start(henv, 8).quest; const at = { ...q.pup!.pos };
    step(q, at);
    expect(q.pup!.poof).toEqual({ pos: at, ttl: 0.8 });
    run(q, 0.5, FAR); expect(q.pup!.poof!.ttl).toBeCloseTo(0.3, 1);
    run(q, 0.4, FAR); expect(q.pup!.poof).toBeNull();
  });
  it('the last pup caught keeps its poof too (the run ends on it)', () => {
    const q = P.start(henv, 8).quest;
    for (let i = 0; i < 3; i++) step(q, { ...q.pup!.pos });
    expect(q.over).toBe('complete');
    expect(q.pup!.poof).not.toBeNull();
  });
});
