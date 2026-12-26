import type { EnemyField } from '../enemies';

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
export function heatOf(sec: number, trueSize = false, beyond = HEAT.beyond): Heat {
  const t = Math.max(0, sec - HEAT.calmSec) * (trueSize ? HEAT.in3d : 1), k = Math.min(1, t / HEAT.fullSec), more = Math.min(1, Math.max(0, t / HEAT.fullSec - 1) / 2) * beyond, up = k + more;
  return { fast: 1 + HEAT.fast * up, rate: 1 + HEAT.rate * up, chase: 1 + HEAT.chase * up, hp: Math.min(HEAT.hpMost, Math.floor(t / HEAT.hpEverySec)), leads: k >= HEAT.leadsAt };
}
/** Flight Survival: like Survival, on a clock of its own: an aircraft gets away from most things. */
export const SKY_CLOCK = 2.6, SKY_BEYOND = 1.2;
export const SKY_HP_MOST = 7;
export const skyHeat = (sec: number): Heat => {
  const h = heatOf(sec <= HEAT.calmSec ? sec : HEAT.calmSec + (sec - HEAT.calmSec) * SKY_CLOCK, false, SKY_BEYOND);
  // (Faster and quicker, rather than ever longer to shoot down.)
  return { ...h, hp: Math.min(SKY_HP_MOST, heatOf(sec * 1.8).hp) };
};
/**
 * The other fights in 3D, step by step (the raid's alert and level, Breakthrough's stages): shots that follow you would
 * miss the smaller body otherwise. On the flat map they are as ever.
 */
const STEP = { fast: 0.12, rate: 0.12, chase: 0.2, each: 0.35, most: 6 };
export function stepHeat(step: number, trueSize = false): Omit<Heat, 'hp'> | undefined {
  if (!trueSize) return undefined;
  const k = 1 + STEP.each * (step <= STEP.most ? Math.max(0, step) : STEP.most + (2 * (step - STEP.most)) / (step - STEP.most + 4));
  return { fast: 1 + STEP.fast * k, rate: 1 + STEP.rate * k, chase: 1 + STEP.chase * k, leads: step >= 1 };
}
/** Makes a field's machines, and the monsters after you (`a`), as hot as that. */
export function warm(f: EnemyField, a: { chase?: number }, h: Omit<Heat, 'hp'> | undefined): void {
  if (!h) return;
  f.heat = { fast: h.fast, rate: h.rate }; f.leads = h.leads; a.chase = h.chase;
}
/** How far a raid has come: two for each alert, and its level (up to three more). */
export const raidStep = (r: { alert: number; level: number }): number => 2 * r.alert + Math.min(3, r.level - 1);
