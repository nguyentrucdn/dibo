import { describe, it, expect } from 'vitest';
import { QUESTS } from '../../../src/game/quests';
import { startRun, stepRun, isOver } from '../../../src/game/run';
import { createFog } from '../../../src/game/fog';
import { newCarry } from '../../../src/game/breakthrough';
import { MAX_SPEED } from '../../../src/game/vehicle';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { QuestEnv } from '../../../src/game/quests/types';
import { loadFixtureMap } from '../../fixtures';

const map = loadFixtureMap();
const base: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const idle = { throttle: 0, steer: 0, honk: false };

describe('Breakthrough as a run', () => {
  it('one stop: the flag; reaching it clears the stage', () => {
    let s = startRun({ ...base, carry: newCarry('taxi') }, createFog(map), 4, 'breakthrough');
    expect(s.quest.stops).toHaveLength(1);
    expect(s.chaos).toEqual([]);
    s.quest.breakthrough!.monsters = []; s.quest.enemies!.enemies = [];
    s.vehicle.pos = { ...s.quest.stops[0].target };
    s = stepRun(s, idle, 1 / 60, { ...base, carry: newCarry('taxi') });
    expect(isOver(s)).toBe(true);
    expect(QUESTS.breakthrough.result(s.quest, 100)).toMatchObject({ success: true, stars: 3 });
  });

  it('drives at the vehicle speed: the sports car outruns the tank', () => {
    const top = (v: 'sports' | 'tank') => {
      const env = { ...base, carry: newCarry(v) };
      let s = startRun(env, createFog(map), 4, 'breakthrough');
      s.quest.breakthrough!.monsters = []; s.quest.breakthrough!.items = []; s.quest.enemies!.enemies = [];   // no engine pickups
      let best = 0;
      for (let i = 0; i < 300; i++) { s = stepRun(s, { throttle: 1, steer: 0, honk: false }, 1 / 60, env); best = Math.max(best, s.vehicle.speed); }
      return best;
    };
    expect(top('sports')).toBeGreaterThan(MAX_SPEED * 1.2);
    expect(top('tank')).toBeLessThanOrEqual(MAX_SPEED * 0.7 + 0.01);
  });

  it('is not in Surprise me or the quest picker list', async () => {
    const { resolveQuest } = await import('../../../src/game/save');
    let x = 0;
    for (let i = 0; i < 200; i++) expect(resolveQuest('surprise', () => (x = (x + 0.0049) % 1))).not.toBe('breakthrough');
  });

  it('knocked out: no coins (zaps pay only when the stage is cleared, so retries can’t farm them)', () => {
    const s = startRun({ ...base, carry: newCarry('taxi') }, createFog(map), 4, 'breakthrough');
    s.quest.breakthrough!.zaps += 10;
    s.quest.over = 'defeated';
    expect(QUESTS.breakthrough.result(s.quest, 100).coins).toBe(0);
    s.quest.over = 'complete';
    expect(QUESTS.breakthrough.result(s.quest, 100).coins).toBe(30 + 10 + 20);
  });
});
