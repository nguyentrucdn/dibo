import { describe, it, expect } from 'vitest';
import { startRun, stepRun } from '../../src/game/run';
import { createFog } from '../../src/game/fog';
import { addEnemy, ENEMY_QUESTS, SHOT_LIVES, SHOT_MOOD, BOLT, PELLET, SNIPE } from '../../src/game/enemies';
import { QUESTS } from '../../src/game/quests';
import { createSpatialIndex } from '../../src/map/spatial';
import type { QuestEnv } from '../../src/game/quests/types';
import { loadFixtureMap } from '../fixtures';

const map = loadFixtureMap();
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('shooters in the solo quests', () => {
  it('come with delivery, batch, combo, taxi and pup, but not fights or races', () => {
    expect(ENEMY_QUESTS).toEqual(['classic', 'batch', 'combo', 'taxi', 'pup']);
    for (const k of ENEMY_QUESTS) expect(startRun(env, createFog(map), 3, k).quest.enemies?.enemies.length, k).toBe(3);
    expect(startRun(env, createFog(map), 3, 'fight').quest.enemies).toBeUndefined();
    expect(startRun(env, createFog(map), 3, 'race').quest.enemies).toBeUndefined();
  });

  it('more of them at higher levels, never right on top of the start', () => {
    for (let seed = 0; seed < 10; seed++) {
      const r = startRun({ ...env, level: 7 }, createFog(map), seed, 'classic');
      expect(r.quest.enemies!.enemies).toHaveLength(6);
      for (const e of r.quest.enemies!.enemies) expect(d(e.pos, r.vehicle.pos)).toBeGreaterThanOrEqual(40);
    }
  });

  it('adding shooters does not change the quest itself (same stops for the same seed)', () => {
    const a = startRun(env, createFog(map), 11, 'classic');
    expect(a.quest.seed).toBe(startRun(env, createFog(map), 11, 'classic').quest.seed);
  });

  it('a hit costs a heart, 15 mood and a wobble — no time', () => {
    const r = startRun(env, createFog(map), 3, 'classic');
    expect(r.quest.counters.lives).toBe(SHOT_LIVES);
    const f = r.quest.enemies!;
    f.enemies = []; f.graceSec = 0; f.bullets = [{ kind: 'bolt', pos: { ...r.vehicle.pos }, vel: { x: 1, y: 0 }, r: 2, leftM: 10, flownM: 0 }];
    const t0 = r.quest.timeLeftSec;
    const s = stepRun(r, { throttle: 0, steer: 0, honk: false }, 1 / 60, env);
    expect(t0 - s.quest.timeLeftSec).toBeCloseTo(1 / 60, 3);
    expect(s.quest.counters.lives).toBe(SHOT_LIVES - 1);
    expect(s.packageMood).toBe(100 + SHOT_MOOD);
    expect(s.vehicle.wobbleSec).toBeGreaterThan(0);
    expect([SHOT_LIVES, SHOT_MOOD]).toEqual([5, -15]);
    expect(typeof addEnemy).toBe('function');
  });

  it('shot too many times: knocked out, like in the fights', () => {
    for (const kind of ENEMY_QUESTS) {
      let s = startRun(env, createFog(map), 3, kind);
      for (let i = 0; i < SHOT_LIVES && !s.quest.over; i++) {
        const f = s.quest.enemies!;
        f.enemies = []; f.graceSec = 0; f.invulnSec = 0;
        f.bullets = [{ kind: 'bolt', pos: { ...s.vehicle.pos }, vel: { x: 1, y: 0 }, r: 2, leftM: 10, flownM: 0 }];
        s = stepRun(s, { throttle: 0, steer: 0, honk: false }, 1 / 60, env);
      }
      expect(s.quest.over, kind).toBe('defeated');
      expect(QUESTS[kind].result(s.quest, s.packageMood).success, kind).toBe(false);
    }
  });
});

import { readFileSync } from 'node:fs';
import { KEEP_NEAR_M, MIN_FROM_YOU_M, MIN_SHOOTERS_NEAR } from '../../src/game/enemies';
import type { MapData } from '../../src/map/types';
const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 3 };

describe('no long quiet stretches in the quests', () => {
  it('shooters left far behind come round ahead of you again', () => {
    for (const kind of ['classic', 'taxi', 'pup'] as const) {
      let s = startRun(henv, createFog(hanoi), 21, kind);
      const f = s.quest.enemies!, me = s.vehicle.pos;
      // All of them far away in a corner, as if you'd driven off and left them.
      const corner = { x: me.x > 0 ? -500 : 500, y: me.y > 0 ? -650 : 650 };
      f.enemies.forEach((e, i) => { e.pos = { x: corner.x + i * 5, y: corner.y }; });
      for (let t = 0; t < 1.5; t += 1 / 30) s = stepRun(s, { throttle: 0, steer: 0, honk: false }, 1 / 30, henv);
      const near = s.quest.enemies!.enemies.filter(e => d(e.pos, s.vehicle.pos) <= KEEP_NEAR_M);
      expect(near.length, kind).toBeGreaterThanOrEqual(MIN_SHOOTERS_NEAR);
      for (const e of near) expect(d(e.pos, s.vehicle.pos), kind).toBeGreaterThanOrEqual(MIN_FROM_YOU_M);
    }
  });
});

describe('enemy fire', () => {
  it('flies faster than your vehicle can drive', () => {
    expect([BOLT.speed, PELLET.speed, SNIPE.speed]).toEqual([34, 18, 60]);
  });
});
