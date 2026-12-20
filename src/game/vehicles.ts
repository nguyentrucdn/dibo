/**
 * The vehicles you can pick for Breakthrough, each with its own strengths and weaknesses: speed and grip (multiplied
 * into the driving model), hearts, gun power and fire rate, and a special trick.
 */
export type VehicleId = 'scooter' | 'sports' | 'taxi' | 'ambulance' | 'icecream' | 'truck' | 'tank';
export const VEHICLE_IDS: VehicleId[] = ['scooter', 'sports', 'taxi', 'ambulance', 'icecream', 'truck', 'tank'];

export type VehicleDef = {
  speed: number; grip: number; hearts: number;
  /** Damage per goo blob, and the fire cooldown multiplier (lower = faster). */
  power: number; fireMul: number;
  /** Drives over monsters up to this tier (0 = none) when going faster than CRUSH_SPEED. */
  crushTier: number;
  /** Ambulance: heals a heart this often (0 = never). */
  healEverySec: number;
  /** Ice-cream van: shots freeze what they hit. */
  freeze: boolean;
};
const V = (speed: number, grip: number, hearts: number, o: Partial<VehicleDef> = {}): VehicleDef =>
  ({ speed, grip, hearts, power: 1, fireMul: 1, crushTier: 0, healEverySec: 0, freeze: false, ...o });
export const VEHICLES: Record<VehicleId, VehicleDef> = {
  scooter: V(1.25, 1.15, 3, { fireMul: 0.8 }),
  sports: V(1.45, 1.2, 2, { fireMul: 0.8 }),
  taxi: V(1, 1, 5),
  ambulance: V(0.95, 1, 4, { healEverySec: 25 }),
  icecream: V(0.9, 1, 5, { freeze: true }),
  truck: V(0.95, 0.95, 6, { crushTier: 2 }),
  tank: V(0.7, 0.9, 8, { power: 2, fireMul: 1.6, crushTier: 1 }),
};
/** Driving over a monster only flattens it at more than this speed (m/s). */
export const CRUSH_SPEED = 4;
export const crushes = (id: VehicleId, tier: number, speed: number) => VEHICLES[id].crushTier >= tier && Math.abs(speed) > CRUSH_SPEED;
