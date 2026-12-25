import { SKY_RIDES } from '../arsenal';
import { STRINGS } from '../../strings';
import { startSurvival, survival } from './survival';
import { stepSkyMonsters } from '../skyMonsters';
import type { QuestDef } from './types';

const START_SHOOTERS = 3;

/**
 * Flight Survival: Survival in the air, drawn in 3D (scenes/SkyScene). The rules, enemies, items and score are Survival's,
 * but its ladder is of aircraft: from a helicopter up to a spaceship (arsenal's SKY_RIDES), never touching the ground.
 */
export const sky: QuestDef = {
  ...survival,
  kind: 'sky',
  start(env, seed) {
    const r = startSurvival(env, seed, START_SHOOTERS), a = r.quest.arsenal!;
    r.quest.kind = 'sky';
    a.sky = true;
    a.hearts = r.quest.counters.hearts = SKY_RIDES[0][0].hearts;
    a.air.up = true;
    return r;
  },
  tick(q, dt, env, ctx) {
    // They only aim ahead of you once you're in something fast.
    q.enemies!.leads = q.arsenal!.tier > 0;
    survival.tick!(q, dt, env, ctx);
    if (!q.over) stepSkyMonsters(q.arsenal!.monsters, q.enemies!, dt, ctx);
  },
  hud(q) {
    const h = survival.hud(q);
    return { ...h, task: h.task === STRINGS.survivalTask ? STRINGS.skyTask : h.task };
  },
};
