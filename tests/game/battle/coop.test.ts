import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { startBattle, stepBattle, removePlayer, waveCount, aliveCap, spawnEverySec, RESPAWN_DEFENDER_SEC } from '../../../src/game/battle/battle';
import type { Battle, BattleMode, PlayerInput } from '../../../src/game/battle/types';
import { createSpatialIndex } from '../../../src/map/spatial';
import { nearestNode, roadGraph } from '../../../src/game/quests/roadGraph';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { Monster, QuestEnv } from '../../../src/game/quests/types';
import { MONSTERS } from '../../../src/game/quests/fight';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
// An open test yard: a long road along y = 0 with a node every 10 m, so monsters turn where they stand.
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 61 }, (_, i) => ({ x: -200 + 10 * i, y: 0 })) }],
  areas: [], pois: [],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };

const crew = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, role: 'defender' as const }));
/** A quiet battle: no monsters, no spawning, castle far away unless a test moves it. */
const quiet = (n: number, mode: BattleMode = 'coop'): Battle => {
  const b = startBattle(henv, 1, mode, crew(n)).battle;
  b.monsters = []; b.spawnInSec = 1e9; b.toSpawn = 999; b.itemInSec = 1e9;
  b.castle = { pos: { x: 1e6, y: 1e6 }, r: 10, gates: [] };
  return b;
};
const mon = (b: Battle, kind: Monster['kind'], pos: Vec2, hp = MONSTERS[kind].hp): Monster => {
  const m = { id: b.nextId++, kind, pos, hp, next: -1 };
  b.monsters.push(m); return m;
};
const at = (x: number, y: number, fire = false, heading = 0): PlayerInput => ({ pos: { x, y }, heading, fire });
/** Steps `secs` at 60 fps; `inputs(i)` gives each frame's inputs. */
const run = (b: Battle, secs: number, inputs: (i: number) => Record<string, PlayerInput>, env = yenv) => {
  for (let t = 0, i = 0; t < secs && b.over === false; t += 1 / 60, i++) stepBattle(b, 1 / 60, env, inputs(i));
};
const player = (b: Battle, id: string) => b.players.find(p => p.id === id)!;

describe('battle simulation (co-op)', () => {
  it('solo mode matches the fight quest', () => {
    const { battle, starts } = startBattle(henv, 3, 'solo', crew(1));
    const { quest, start } = QUESTS.fight.start(henv, 3);
    expect(battle.castle).toEqual(quest.fight!.castle);
    expect(battle.monsters).toEqual(quest.fight!.monsters);
    expect(starts.p0).toEqual(start);
    expect(battle.players[0]).toMatchObject({ id: 'p0', hearts: 3, weapon: 1, zaps: 0, respawnSec: 0, pos: start });
  });
  it('every player starts on a side of the castle', () => {
    const { battle, starts } = startBattle(henv, 3, 'coop', crew(3));
    for (const id of ['p0', 'p1', 'p2']) {
      expect(Math.hypot(starts[id].x - battle.castle.pos.x, starts[id].y - battle.castle.pos.y)).toBeLessThanOrEqual(battle.castle.r + 25);
      expect(player(battle, id).pos).toEqual(starts[id]);
    }
  });
  it('co-op waves grow +50% per extra player, rounded up', () => {
    expect(waveCount(0, 1, 'coop')).toBe(9);
    expect(waveCount(0, 2, 'coop')).toBe(14);
    expect(waveCount(0, 3, 'coop')).toBe(18);
    expect(waveCount(1, 4, 'coop')).toBe(30);
    expect(waveCount(1, 1, 'solo')).toBe(12);
    expect(startBattle(henv, 3, 'coop', crew(2)).battle.toSpawn + 3).toBe(14);   // 3 came out at the start
  });
  it('the King Slime gets +50% hit points per extra player', () => {
    const b = startBattle(henv, 1, 'coop', crew(4)).battle;
    b.monsters = []; b.wave = 3; b.toSpawn = waveCount(3, 4, 'coop') + 1; b.bossDue = true; b.spawnInSec = 0;
    stepBattle(b, 1 / 60, henv, {});
    const king = b.monsters.find(m => m.kind === 'king');
    expect(king?.hp).toBe(63);
  });
  it('more players, busier battlefield', () => {
    expect([aliveCap(1), aliveCap(3), aliveCap(8)]).toEqual([10, 18, 24]);
    expect([spawnEverySec(1), spawnEverySec(3), spawnEverySec(8)]).toEqual([1.5, 0.5, 0.4]);
  });
  it('monsters chase the nearest tank within 30 m, otherwise head for the castle', () => {
    const b = quiet(2); b.castle = { pos: { x: -400, y: 0 }, r: 10, gates: [] };
    const m = mon(b, 'slime', { x: 40, y: 0 });
    run(b, 1, () => ({ p0: at(15, 0), p1: at(50, 0) }));      // both in range; p1 is nearer
    expect(m.pos.x).toBeGreaterThan(40);
    const b2 = quiet(2); b2.castle = { pos: { x: -400, y: 0 }, r: 10, gates: [] };
    const m2 = mon(b2, 'slime', { x: 40, y: 0 });
    run(b2, 1, () => ({ p0: at(80, 0), p1: at(100, 0) }));    // both beyond 30 m
    expect(m2.pos.x).toBeLessThan(40);
  });
  it("each player's goo counts for that player", () => {
    const b = quiet(2); mon(b, 'slime', { x: 20, y: 100 });
    run(b, 0.6, i => ({ p0: at(0, 0), p1: at(0, 100, i === 0) }));
    expect(b.monsters).toHaveLength(0);
    expect(player(b, 'p1').zaps).toBe(1);
    expect(player(b, 'p0').zaps).toBe(0);
  });
  it('a power-up goes to whoever drives over it', () => {
    const b = quiet(2);
    b.items.push({ id: 99, pos: { x: 2, y: 100 }, ttl: 10 });
    stepBattle(b, 1 / 60, yenv, { p0: at(0, 0), p1: at(0, 100) });
    expect(player(b, 'p1').weapon).toBe(2);
    expect(player(b, 'p0').weapon).toBe(1);
    expect(b.items).toEqual([]);
  });
  it('co-op: out of hearts → knocked out, back at the castle after 5 s with 3 hearts and blaster 1; monsters ignore knocked-out tanks', () => {
    const g = roadGraph(yard);
    const b = quiet(2); b.castle = { pos: { x: 300, y: 30 }, r: 10, gates: [nearestNode(g, { x: 300, y: 0 })] };
    const p0 = player(b, 'p0'); p0.hearts = 1; p0.weapon = 3;
    mon(b, 'slime', { x: 1, y: 0 });
    stepBattle(b, 1 / 60, yenv, { p0: at(0, 0), p1: at(-150, 0) });
    expect(b.over).toBe(false);
    expect(p0.hearts).toBe(0);
    expect(p0.respawnSec).toBe(RESPAWN_DEFENDER_SEC); expect(RESPAWN_DEFENDER_SEC).toBe(5);
    // A monster right beside the knocked-out tank walks on to the castle instead, and the tank can't fire.
    const m = mon(b, 'slime', { x: 10, y: 0 });
    run(b, 1, () => ({ p0: at(0, 0, true), p1: at(-150, 0) }));
    expect(m.pos.x).toBeGreaterThan(10);
    expect(b.shots).toEqual([]);
    expect(p0.hearts).toBe(0);
    b.monsters = [];
    for (let i = 0; i < 600 && p0.respawnSec > 0; i++) stepBattle(b, 1 / 60, yenv, { p0: at(0, 0), p1: at(-150, 0) });
    expect(p0.respawnSec).toBe(0);
    expect(p0).toMatchObject({ hearts: 3, weapon: 1 });
    expect(Math.hypot(p0.pos.x - 300, p0.pos.y - 30)).toBeLessThanOrEqual(b.castle.r + 25);
  });
  it('co-op: a break-in loses for everyone; clearing the last wave wins', () => {
    const b = quiet(2); b.castle = { pos: { x: 300, y: 0 }, r: 20, gates: [] };
    mon(b, 'slime', { x: 300 - 20 - 6 + 1, y: 0 });
    stepBattle(b, 1 / 60, yenv, { p0: at(-150, 0), p1: at(-100, 0) });
    expect(b.over).toBe('overrun');
    const w = quiet(2); w.wave = 3; w.toSpawn = 0;
    mon(w, 'slime', { x: 20, y: 0 });
    run(w, 0.6, i => ({ p0: at(0, 0, i === 0), p1: at(0, 100) }));
    expect(w.over).toBe('complete');
    const t = quiet(2); t.timeLeftSec = 0.01;
    run(t, 0.1, () => ({}));
    expect(t.over).toBe('timeout');
  });
  /** Starts the boss wave for 2 players, then releases its monsters one by one; `leave(n)` runs before release n. Returns the kinds in order. */
  const bossWave = (leave: (n: number, b: Battle) => void): Monster['kind'][] => {
    const b = startBattle(henv, 1, 'coop', crew(2)).battle;
    b.monsters = []; b.wave = 2; b.toSpawn = 0;
    stepBattle(b, 1 / 60, henv, {});                       // wave 3 cleared → the boss wave begins
    expect(b.wave).toBe(3);
    const kinds: Monster['kind'][] = [];
    for (let n = 0; n < 40 && b.toSpawn > 0; n++) {
      leave(n, b);
      b.spawnInSec = 0;
      const before = b.nextId;
      stepBattle(b, 1 / 60, henv, {});
      kinds.push(...b.monsters.filter(m => m.id >= before).map(m => m.kind));
      b.monsters = b.monsters.filter(m => m.kind === 'king');   // keep the alive cap out of the way
    }
    expect(b.toSpawn).toBe(0);
    return kinds;
  };
  it('a player leaving mid boss wave never brings a second King Slime', () => {
    const kinds = bossWave((n, b) => { if (n === 1) removePlayer(b, 'p1'); });
    expect(kinds[0]).toBe('king');
    expect(kinds.filter(k => k === 'king')).toHaveLength(1);
  });
  it('a player leaving in the break before the boss wave: the King still comes first, once', () => {
    const kinds = bossWave((n, b) => { if (n === 0) removePlayer(b, 'p1'); });
    expect(kinds[0]).toBe('king');
    expect(kinds.filter(k => k === 'king')).toHaveLength(1);
  });
  it('removePlayer: their tank is gone and monsters stop chasing it', () => {
    const b = quiet(2); b.castle = { pos: { x: -400, y: 0 }, r: 10, gates: [] };
    const m = mon(b, 'slime', { x: 20, y: 0 });
    removePlayer(b, 'p1');
    expect(b.players.map(p => p.id)).toEqual(['p0']);
    run(b, 1, () => ({ p0: at(-150, 0), p1: at(30, 0) }));      // a late input from p1 is ignored
    expect(m.pos.x).toBeLessThan(20);
    expect(b.players).toHaveLength(1);
  });
});
