import { describe, it, expect } from 'vitest';
import { QUESTS } from '../../../src/game/quests';
import { startRun, stepRun, isOver } from '../../../src/game/run';
import { createFog } from '../../../src/game/fog';
import { MAX_SHOOTERS, monsterEvery, spawnEvery, survivalKinds, unlockSec } from '../../../src/game/quests/survival';
import { defaultSave, recordSurvival, resolveQuest } from '../../../src/game/save';
import { createSpatialIndex, surfaceAt } from '../../../src/map/spatial';
import type { QuestEnv } from '../../../src/game/quests/types';
import { loadFixtureMap } from '../../fixtures';

const map = loadFixtureMap();
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const idle = { throttle: 0, steer: 0, honk: false };
const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const fresh = () => startRun(env, createFog(map), 5, 'survival');

describe('Survival', () => {
  it('starts on a road with 3 hearts, no stops, no chaos, and 3 shooters 70–130 m away', () => {
    const s = fresh();
    expect(surfaceAt(env.index, s.vehicle.pos)).toBe('road');
    expect(s.quest.stops).toEqual([]); expect(s.chaos).toEqual([]);
    expect(s.quest.counters.hearts).toBe(3);
    const es = s.quest.enemies!.enemies;
    expect(es).toHaveLength(3);
    for (const e of es) { expect(d(e.pos, s.vehicle.pos)).toBeGreaterThan(60); expect(d(e.pos, s.vehicle.pos)).toBeLessThan(140); }
  });

  it('the clock counts the time survived', () => {
    let s = fresh(); s.quest.enemies!.enemies = [];
    for (let i = 0; i < 600; i++) s = stepRun(s, idle, 1 / 60, env);
    expect(s.quest.counters.sec).toBeCloseTo(10, 1);
    expect(QUESTS.survival.hud(s.quest).timer).toBe('0:10');
  });

  it('a hit costs a heart (not time); the third ends the run', () => {
    let s = fresh();
    const f = s.quest.enemies!; f.enemies = []; f.graceSec = 0;
    for (let n = 1; n <= 3; n++) {
      f.invulnSec = 0;
      f.bullets = [{ kind: 'bolt', pos: { ...s.vehicle.pos }, vel: { x: 1, y: 0 }, r: 2, leftM: 10, flownM: 0 }];
      s = stepRun(s, idle, 1 / 60, env);
      expect(s.quest.counters.hearts).toBe(3 - n);
    }
    expect(isOver(s)).toBe(true);
    expect(s.quest.over).toBe('defeated');
  });

  it('shooters come slowly at first (every 16 s), then faster, down to every 10 s after four minutes; new kinds unlock with time', () => {
    expect(MAX_SHOOTERS).toBe(20);
    expect([0, 120, 240, 900].map(spawnEvery)).toEqual([16, 13, 10, 10]);
    expect([0, 240, 900].map(monsterEvery)).toEqual([14, 8, 8]);
    // Survival unlocks kinds at two thirds of the pace of Destroy the HQ, which shares the lists.
    expect(unlockSec(90)).toBe(60);
    expect(survivalKinds(0)).toEqual(['turret', 'catapult']);
    expect(survivalKinds(50)).toContain('spinner');
    expect(survivalKinds(100)).toContain('sniper');
    expect(survivalKinds(140)).toContain('zapper');
    const s = fresh();
    s.quest.enemies!.invulnSec = 1e9;          // can't be hit: just watch them arrive
    let r = s;
    for (let t = 0; t < 60; t += 1 / 30) r = stepRun(r, idle, 1 / 30, env);
    expect(r.quest.enemies!.enemies.length).toBe(6);
  });

  it('shooters left far behind move up ahead of you', () => {
    let s = fresh();
    const f = s.quest.enemies!; f.invulnSec = 1e9;
    f.enemies[0].pos = { x: s.vehicle.pos.x + 600, y: s.vehicle.pos.y };
    s = stepRun(s, idle, 1 / 60, env);
    expect(d(f.enemies[0].pos, s.vehicle.pos)).toBeLessThan(250);
  });

  it('scores by time: a success from 60 s, stars at 60/120/180, coins for every 2 s', () => {
    const q = fresh().quest;
    q.counters.sec = 130; q.over = 'defeated';
    const r = QUESTS.survival.result(q, 100);
    expect(r.success).toBe(true); expect(r.stars).toBe(2); expect(r.coins).toBe(65);
    q.counters.sec = 40;
    expect(QUESTS.survival.result(q, 100)).toMatchObject({ success: false, stars: 0, coins: 20 });
  });

  it('keeps your best time per city', () => {
    let s = defaultSave();
    const a = recordSurvival(s, 'hanoi', 90); s = a.save;
    expect(a).toMatchObject({ best: 90, isNewBest: true });
    expect(recordSurvival(s, 'hanoi', 70)).toMatchObject({ best: 90, isNewBest: false });
    expect(recordSurvival(s, 'hanoi', 120)).toMatchObject({ best: 120, isNewBest: true });
  });

  it('lives under Battle, so Surprise me (a delivery game) never picks it', () => {
    const seen = new Set<string>();
    let x = 0.0;
    for (let i = 0; i < 80; i++) seen.add(resolveQuest('surprise', () => (x = (x + 0.0127) % 1)));
    expect(seen.has('survival')).toBe(false);
  });
});
