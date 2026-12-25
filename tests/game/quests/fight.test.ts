import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { SAFE_SPAWN_MIN_M, SAFE_SPAWN_MAX_M, WALL_M, CASTLE_MIN_R, CASTLE_MAX_R, CHASE_M, FIGHT_TIME_SEC, HEARTS, FIRE_COOLDOWN_SEC, MUZZLE_M, MAX_WEAPON, MAX_ITEMS, ITEM_LIFE_SEC, ITEM_MIN_M, ITEM_MAX_M, cooldownFor, MONSTERS, WAVES } from '../../../src/game/quests/fight';
import { startRun, stepRun } from '../../../src/game/run';
import { createFog } from '../../../src/game/fog';
import { createSpatialIndex, surfaceAt, nearestRoadPoint } from '../../../src/map/spatial';
import { roadGraph, nearestNode } from '../../../src/game/quests/roadGraph';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { Monster, QuestEnv, QuestState } from '../../../src/game/quests/types';
import { STRINGS } from '../../../src/strings';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const F = QUESTS.fight;
/** Fight ignores speed/crashes; fill them in so each call reads like the game's. */
const ftick = (q: QuestState, dt: number, env: QuestEnv, c: { pos: Vec2; heading: number; fire: boolean }) => F.tick!(q, dt, env, { speed: 0, crashed: false, ...c });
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
  // Nothing spawns and the wave never clears: each test places what it needs.
  q.fight!.monsters = []; q.fight!.spawnInSec = 1e9; q.fight!.toSpawn = 999; q.fight!.itemInSec = 1e9;
  q.fight!.castle = { pos: { x: 1e6, y: 1e6 }, r: 10, gates: [] };   // far away unless a test moves it
  return q;
};
const mon = (q: QuestState, kind: Monster['kind'], pos: Vec2, hp = MONSTERS[kind].hp): Monster => {
  const m = { id: q.fight!.nextId++, kind, pos, hp, next: -1 };
  q.fight!.monsters.push(m); return m;
};
const tick = (q: QuestState, secs: number, at: Vec2, heading = 0, fireFirst = false, env = yenv) => {
  for (let t = 0, i = 0; t < secs; t += 1 / 60, i++) ftick(q, 1 / 60, env, { pos: at, heading, fire: fireFirst && i === 0 });
};

describe('fight quest (Monster mayhem)', () => {
  it('starts beside a big castle with a 5-minute clock, 3 hearts, wave 1 slimes and bats 80–160 m from it on the road', () => {
    const { quest: q, start } = F.start(henv, 3);
    const c = q.fight!.castle;
    expect(q.stops).toEqual([]);
    expect(d(start, c.pos)).toBeLessThanOrEqual(c.r + 25);
    expect(surfaceAt(henv.index, start)).toBe('road');
    expect(q.totalTimeSec).toBe(FIGHT_TIME_SEC); expect(FIGHT_TIME_SEC).toBe(300);
    expect(q.counters).toMatchObject({ hearts: HEARTS, zaps: 0, weapon: 1 }); expect(HEARTS).toBe(3);
    expect(q.fight!.wave).toBe(0);
    expect(q.fight!.monsters).toHaveLength(3);
    for (const m of q.fight!.monsters) {
      expect(d(m.pos, c.pos)).toBeGreaterThanOrEqual(SAFE_SPAWN_MIN_M);
      expect(d(m.pos, c.pos)).toBeLessThanOrEqual(SAFE_SPAWN_MAX_M);
      expect(surfaceAt(henv.index, m.pos)).toBe('road');
      expect(['slime', 'bat']).toContain(m.kind);
    }
    expect([SAFE_SPAWN_MIN_M, SAFE_SPAWN_MAX_M, CHASE_M, CASTLE_MIN_R, CASTLE_MAX_R]).toEqual([80, 160, 30, 18, 45]);
  });
  it('the castle takes a whole block: big, never over a road, with streets on 3+ sides to drive around', () => {
    const g = roadGraph(hanoi);
    for (let seed = 0; seed < 10; seed++) {
      const c = F.start(henv, seed).quest.fight!.castle;
      expect(c.r).toBeGreaterThanOrEqual(CASTLE_MIN_R); expect(c.r).toBeLessThanOrEqual(CASTLE_MAX_R);
      expect(nearestRoadPoint(henv.index, c.pos).dist).toBeGreaterThan(c.r);
      const quadrants = new Set(c.gates.map(i => Math.floor((Math.atan2(g.nodes[i].y - c.pos.y, g.nodes[i].x - c.pos.x) + Math.PI) / (Math.PI / 2)) % 4));
      expect(quadrants.size, `seed ${seed}`).toBeGreaterThanOrEqual(3);
    }
  });
  it('a map with no good block still gets a (smaller) castle', () => {
    const { quest: q } = F.start(yenv, 1);
    expect(q.fight!.castle.r).toBeGreaterThan(0);
    expect(q.fight!.castle.gates.length).toBeGreaterThanOrEqual(1);
  });
  it('monsters break in on the side nearest to them, so you must drive around', () => {
    const ring: MapData = {
      center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 600 },
      roads: [
        { id: 'sq', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: -50, y: -50 }, { x: 0, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 0, y: 50 }, { x: -50, y: 50 }, { x: -50, y: 0 }, { x: -50, y: -50 }] },
        { id: 'e', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 50, y: 0 }, { x: 250, y: 0 }] },
        { id: 'w', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: -50, y: 0 }, { x: -250, y: 0 }] },
      ],
      areas: [], pois: [],
    };
    const renv: QuestEnv = { map: ring, index: createSpatialIndex(ring), featured: new Set(), level: 1 };
    const g = roadGraph(ring);
    for (const [from, sign] of [[{ x: 250, y: 0 }, 1], [{ x: -250, y: 0 }, -1]] as const) {
      const q = quiet();
      q.fight!.castle = { pos: { x: 0, y: 0 }, r: 40, gates: [{ x: 50, y: 0 }, { x: -50, y: 0 }, { x: 0, y: 50 }, { x: 0, y: -50 }].map(p => nearestNode(g, p)) };
      const m = mon(q, 'slime', { ...from });
      for (let t = 0; t < 120 && q.over === false; t += 1 / 20) ftick(q, 1 / 20, renv, { pos: { x: 0, y: 400 }, heading: 0, fire: false });
      expect(q.over).toBe('overrun');
      expect(Math.sign(m.pos.x)).toBe(sign);
    }
  });
  it('far from you, monsters head for the castle; near you, they chase you', () => {
    const q = F.start(henv, 4).quest;
    q.fight!.spawnInSec = 1e9; q.fight!.toSpawn = 999;
    const home = q.fight!.castle.pos, m = q.fight!.monsters[0];
    const away = hanoi.roads.map(r => r.pts[0]).find(p => d(p, home) > 600 && d(p, m.pos) > 300)!;
    const before = d(m.pos, home);
    for (let t = 0; t < 10; t += 1 / 30) ftick(q, 1 / 30, henv, { pos: away, heading: 0, fire: false });
    expect(d(m.pos, home)).toBeLessThan(before - 10);
    // Stand right next to one: it turns on you.
    const q2 = quiet(); q2.fight!.castle = { pos: { x: 400, y: 0 }, r: 10, gates: [] };
    const c = mon(q2, 'slime', { x: 20, y: 0 });
    for (let t = 0; t < 2; t += 1 / 60) ftick(q2, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: Math.PI, fire: false });
    expect(c.pos.x).toBeLessThan(20);                      // toward you, away from the castle at x = 400
  });
  it('a monster reaching the castle wall breaks in and loses the map', () => {
    const q = quiet(); q.fight!.castle = { pos: { x: 300, y: 0 }, r: 20, gates: [] };
    mon(q, 'slime', { x: 300 - 20 - WALL_M + 1, y: 0 });
    ftick(q, 1 / 60, yenv, { pos: { x: -150, y: 0 }, heading: 0, fire: false });
    expect(q.over).toBe('overrun');
    expect(F.result(q, 100)).toMatchObject({ success: false, stars: 0 });
    expect(F.result(q, 100).lines[0]).toBe(STRINGS.overrun);
  });
  it('monster levels: slime/ghost/bat 1, zombie/frog/spider 2, brute 3, King Slime 4', () => {
    expect(Object.fromEntries(Object.entries(MONSTERS).map(([k, v]) => [k, [v.tier, v.hp]]))).toEqual({
      slime: [1, 1], ghost: [1, 1], zombie: [2, 3], brute: [3, 6], king: [4, 25], bat: [1, 1], frog: [2, 2], spider: [2, 3],
      splitter: [1, 2], mini: [1, 1], boomBug: [2, 2], beetle: [2, 4], mole: [2, 3], witch: [2, 3],
      // Flight Survival only.
      wasp: [2, 1], jelly: [2, 3], eye: [2, 3], gargoyle: [3, 5], phoenix: [3, 4], dragon: [4, 12], serpent: [4, 10],
    });
  });
  it('4 waves, ending with the King Slime', () => {
    expect(WAVES).toHaveLength(4);
    expect(WAVES[0].kinds).toEqual(['slime', 'bat']);
    expect(WAVES[3].boss).toBe('king');
  });
  it('a fight run has no traffic, ducks or cats', () => {
    expect(startRun(henv, createFog(hanoi), 3, 'fight').chaos).toEqual([]);
  });
  it('firing shoots forward; a second shot needs the cooldown', () => {
    const q = quiet();
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: Math.PI / 2, fire: true });
    expect(q.fight!.shots).toHaveLength(1);
    expect(q.fight!.shots[0].dir.y).toBeCloseTo(1);
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });
    expect(q.fight!.shots).toHaveLength(1);
    tick(q, FIRE_COOLDOWN_SEC, { x: 0, y: 0 });
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });
    expect(q.fight!.shots).toHaveLength(2);
  });
  it('shots leave from the tank barrel, a few metres ahead', () => {
    const q = quiet();
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: Math.PI / 2, fire: true });
    const s = q.fight!.shots[0];
    expect(s.pos.x).toBeCloseTo(0);
    expect(s.pos.y).toBeGreaterThanOrEqual(MUZZLE_M);
    expect(MUZZLE_M).toBe(6);
  });
  it('a shot zaps a slime ahead: it goes poof and counts', () => {
    const q = quiet(); mon(q, 'slime', { x: 20, y: 0 });
    tick(q, 0.6, { x: 0, y: 0 }, 0, true);
    expect(q.fight!.monsters).toHaveLength(0);
    expect(q.counters.zaps).toBe(1);
    expect(q.fight!.poofs.length).toBeGreaterThanOrEqual(1);
  });
  it('goo only hurts monsters at or below your weapon level; tougher ones go bonk', () => {
    const q = quiet(); const z = mon(q, 'zombie', { x: 30, y: 0 });
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });      // weapon 1 vs zombie level 2
    tick(q, 0.75, { x: -300, y: 0 });                                                  // the goo lands; the bonk puff is still up
    expect(z.hp).toBe(3);
    expect(q.fight!.poofs.some(p => p.bonk)).toBe(true);
    tick(q, 0.25, { x: -300, y: 0 });
    q.counters.weapon = 2;
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });
    tick(q, 1.5, { x: -300, y: 0 });
    expect(z.hp).toBe(2);
  });
  it('zapping a level-2+ monster drops a ⚡ power-up where it stood', () => {
    const q = quiet(); q.counters.weapon = 2;
    mon(q, 'zombie', { x: 20, y: 0 }, 1);
    tick(q, 0.6, { x: 0, y: 0 }, 0, true);
    expect(q.counters.zaps).toBe(1);
    expect(q.fight!.items).toHaveLength(1);
    expect(d(q.fight!.items[0].pos, { x: 20, y: 0 })).toBeLessThan(3);
  });
  it('shots stop at buildings', () => {
    const q = quiet(); mon(q, 'slime', { x: 130, y: 40 });
    tick(q, 3, { x: 60, y: 40 }, 0, true);
    expect(q.counters.zaps).toBe(0);
    expect(q.fight!.shots).toHaveLength(0);
  });
  it('walking monsters stay on the roads while they chase you (ghosts too; bats fly and frogs hop)', () => {
    const q = F.start({ ...henv, level: 3 }, 6).quest;
    q.fight!.wave = 1; q.fight!.toSpawn = 8;               // slimes, ghosts and zombies
    const at = hanoi.roads[40].pts[0];
    for (let t = 0; t < 40; t += 1 / 30) {
      ftick(q, 1 / 30, henv, { pos: at, heading: 0, fire: false });
      if (q.over) break;
      // Closer spawns: a monster can reach the castle in time, and its last steps from the street to the wall leave the road.
      const c = q.fight!.castle;
      for (const m of q.fight!.monsters) if (m.kind !== 'bat' && m.kind !== 'frog' && d(m.pos, c.pos) > c.r + 25) expect(surfaceAt(henv.index, m.pos), m.kind).toBe('road');
    }
  });
  it('a touch costs a heart, the monster poofs, and you are safe for a moment', () => {
    const q = quiet();
    mon(q, 'slime', { x: 1, y: 0 }); mon(q, 'slime', { x: -1, y: 0 });
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q.counters.hearts).toBe(HEARTS - 1);
    expect(q.fight!.monsters).toHaveLength(1);
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q.counters.hearts).toBe(HEARTS - 1);
  });
  it('clearing a wave starts the next; clearing the last wins the map', () => {
    const q = quiet(); q.fight!.toSpawn = 0;
    mon(q, 'slime', { x: 20, y: 0 });
    tick(q, 0.6, { x: 0, y: 0 }, 0, true);
    expect(q.fight!.wave).toBe(1);
    expect(q.fight!.toSpawn).toBe(WAVES[1].count);
    const last = quiet(); last.fight!.wave = 3; last.fight!.toSpawn = 0;
    mon(last, 'slime', { x: 20, y: 0 });
    tick(last, 0.6, { x: 0, y: 0 }, 0, true);
    expect(last.over).toBe('complete');
  });
  it('the boss wave brings the King Slime first', () => {
    const q = quiet(); q.fight!.monsters = []; q.fight!.wave = 2; q.fight!.toSpawn = 0;
    q.fight!.castle = F.start(henv, 1).quest.fight!.castle;  // monsters spawn around a real castle
    mon(q, 'slime', { x: 20, y: 0 });
    tick(q, 0.6, { x: 0, y: 0 }, 0, true, henv);           // clears wave 3 → wave 4 begins
    q.fight!.spawnInSec = 0;
    tick(q, 0.1, hanoi.roads[40].pts[0], 0, false, henv);
    expect(q.fight!.wave).toBe(3);
    expect(q.fight!.monsters[0]?.kind).toBe('king');
  });
  it('losing the last heart ends the run: no stars, coins for zaps only', () => {
    const q = quiet(); q.counters.hearts = 1; q.counters.zaps = 7;
    mon(q, 'slime', { x: 1, y: 0 });
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q.over).toBe('defeated');
    expect(F.result(q, 100)).toMatchObject({ success: false, stars: 0, coins: 21 });
    expect(F.result(q, 100).lines).toEqual([STRINGS.knockedOut, STRINGS.fightWaveReached(1, 4)]);
  });
  it('running out of time before the map is cleared: no stars', () => {
    const q = quiet(); q.over = 'timeout'; q.counters.zaps = 10; q.fight!.wave = 2;
    expect(F.result(q, 100)).toMatchObject({ success: false, stars: 0, coins: 30 });
    expect(F.result(q, 100).lines).toEqual([STRINGS.timesUp, STRINGS.fightWaveReached(3, 4)]);
  });
  it('clearing the map: stars by time left, +50 coins', () => {
    const q = quiet(); q.over = 'complete'; q.counters.zaps = 20;
    const at = (left: number) => { q.timeLeftSec = left; return F.result(q, 100); };
    expect(at(200)).toMatchObject({ success: true, stars: 3, coins: 110 });
    expect(at(100)).toMatchObject({ stars: 2 });
    expect(at(30)).toMatchObject({ stars: 1 });
    expect(at(30).lines).toEqual([STRINGS.mapCleared, STRINGS.fightZapped(20)]);
  });
  it('hud: wave task and a zaps/hearts/weapon badge', () => {
    const q = quiet(); q.counters.zaps = 4; q.counters.hearts = 2; q.fight!.wave = 1;
    expect(F.hud(q)).toEqual({ task: STRINGS.fightWave(2, 4), badge: STRINGS.fightBadge(4, 2, 1) });
  });
  it('in the run loop, Space (honk) fires; the clock running out ends the run', () => {
    let r = startRun(henv, createFog(hanoi), 5, 'fight');
    r.quest.fight!.monsters = []; r.quest.fight!.spawnInSec = 1e9; r.quest.fight!.toSpawn = 999;
    r = stepRun(r, { throttle: 0, steer: 0, honk: true }, 1 / 60, henv);
    expect(r.quest.fight!.shots).toHaveLength(1);
    r.quest.timeLeftSec = 0.01;
    r = stepRun(r, { throttle: 0, steer: 0, honk: false }, 0.05, henv);
    expect(r.quest.over).toBe('timeout');
    expect(F.result(r.quest, 100).success).toBe(false);
  });
});

describe('weapon power-ups', () => {
  const fire = (q: QuestState) => ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: true });
  it('you start with a level-1 blaster and no power-ups out', () => {
    const q = F.start(henv, 1).quest;
    expect(q.counters.weapon).toBe(1);
    expect(q.fight!.items).toEqual([]);
    expect(MAX_WEAPON).toBe(4);
  });
  it('power-ups appear on open ground 40–200 m away, at most 3 at a time', () => {
    const q = F.start(henv, 2).quest; q.fight!.spawnInSec = 1e9; q.fight!.monsters = []; q.fight!.toSpawn = 999;
    const at = { ...hanoi.roads[40].pts[0] };
    for (let t = 0; t < 40; t += 1 / 60) ftick(q, 1 / 60, henv, { pos: at, heading: 0, fire: false });
    expect(q.fight!.items.length).toBeGreaterThanOrEqual(1);
    expect(q.fight!.items.length).toBeLessThanOrEqual(MAX_ITEMS); expect(MAX_ITEMS).toBe(3);
    for (const it of q.fight!.items) {
      expect(['road', 'offroad']).toContain(surfaceAt(henv.index, it.pos));
      expect(d(it.pos, at)).toBeGreaterThanOrEqual(ITEM_MIN_M); expect(d(it.pos, at)).toBeLessThanOrEqual(ITEM_MAX_M);
    }
    expect([ITEM_MIN_M, ITEM_MAX_M]).toEqual([40, 200]);
  });
  it('power-ups fade after a while', () => {
    const q = quiet();
    q.fight!.items.push({ id: 1, pos: { x: 100, y: 100 }, ttl: ITEM_LIFE_SEC });
    tick(q, ITEM_LIFE_SEC + 0.1, { x: 0, y: 0 });
    expect(q.fight!.items).toEqual([]);
    expect(ITEM_LIFE_SEC).toBe(30);
  });
  it('driving over one raises the weapon a level, up to 4', () => {
    const q = quiet();
    for (let i = 0; i < 5; i++) {
      q.fight!.items.push({ id: i, pos: { x: 2, y: 0 }, ttl: 10 });
      ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    }
    expect(q.counters.weapon).toBe(4);
    expect(q.fight!.items).toEqual([]);
  });
  it('level 2 fires faster; level 3 fires two goo blobs; level 4 fires three', () => {
    expect(cooldownFor(1)).toBe(FIRE_COOLDOWN_SEC);
    expect(cooldownFor(2)).toBeLessThan(FIRE_COOLDOWN_SEC);
    for (const [lv, n] of [[1, 1], [2, 1], [3, 2], [4, 3]] as const) {
      const q = quiet(); q.counters.weapon = lv; fire(q);
      expect(q.fight!.shots, `level ${lv}`).toHaveLength(n);
    }
    const q = quiet(); q.counters.weapon = 3; fire(q);
    const [a, b] = q.fight!.shots.map(s => Math.atan2(s.dir.y, s.dir.x));
    expect(Math.abs(a - b)).toBeGreaterThan(0.1);           // a spread, not on top of each other
  });
  it('getting hit costs a weapon level too (never below 1)', () => {
    const q = quiet(); q.counters.weapon = 3;
    mon(q, 'slime', { x: 1, y: 0 });
    ftick(q, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q.counters.weapon).toBe(2);
    const q2 = quiet(); mon(q2, 'slime', { x: 1, y: 0 });
    ftick(q2, 1 / 60, yenv, { pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(q2.counters.weapon).toBe(1);
  });
});
