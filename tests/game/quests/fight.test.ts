import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { FIGHT_TIME_SEC, HEARTS, FIRE_COOLDOWN_SEC, MUZZLE_M, SPAWN_MIN_M, SPAWN_MAX_M, maxAlive } from '../../../src/game/quests/fight';
import { startRun, stepRun } from '../../../src/game/run';
import { createFog } from '../../../src/game/fog';
import { createSpatialIndex, surfaceAt } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { Monster, QuestEnv, QuestState } from '../../../src/game/quests/types';
import { STRINGS } from '../../../src/strings';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const F = QUESTS.fight;
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

// An open test yard: a long road along y = 0, and a wall standing off the road at x = 100..102, y = 20..60.
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: -200, y: 0 }, { x: 400, y: 0 }] }],
  areas: [{ id: 'wall', kind: 'building', ring: [{ x: 100, y: 20 }, { x: 102, y: 20 }, { x: 102, y: 60 }, { x: 100, y: 60 }] }],
  pois: [],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };
/** A quiet fight in the yard: no monsters, no spawning, so each test places what it needs. */
const quiet = (): QuestState => {
  const q = F.start(henv, 1).quest;
  q.fight!.monsters = []; q.fight!.spawnInSec = 1e9;
  return q;
};
const mon = (q: QuestState, kind: Monster['kind'], pos: Vec2, hp = kind === 'zombie' ? 2 : 1): Monster => {
  const m = { id: q.fight!.nextId++, kind, pos, hp };
  q.fight!.monsters.push(m); return m;
};
const tick = (q: QuestState, secs: number, at: Vec2, heading = 0, fireFirst = false, env = yenv) => {
  for (let t = 0, i = 0; t < secs; t += 1 / 60, i++) F.tick!(q, 1 / 60, env, { pos: at, heading, fire: fireFirst && i === 0 });
};

describe('fight quest (Monster mayhem)', () => {
  it('starts with no stops, a 2-minute clock, 3 hearts and 3 monsters 60–150 m away on open ground', () => {
    const { quest: q, start } = F.start(henv, 3);
    expect(q.stops).toEqual([]);
    expect(q.totalTimeSec).toBe(FIGHT_TIME_SEC); expect(FIGHT_TIME_SEC).toBe(120);
    expect(q.counters).toMatchObject({ hearts: HEARTS, zaps: 0 }); expect(HEARTS).toBe(3);
    expect(q.fight!.monsters).toHaveLength(3);
    for (const m of q.fight!.monsters) {
      expect(d(m.pos, start)).toBeGreaterThanOrEqual(SPAWN_MIN_M);
      expect(d(m.pos, start)).toBeLessThanOrEqual(SPAWN_MAX_M);
      expect(['road', 'offroad']).toContain(surfaceAt(henv.index, m.pos));
      expect(m.kind).not.toBe('ghost');                     // ghosts from level 2
    }
    expect(surfaceAt(henv.index, start)).toBe('road');
  });
  it('a fight run has no traffic, ducks or cats', () => {
    expect(startRun(henv, createFog(hanoi), 3, 'fight').chaos).toEqual([]);
  });
  it('firing shoots forward; a second shot needs the cooldown', () => {
    const q = quiet();
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: Math.PI / 2, fire: true });
    expect(q.fight!.shots).toHaveLength(1);
    expect(q.fight!.shots[0].dir.y).toBeCloseTo(1);
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });
    expect(q.fight!.shots).toHaveLength(1);
    tick(q, FIRE_COOLDOWN_SEC, { x: 0, y: 0 });
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });
    expect(q.fight!.shots).toHaveLength(2);
  });
  it('shots leave from the tank barrel, a few metres ahead', () => {
    const q = quiet();
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: Math.PI / 2, fire: true });
    const s = q.fight!.shots[0];
    expect(s.pos.x).toBeCloseTo(0);
    expect(s.pos.y).toBeGreaterThanOrEqual(MUZZLE_M);       // fired from the barrel tip, then moved this frame
    expect(MUZZLE_M).toBe(5);
  });
  it('a shot zaps a slime ahead: it goes poof and counts', () => {
    const q = quiet(); mon(q, 'slime', { x: 20, y: 0 });
    tick(q, 0.6, { x: 0, y: 0 }, 0, true);          // hits at ~0.5 s; the poof lasts 0.5 s
    expect(q.fight!.monsters).toHaveLength(0);
    expect(q.counters.zaps).toBe(1);
    expect(q.fight!.poofs.length).toBeGreaterThanOrEqual(1);
  });
  it('zombies take two hits', () => {
    const q = quiet(); const z = mon(q, 'zombie', { x: 30, y: 0 });
    z.pos = { x: 30, y: 0 };
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });
    tick(q, 1.2, { x: -300, y: 0 });                     // player far away: the shot lands, zombie survives
    expect(q.counters.zaps).toBe(0);
    expect(q.fight!.monsters[0].hp).toBe(1);
  });
  it('shots stop at buildings', () => {
    const q = quiet(); mon(q, 'slime', { x: 130, y: 40 });   // behind the wall
    tick(q, 3, { x: 60, y: 40 }, 0, true);
    expect(q.counters.zaps).toBe(0);
    expect(q.fight!.shots).toHaveLength(0);
  });
  it('monsters walk toward the player but not through buildings; ghosts float through', () => {
    const q = quiet();
    const s = mon(q, 'slime', { x: 130, y: 40 }), g = mon(q, 'ghost', { x: 130, y: 45 });
    tick(q, 12, { x: 60, y: 40 });
    expect(s.pos.x).toBeGreaterThan(100);                 // held up by the wall
    expect(surfaceAt(yenv.index, s.pos)).not.toBe('building');
    expect(g.pos.x).toBeLessThan(100);                    // went through it
  });
  it('a touch costs a heart, the monster poofs, and you are safe for a moment', () => {
    const q = quiet();
    mon(q, 'slime', { x: 1, y: 0 }); mon(q, 'slime', { x: -1, y: 0 });
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q.counters.hearts).toBe(HEARTS - 1);
    expect(q.fight!.monsters).toHaveLength(1);
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q.counters.hearts).toBe(HEARTS - 1);           // still protected
  });
  it('losing the last heart ends the run: no stars, coins for zaps only', () => {
    const q = quiet(); q.counters.hearts = 1; q.counters.zaps = 7;
    mon(q, 'slime', { x: 1, y: 0 });
    F.tick!(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q.over).toBe('defeated');
    expect(F.result(q, 100)).toMatchObject({ success: false, stars: 0, coins: 21 });
    expect(F.result(q, 100).lines).toEqual([STRINGS.fightZapped(7), STRINGS.knockedOut]);
  });
  it('surviving the clock: stars by zaps (at least 1), +20 coins', () => {
    const q = quiet(); q.over = 'timeout';
    const at = (z: number) => { q.counters.zaps = z; return F.result(q, 100); };
    expect(at(0)).toMatchObject({ success: true, stars: 1, coins: 20 });
    expect(at(15)).toMatchObject({ stars: 2, coins: 65 });
    expect(at(30)).toMatchObject({ stars: 3, coins: 110 });
    expect(at(15).lines).toEqual([STRINGS.fightZapped(15), STRINGS.survived]);
  });
  it('more monsters arrive over time, up to the cap for the level', () => {
    const q = F.start(henv, 4).quest;
    tick(q, 60, { ...q.fight!.monsters[0].pos, x: q.fight!.monsters[0].pos.x + 500 }, 0, false, henv);
    expect(q.fight!.monsters.length).toBe(maxAlive(1));
    expect(maxAlive(1)).toBe(6); expect(maxAlive(5)).toBe(10);
  });
  it('ghosts show up from level 2', () => {
    const kinds = new Set<string>();
    for (let s = 0; s < 10; s++) for (const m of F.start({ ...henv, level: 3 }, s).quest.fight!.monsters) kinds.add(m.kind);
    expect(kinds.has('ghost')).toBe(true);
  });
  it('hud: task and a zaps/hearts badge', () => {
    const q = quiet(); q.counters.zaps = 4; q.counters.hearts = 2;
    expect(F.hud(q)).toEqual({ task: STRINGS.fightTask, badge: STRINGS.fightBadge(4, 2) });
  });
  it('in the run loop, Space (honk) fires and the clock running out is a survival', () => {
    let r = startRun(henv, createFog(hanoi), 5, 'fight');
    r.quest.fight!.monsters = []; r.quest.fight!.spawnInSec = 1e9;
    r = stepRun(r, { throttle: 0, steer: 0, honk: true }, 1 / 60, henv);
    expect(r.quest.fight!.shots).toHaveLength(1);
    r.quest.timeLeftSec = 0.01;
    r = stepRun(r, { throttle: 0, steer: 0, honk: false }, 0.05, henv);
    expect(r.quest.over).toBe('timeout');
    expect(F.result(r.quest, 100).success).toBe(true);
  });
});
