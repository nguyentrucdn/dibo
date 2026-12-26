import { SCIFI_TIERS, TIERS, type Arsenal } from './arsenal';
import { HULL, type BodySize } from './hull';
import type { QuestEnv, QuestState } from './quests/types';
import type { VehicleId } from './vehicles';

/** What you drive at street level. */
export type Ride = VehicleId | 'ifv' | 'mbt' | 'hoverbike' | 'mech' | 'hovertank';
const SCIFI: Partial<Record<string, Ride>> = { car: 'hoverbike', ifv: 'mech', mbt: 'hovertank' };
/** The ride on Survival's ladder (under a Gunship: what it would come down as). */
export function rideOf(a: Pick<Arsenal, 'tier' | 'scifi'>): Ride { const id = TIERS[a.tier]; if (id === 'gunship') return 'mbt'; if (a.scifi[a.tier] && SCIFI_TIERS[id]) return SCIFI[id]!; return id === 'car' ? 'sports' : id; }

/** How big each is drawn in 3D (without its gun), a little smaller so near misses stay misses. (Never quite round: which way it points matters.) */
export const BODY: Record<Ride, BodySize> = {
  scooter: { halfLen: 0.65, r: 0.5 }, hoverbike: { halfLen: 1.15, r: 0.6 }, sports: { halfLen: 1.3, r: 0.95 }, taxi: { halfLen: 1.3, r: 0.95 },
  ambulance: { halfLen: 1.4, r: 1.1 }, icecream: { halfLen: 1.4, r: 1.1 }, truck: { halfLen: 1.4, r: 1.1 }, mech: { halfLen: 0.4, r: 1.1 },
  ifv: { halfLen: 1.5, r: 1.1 }, tank: { halfLen: 1.5, r: 1.1 }, hovertank: { halfLen: 1.5, r: 1.1 }, mbt: { halfLen: 1.7, r: 1.1 },
};
/** Your body for hits: in 3D as big as what you see; on the flat map, and in the air, the same for all. */
export function bodyOf(q: Pick<QuestState, 'kind' | 'arsenal' | 'breakthrough'>, env: Pick<QuestEnv, 'trueSize'>): BodySize {
  const a = q.arsenal; if (!env.trueSize || a?.sky || a?.air.up) return HULL;
  return BODY[a ? rideOf(a) : q.breakthrough ? q.breakthrough.vehicle : q.kind === 'taxi' ? 'taxi' : q.kind === 'fight' ? 'tank' : 'scooter'];
}
