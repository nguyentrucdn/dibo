import type Phaser from 'phaser';
import type { Craft } from '../game/flight';
import { TIERS, type Arsenal } from '../game/arsenal';
import type { VehicleId } from '../game/vehicles';
import { SCOOTER_SVG } from '../render/scooterArt';
import { TAXI_SVG } from '../render/taxiArt';
import { HULL_SVG, TURRET_SVG, svgDataUri } from '../render/tankArt';
import { AMBULANCE_SVG, COPTER_SVG, HOVERBIKE_SVG, HOVERTANK_SVG, MECH_SVG, ROTOR_SVG, ICECREAM_SVG, IFV_SVG, JET_SVG, SPORTS_SVG, STAR_SVG, TRUCK_SVG, UFO_SVG } from '../render/vehicleArt';

/** The texture each vehicle is drawn with (the tank is layered: this is its hull, with the turret on top). */
export const VEHICLE_TEXTURE: Record<VehicleId, string> = {
  scooter: 'scooter', sports: 'v-sports', taxi: 'taxi', ambulance: 'v-ambulance', icecream: 'v-icecream', truck: 'v-truck', tank: 'tank-hull',
};
const ART: [string, string, number][] = [
  ['scooter', SCOOTER_SVG, 128], ['taxi', TAXI_SVG, 128], ['tank-hull', HULL_SVG, 128], ['tank-turret', TURRET_SVG, 64],
  ['v-sports', SPORTS_SVG, 128], ['v-ambulance', AMBULANCE_SVG, 128], ['v-icecream', ICECREAM_SVG, 128], ['v-truck', TRUCK_SVG, 128],
  ['v-ifv', IFV_SVG, 128], ['v-copter', COPTER_SVG, 128], ['v-rotor', ROTOR_SVG, 128],
  ['v-jet', JET_SVG, 128], ['v-star', STAR_SVG, 128], ['v-ufo', UFO_SVG, 128],
  ['v-hoverbike', HOVERBIKE_SVG, 128], ['v-mech', MECH_SVG, 128], ['v-hovertank', HOVERTANK_SVG, 128],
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
