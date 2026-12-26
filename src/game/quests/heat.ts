/**
 * Survival's heat: how much more dangerous everything is, the longer you last. The first moments are left alone; then it
 * climbs, and never quite stops. In 3D (a smaller body to hit, see game/ride.ts) it climbs faster.
 */
export type Heat = {
  /** Times the usual: how fast shots fly, how often machines fire, how fast monsters chase you. */ fast: number; rate: number; chase: number;
  /** Extra hit points for new machines and monsters. */ hp: number;
  /** Machines aim where you'll be, not where you are. */ leads: boolean;
};
export const HEAT = { calmSec: 30, fullSec: 260, in3d: 2.4, leadsAt: 0.2, fast: 0.5, rate: 0.6, chase: 0.8, hpEverySec: 60, hpMost: 10, beyond: 0.35 };
export function heatOf(sec: number, trueSize = false): Heat {
  const t = Math.max(0, sec - HEAT.calmSec) * (trueSize ? HEAT.in3d : 1), k = Math.min(1, t / HEAT.fullSec), more = Math.min(1, Math.max(0, t / HEAT.fullSec - 1) / 2) * HEAT.beyond, up = k + more;
  return { fast: 1 + HEAT.fast * up, rate: 1 + HEAT.rate * up, chase: 1 + HEAT.chase * up, hp: Math.min(HEAT.hpMost, Math.floor(t / HEAT.hpEverySec)), leads: k >= HEAT.leadsAt };
}
