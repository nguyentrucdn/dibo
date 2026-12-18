import { describe, it, expect } from 'vitest';
import { startRun, stepRun, type RunState } from '../../../src/game/run';
import { QUESTS } from '../../../src/game/quests';
import { scoreRun } from '../../../src/game/score';
import { createFog } from '../../../src/game/fog';
import { createSpatialIndex } from '../../../src/map/spatial';
import { STRINGS } from '../../../src/strings';
import { loadFixtureMap } from '../../fixtures';

const map = loadFixtureMap();
const index = createSpatialIndex(map);
const idle = { throttle: 0, steer: 0, honk: false };
const env = { map, index, featured: new Set<string>(), level: 1 };
const stop = (r: RunState, id: string) => r.quest.stops.find(s => s.id === id)!;
const run = (seed: number, e = env) => startRun(e, createFog(map), seed, 'classic');
const deliver = (r: RunState, e = env) => {
  r.vehicle.pos = { ...stop(r, 'pickup').target }; r = stepRun(r, idle, 1 / 60, e);
  r.vehicle.pos = { ...stop(r, 'dropoff').target }; return stepRun(r, idle, 1 / 60, e);
};

describe('classic quest', () => {
  it('pickup then dropoff completes the run', () => {
    const r = deliver(run(2));
    expect(r.quest.over).toBe('complete');
    expect(r.quest.stops.every(s => s.status === 'done')).toBe(true);
  });
  it('running out of time: timeout, no success, no coins', () => {
    let r = run(2); r.quest.timeLeftSec = 0.01;
    r = stepRun(r, idle, 0.05, env);
    expect(r.quest.over).toBe('timeout');
    const res = QUESTS.classic.result(r.quest, r.packageMood);
    expect(res.success).toBe(false); expect(res.coins).toBe(0); expect(res.stars).toBe(0);
  });
  it('a completed run scores exactly like scoreRun', () => {
    const r = deliver(run(4));
    const res = QUESTS.classic.result(r.quest, r.packageMood);
    const expected = scoreRun({ delivered: true, timeLeftSec: r.quest.timeLeftSec, timeLimitSec: r.quest.totalTimeSec, packageMood: r.packageMood });
    expect(res.success).toBe(true);
    expect({ stars: res.stars, coins: res.coins }).toEqual(expected);
  });
  it('fact card = the dropoff when it is a featured place', () => {
    const featured = new Set(map.pois.map(p => p.id));      // everything featured: dropoff always is
    const e = { ...env, featured };
    const r = deliver(run(5, e), e);
    expect(QUESTS.classic.result(r.quest, r.packageMood).factPoiId).toBe(stop(r, 'dropoff').poi.id);
    const plain = deliver(run(5));
    expect(QUESTS.classic.result(plain.quest, plain.packageMood).factPoiId).toBeUndefined();
  });
  it('hud: pick up at X, then deliver to Y', () => {
    let r = run(6);
    expect(QUESTS.classic.hud(r.quest).task).toBe(STRINGS.pickupAt(stop(r, 'pickup').poi.name));
    r.vehicle.pos = { ...stop(r, 'pickup').target }; r = stepRun(r, idle, 1 / 60, env);
    expect(QUESTS.classic.hud(r.quest).task).toBe(STRINGS.deliverTo(stop(r, 'dropoff').poi.name));
  });
});
