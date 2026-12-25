import type Phaser from 'phaser';
import type { Craft } from '../game/flight';
import { TIERS, type Arsenal } from '../game/arsenal';
import type { VehicleId } from '../game/vehicles';
import { BATTLE_SCOOTER_SVG } from '../render/scooterArt';
import { ARMED } from '../render/armedArt';
import { HULL_SVG, TURRET_SVG, svgDataUri } from '../render/tankArt';
import { COPTER_SVG, HOVERTANK_SVG, MECH_SVG, ROTOR_SVG, IFV_SVG, JET_SVG, STAR_SVG, UFO_SVG } from '../render/vehicleArt';

/** The texture each vehicle is drawn with in the fighting modes (the tank is layered: this is its hull, with the turret on top). Everyday vehicles are armed there. */
export const VEHICLE_TEXTURE: Record<VehicleId, string> = {
  scooter: 'v-scooter', sports: 'v-sports', taxi: 'v-taxi', ambulance: 'v-ambulance', icecream: 'v-icecream', truck: 'v-truck', tank: 'tank-hull',
};
const ART: [string, string, number][] = [
  ['v-scooter', BATTLE_SCOOTER_SVG, 128], ['v-taxi', ARMED.taxi, 128], ['tank-hull', HULL_SVG, 128], ['tank-turret', TURRET_SVG, 64],
  ['v-sports', ARMED.sports, 128], ['v-ambulance', ARMED.ambulance, 128], ['v-icecream', ARMED.icecream, 128], ['v-truck', ARMED.truck, 128],
  ['v-ifv', IFV_SVG, 128], ['v-copter', COPTER_SVG, 128], ['v-rotor', ROTOR_SVG, 128],
  ['v-jet', JET_SVG, 128], ['v-star', STAR_SVG, 128], ['v-ufo', UFO_SVG, 128],
  ['v-hoverbike', ARMED.hoverbike, 128], ['v-mech', MECH_SVG, 128], ['v-hovertank', HOVERTANK_SVG, 128],
];

/** Survival's IFV (the other ladder vehicles reuse the scooter, the sports car and the tank). */
export const IFV_TEXTURE = 'v-ifv';
/** Survival's helicopter (the flight pickup and the Gunship) and its rotor. */
export const COPTER_TEXTURE = 'v-copter', ROTOR_TEXTURE = 'v-rotor';
/** What you fly. */
export const CRAFT_TEXTURE: Record<Craft, string> = { heli: COPTER_TEXTURE, jet: 'v-jet', star: 'v-star', ufo: 'v-ufo' };

const SCIFI_TEXTURE = { car: 'v-hoverbike', ifv: 'v-mech', mbt: 'v-hovertank' } as const;
/** What you're driving on the ground, on the ladder: null for the tank (and under a Gunship), which is put together from parts. */
export function rideTexture(a: Pick<Arsenal, 'tier' | 'scifi'>): string | null {
  const id = TIERS[a.tier];
  if (id === 'scooter') return VEHICLE_TEXTURE.scooter;
  if (id === 'gunship') return null;
  return a.scifi[a.tier] ? SCIFI_TEXTURE[id] : id === 'car' ? VEHICLE_TEXTURE.sports : id === 'ifv' ? IFV_TEXTURE : null;
}

/** Queue every vehicle's art (rasterised at 4× for crisp zoom) that isn't loaded yet; call from preload. */
export function loadVehicleArt(scene: Phaser.Scene) {
  for (const [key, svg, size] of ART) if (!scene.textures.exists(key)) scene.load.svg(key, svgDataUri(svg), { width: size * 4, height: size * 4 });
}
