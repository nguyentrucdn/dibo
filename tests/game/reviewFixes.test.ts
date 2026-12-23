import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { newAbilities } from '../../src/game/abilities';
import { WALL_M, MONSTERS } from '../../src/game/battle/battle';
import { addEnemy, newField, stepEnemies } from '../../src/game/enemies';
import { hullAt } from '../../src/game/hull';
import { NEW } from '../../src/game/newEnemies';
import { QUESTS } from '../../src/game/quests';
import { CHASE_REACH_M, flowField, nearestNode, roadGraph } from '../../src/game/quests/roadGraph';
import type { QuestEnv } from '../../src/game/quests/types';
import { chunkGrid } from '../../src/map/chunks';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';
import { addChunk, createWorld } from '../../src/map/world';
import { O, d, env } from '../fixtures/street';

const city = (id: string): MapData => JSON.parse(readFileSync(`public/cities/${id}.json`, 'utf8'));

describe('the road network of a growing map', () => {
  it('streets that carry on past a city’s edge join up, in every city and on every side', () => {
    for (const id of ['hanoi-old-quarter', 'amsterdam-canal-ring', 'can-tho-ninh-kieu', 'da-lat-centre', 'ha-giang-town', 'hoi-an-ancient-town', 'lisbon-baixa-alfama', 'saigon-district-1']) {
      const base = city(id), g = chunkGrid(base), edge = { W: g.x0, E: g.x0 + g.nx * g.cw, N: g.y0, S: g.y0 + g.ny * g.ch };
      for (const [side, at] of Object.entries(edge)) {
        const across = side === 'W' || side === 'E', out = side === 'W' || side === 'N' ? -1 : 1;
        const ends = base.roads.flatMap(r => [r.pts[0], r.pts[r.pts.length - 1]]).filter(p => Math.abs((across ? p.x : p.y) - at) < 0.2).slice(0, 5);
        const w = createWorld(base); roadGraph(w.map);
        const on = (p: Vec2, m: number): Vec2 => (across ? { x: at + out * m, y: p.y } : { x: p.x, y: at + out * m });
        addChunk(w, 'x', { roads: ends.map((p, i) => ({ id: `n${i}`, cls: 'minor', widthM: 8, roundabout: false, pts: [on(p, 0), on(p, 60)] })), areas: [], pois: [], draw: { roads: [], areas: [] } });
        const net = roadGraph(w.map);
        for (const p of ends) expect(flowField(net, nearestNode(net, p))[nearestNode(net, on(p, 60))], `${id} ${side}`).toBeLessThan(65);
      }
    }
  });
});

describe('Survival’s monsters', () => {
  it('only appear where there’s a way to you', () => {
    const map = city('amsterdam-canal-ring'), e: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 }, g = roadGraph(map);
    let n = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { quest: q, start } = QUESTS.survival.start(e, seed), a = q.arsenal!, way = flowField(g, nearestNode(g, start));
      q.enemies!.enemies = []; q.counters.spawnIn = 1e9; q.counters.sec = 400;
      for (let i = 0; i < 20; i++) {
        a.monsters = []; a.monsterIn = 0; a.hearts = 9;
        QUESTS.survival.tick!(q, 1 / 60, e, { pos: start, heading: 0, fire: false, speed: 0, crashed: false });
        for (const m of a.monsters) { n++; expect(way[nearestNode(g, m.pos)]).toBeLessThanOrEqual(CHASE_REACH_M); }
      }
    }
    expect(n).toBeGreaterThan(60);
  });
});

describe('the Rocket truck', () => {
  it('shows for 0.8 s that it’s about to fire, however you come into range', () => {
    const f = newField(1), e = addEnemy(f, 'rocketTruck', { x: 90, y: 0 }); f.graceSec = 0; e.cd = 0;
    const step = (me: Vec2) => stepEnemies(f, 1 / 60, me, O, () => false, hullAt(me, 0));
    step(O); let shown = 0;
    while (!f.rockets.length && shown < 3) { expect(e.cd).toBeLessThanOrEqual(NEW.rocketTruck.windSec); step({ x: 78, y: 0 }); shown += 1 / 60; }
    expect(shown).toBeGreaterThan(0.79); expect(shown).toBeLessThan(0.85);
    for (let i = 0; i < 40; i++) expect(addEnemy(f, 'rocketTruck', O).cd).toBeGreaterThanOrEqual(NEW.rocketTruck.windSec);
  });
});

describe('Defend the castle', () => {
  it('popping a Splitter right by the wall doesn’t hand over the castle', () => {
    for (const a of [0, 1, 2, 3, 4, 5]) for (const gap of [0.5, 1.5, 4]) {
      const q = QUESTS.fight.start(env, 1).quest, b = q.fight!; q.abilities = newAbilities('emp'); q.counters.weapon = 2;
      b.monsters = []; b.toSpawn = 99; b.spawnInSec = 1e9; b.castle = { pos: { x: 0, y: -150 }, r: 20, gates: [] };
      const r = 20 + WALL_M + gap, pos = { x: Math.cos(a) * r, y: -150 + Math.sin(a) * r };
      b.monsters.push({ id: 900, kind: 'splitter', pos, hp: 1, next: -1, stunSec: 9 });
      b.shots.push({ pos: { ...pos }, dir: { x: 1, y: 0 }, leftM: 9, power: 2, big: false, by: b.players[0].id });
      for (let i = 0; i < 60; i++) QUESTS.fight.tick!(q, 1 / 60, env, { pos: { x: 300, y: 200 }, heading: 0, fire: false, speed: 0, crashed: false });
      expect(b.monsters.map(m => m.kind)).toEqual(['mini', 'mini', 'mini']); expect(q.over, `${a} ${gap}`).toBe(false);
      for (const m of b.monsters) expect(d(m.pos, b.castle.pos)).toBeLessThan(20 + WALL_M + 8 + 2 + MONSTERS.mini.speed * 1.1);
    }
  });
});
