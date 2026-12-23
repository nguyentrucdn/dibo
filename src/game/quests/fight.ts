import { STRINGS } from '../../strings';
import { FIGHT_TIME_SEC, WAVES, startBattle, stepBattle } from '../battle/battle';
import type { QuestDef, QuestState } from './types';

/** Monster mayhem, solo: a one-player battle (src/game/battle) as a quest. Its counters mirror the player's hearts/zaps/weapon. */
export {
  FIGHT_TIME_SEC, HEARTS, FIRE_COOLDOWN_SEC, MUZZLE_M, SAFE_SPAWN_MIN_M, SAFE_SPAWN_MAX_M, WALL_M, CASTLE_MIN_R, CASTLE_MAX_R,
  CHASE_M, MAX_WEAPON, MAX_ITEMS, ITEM_LIFE_SEC, ITEM_MIN_M, ITEM_MAX_M, SHOTS_AT, cooldownFor, MONSTERS, WAVES,
} from '../battle/battle';

const ZAP_COINS = 3, CLEAR_COINS = 50;
const ME = 'me';

export const fight: QuestDef = {
  kind: 'fight',
  noChaos: true,
  start(env, seed) {
    const { battle, starts } = startBattle(env, seed, 'solo', [{ id: ME, name: '', role: 'defender' }]);
    const me = battle.players[0];
    const quest: QuestState = {
      kind: 'fight', stops: [], timeLeftSec: FIGHT_TIME_SEC, totalTimeSec: FIGHT_TIME_SEC, over: false,
      seed: battle.seed, counters: { hearts: me.hearts, zaps: me.zaps, weapon: me.weapon }, fight: battle,
    };
    return { quest, start: starts[ME] };
  },
  onArrive() { return {}; },
  stuck(q) { return (q.fight?.players[0]?.stuckSec ?? 0) > 0; },
  unstick(q) { const me = q.fight?.players[0]; if (me) me.stuckSec = 0; },
  tick(q, dt, env, { pos, heading, fire }) {
    const b = q.fight!, me = b.players[0];
    // The counters are the solo player's own numbers: copy them in, step, copy them back.
    me.hearts = q.counters.hearts; me.zaps = q.counters.zaps; me.weapon = q.counters.weapon;
    stepBattle(b, dt, env, { [me.id]: { pos, heading, fire } }, q.abilities);
    q.counters.hearts = me.hearts; q.counters.zaps = me.zaps; q.counters.weapon = me.weapon;
    if (b.over === 'complete' || b.over === 'overrun' || b.over === 'defeated') q.over = b.over;
  },
  result(q) {
    const zaps = q.counters.zaps, f = q.fight!;
    if (q.over === 'complete') {
      const ratio = q.timeLeftSec / q.totalTimeSec;
      return { success: true, stars: ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1, coins: ZAP_COINS * zaps + CLEAR_COINS, lines: [STRINGS.mapCleared, STRINGS.fightZapped(zaps)] };
    }
    const why = q.over === 'defeated' ? STRINGS.knockedOut : q.over === 'overrun' ? STRINGS.overrun : STRINGS.timesUp;
    return { success: false, stars: 0, coins: ZAP_COINS * zaps, lines: [why, STRINGS.fightWaveReached(f.wave + 1, WAVES.length)] };
  },
  hud(q) {
    return { task: STRINGS.fightWave(q.fight!.wave + 1, WAVES.length), badge: STRINGS.fightBadge(q.counters.zaps, q.counters.hearts, q.counters.weapon) };
  },
};
