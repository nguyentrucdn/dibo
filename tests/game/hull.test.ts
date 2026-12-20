import { describe, it, expect } from 'vitest';
import { HULL, hullAt, distToHull, pointHull } from '../../src/game/hull';
import { addEnemy, newField, stepEnemies, BOLT } from '../../src/game/enemies';

const open = () => false;

describe("the vehicle's body", () => {
  it('is a capsule along the heading, about as long and wide as the vehicle is drawn', () => {
    const h = hullAt({ x: 0, y: 0 }, 0);
    expect(HULL.halfLen + HULL.r).toBeGreaterThanOrEqual(4);     // most of the ~12 m it's drawn
    expect(distToHull({ x: 4, y: 0 }, h)).toBe(0);                 // the bonnet is part of it
    expect(distToHull({ x: 0, y: 3 }, h)).toBeCloseTo(3 - HULL.r);
    expect(distToHull({ x: 0, y: 3 }, hullAt({ x: 0, y: 0 }, Math.PI / 2))).toBe(0);   // turned: now along y
    expect(distToHull({ x: 3, y: 4 }, pointHull({ x: 0, y: 0 }))).toBeCloseTo(5);      // a point, the old way
  });
});

describe('shots hit the body, not just its centre', () => {
  // A turret due north fires straight down the y axis; the car sits 4 m to the side of that line, lengthwise.
  const fire = (heading: number) => {
    const f = newField(1);
    const e = addEnemy(f, 'turret', { x: 0, y: -40 }); e.cd = 0;
    // Aimed at the car's centre (0,0)… but the car is long: put its centre 4 m east so the shot crosses its nose.
    let hit = false;
    for (let i = 0; i < 400 && !hit; i++) hit = stepEnemies(f, 0.01, { x: 0, y: 0 }, { x: 0, y: 0 }, open, hullAt({ x: 4, y: 0 }, heading)).hit;
    return hit;
  };
  it('a shot crossing the nose of a car pointing at it counts', () => expect(fire(Math.PI)).toBe(true));
  it('the same shot passing beside a car turned the other way misses', () => expect(fire(Math.PI / 2)).toBe(false));
  it('with no body given, the old point rule holds', () => {
    const f = newField(1);
    f.bullets.push({ kind: 'bolt', pos: { x: -10, y: BOLT.r + 0.5 }, vel: { x: BOLT.speed, y: 0 }, r: BOLT.r, leftM: 30, flownM: 10 });
    let hit = false;
    for (let i = 0; i < 200; i++) hit = stepEnemies(f, 0.01, { x: 0, y: 0 }, { x: 0, y: 0 }, open).hit || hit;
    expect(hit).toBe(false);
  });
});

import { monsterTouches } from '../../src/game/hull';
import { newCarry, startBreakthrough, stepBreakthrough } from '../../src/game/breakthrough';
import { startBattle, stepBattle } from '../../src/game/battle/battle';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';
import type { QuestEnv } from '../../src/game/quests/types';

const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 61 }, (_, i) => ({ x: -300 + 10 * i, y: 0 })) }],
  areas: [], pois: [],
};
const env: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };

describe('monsters touch the body like a shot does', () => {
  it('a monster at the bonnet touches; the same distance off the side does not', () => {
    const h = hullAt({ x: 0, y: 0 }, 0);
    expect(monsterTouches({ x: 5.5, y: 0 }, 1, h)).toBe(true);     // at the drawn nose
    expect(monsterTouches({ x: 7, y: 0 }, 1, h)).toBe(false);      // not metres ahead of it
    expect(monsterTouches({ x: 0, y: 4 }, 1, h)).toBe(false);
  });

  it('Breakthrough: a monster reaching the front of the car costs a heart', () => {
    const r = startBreakthrough(env, 3, newCarry('taxi'));
    const b = r.state, f = r.field;
    b.items = []; f.enemies = []; f.graceSec = 0;
    b.monsters = [{ id: 1, kind: 'zombie', pos: { x: 5.5, y: 0 }, hp: 3, next: -1, awake: true, frozenSec: 0 }];
    stepBreakthrough(b, f, 1 / 60, env, { pos: { x: 0, y: 0 }, heading: 0, speed: 0, fire: false, shot: false });
    expect(b.hearts).toBe(4);
  });

  it('Monster mayhem: a monster at the front of the tank hurts it', () => {
    const bt = startBattle(env, 1, 'solo', [{ id: 'me', name: 'Me', role: 'defender' }]).battle;
    bt.spawnInSec = 1e9; bt.toSpawn = 0; bt.itemInSec = 1e9;
    bt.castle = { pos: { x: 250, y: 100 }, r: 10, gates: [] };
    const me = bt.players[0];
    const hearts = me.hearts;
    bt.monsters = [{ id: 1, kind: 'zombie', pos: { x: 5.5, y: 0 }, hp: 3, next: -1 }];
    stepBattle(bt, 1 / 60, env, { me: { pos: { x: 0, y: 0 }, heading: 0, fire: false } });
    expect(me.hearts).toBe(hearts - 1);
  });
});

describe('dodging stays possible', () => {
  it('a car side-on to a spinner 12 m away can slip between two shots of a ring', () => {
    const f = newField(1);
    const e = addEnemy(f, 'spinner', { x: 0, y: 0 }); e.cd = 0; e.phase = 0;
    // Midway between the shots at 0 and 45 degrees, 12 m out, broadside to them.
    const a = Math.PI / 8, car = hullAt({ x: Math.cos(a) * 12, y: Math.sin(a) * 12 }, a + Math.PI / 2);
    let hit = false;
    // One wave (the spiral turns after it), flying out past the car.
    e.burst = 1; e.waveCd = 0; e.cd = 99;
    for (let i = 0; i < 500; i++) hit = stepEnemies(f, 0.01, { x: Math.cos(a) * 12, y: Math.sin(a) * 12 }, { x: 0, y: 0 }, open, car).hit || hit;
    expect(f.bullets.length).toBe(0);   // the whole ring has gone by
    expect(hit).toBe(false);
  });
});
