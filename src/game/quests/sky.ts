import { SCIFI_TIERS, TIERS } from '../arsenal';
import { STRINGS } from '../../strings';
import { startSurvival, survival } from './survival';
import type { QuestDef } from './types';

/**
 * 3D Survival: Survival from the cockpit of a Starfighter, drawn in 3D (scenes/SkyScene). The rules, enemies, items and
 * score are Survival's; you fly all the way, with one set of hearts and no other ride to go up or drop back to.
 */
export const sky: QuestDef = {
  ...survival,
  kind: 'sky',
  start(env, seed) {
    const r = startSurvival(env, seed, 6), a = r.quest.arsenal!;
    r.quest.kind = 'sky';
    a.only = true; r.quest.enemies!.leads = true;
    a.tier = TIERS.indexOf('gunship'); a.scifi = TIERS.map((_, i) => i === a.tier);
    a.hearts = r.quest.counters.hearts = SCIFI_TIERS.gunship!.hearts;
    a.air.up = true;
    return r;
  },
  hud(q) {
    const h = survival.hud(q);
    return { ...h, task: h.task === STRINGS.survivalTask ? STRINGS.skyTask : h.task, badge: '♥'.repeat(Math.max(0, q.counters.hearts)) };
  },
};
