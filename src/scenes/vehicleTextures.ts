import type Phaser from 'phaser';
import type { VehicleId } from '../game/vehicles';
import { SCOOTER_SVG } from '../render/scooterArt';
import { TAXI_SVG } from '../render/taxiArt';
import { HULL_SVG, TURRET_SVG, svgDataUri } from '../render/tankArt';
import { AMBULANCE_SVG, ICECREAM_SVG, SPORTS_SVG, TRUCK_SVG } from '../render/vehicleArt';

/** The texture each vehicle is drawn with (the tank is layered: this is its hull, with the turret on top). */
export const VEHICLE_TEXTURE: Record<VehicleId, string> = {
  scooter: 'scooter', sports: 'v-sports', taxi: 'taxi', ambulance: 'v-ambulance', icecream: 'v-icecream', truck: 'v-truck', tank: 'tank-hull',
};
const ART: [string, string, number][] = [
  ['scooter', SCOOTER_SVG, 128], ['taxi', TAXI_SVG, 128], ['tank-hull', HULL_SVG, 128], ['tank-turret', TURRET_SVG, 64],
  ['v-sports', SPORTS_SVG, 128], ['v-ambulance', AMBULANCE_SVG, 128], ['v-icecream', ICECREAM_SVG, 128], ['v-truck', TRUCK_SVG, 128],
];

/** Queue every vehicle's art (rasterised at 4× for crisp zoom) that isn't loaded yet; call from preload. */
export function loadVehicleArt(scene: Phaser.Scene) {
  for (const [key, svg, size] of ART) if (!scene.textures.exists(key)) scene.load.svg(key, svgDataUri(svg), { width: size * 4, height: size * 4 });
}
