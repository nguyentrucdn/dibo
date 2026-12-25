/**
 * Hand-drawn cartoon tank (SVG, top-down, facing +x) in three layers so the barrels can recoil and
 * multiply with the blaster level. Art is drawn at PX_PER_UNIT px per vehicle unit (the vehicle
 * container then scales units to metres).
 */
export const PX_PER_UNIT = 20;
/** How many metres a vehicle unit is drawn as: every vehicle is about 10 m long on the map, easy to see (what can be hit is a little smaller, game/hull). */
export const VEHICLE_SCALE = 1.7;
/** Flames, dust, shields and such were placed on vehicles drawn at 2.2: their distances from the middle shrink with them. */
export const FIT = VEHICLE_SCALE / 2.2;
/** Turret centre, in vehicle units ahead of the tank's centre. */
export const TURRET_X = -0.2;
/** Barrel art: the pivot is its left edge (under the turret), the muzzle tip BARREL_TIP_PX to the right. */
export const BARREL_TIP_PX = 59;
/** How far ahead of the tank's centre the muzzle tip sits, in vehicle units. */
export const TANK_MUZZLE_UNITS = TURRET_X + BARREL_TIP_PX / PX_PER_UNIT;

const links = (y: number) =>
  Array.from({ length: 10 }, (_, i) => `<rect x="${23 + i * 8}" y="${y}" width="3.5" height="14" rx="1" fill="#6f6f6f"/>`).join('');

export const HULL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>' +
  '<linearGradient id="hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fdc86"/><stop offset="0.5" stop-color="#62a64f"/><stop offset="1" stop-color="#3d7631"/></linearGradient>' +
  '<linearGradient id="trk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#555"/><stop offset="1" stop-color="#262626"/></linearGradient>' +
  '</defs>' +
  '<rect x="24" y="38" width="86" height="66" rx="16" fill="#000" opacity="0.22"/>' +
  // Tracks with tread links and rounded ends.
  `<rect x="17" y="29" width="88" height="19" rx="9.5" fill="url(#trk)" stroke="#161616" stroke-width="3"/>${links(31.5)}` +
  `<rect x="17" y="80" width="88" height="19" rx="9.5" fill="url(#trk)" stroke="#161616" stroke-width="3"/>${links(82.5)}` +
  // Hull with a lighter front plate, a shine stripe, an engine grille and a little toolbox.
  '<rect x="23" y="42" width="78" height="44" rx="11" fill="url(#hull)" stroke="#24481c" stroke-width="4"/>' +
  '<rect x="86" y="46" width="12" height="36" rx="5" fill="#b4e69e" opacity="0.85"/>' +
  '<rect x="30" y="45" width="54" height="4" rx="2" fill="#fff" opacity="0.35"/>' +
  '<path d="M30 54 v20 M35 54 v20 M40 54 v20" stroke="#24481c" stroke-width="2.5" stroke-linecap="round"/>' +
  '<rect x="44" y="77" width="16" height="6" rx="2" fill="#8d6e63" stroke="#4e342e" stroke-width="1.5"/>' +
  // Headlights.
  '<circle cx="98" cy="49" r="3.8" fill="#fff59d" stroke="#8a6d00" stroke-width="1.5"/><circle cx="98" cy="79" r="3.8" fill="#fff59d" stroke="#8a6d00" stroke-width="1.5"/>' +
  '<circle cx="97" cy="48" r="1.3" fill="#fff"/><circle cx="97" cy="78" r="1.3" fill="#fff"/>' +
  '</svg>';

export const TURRET_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><defs>' +
  '<radialGradient id="t" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#c8f0b4"/><stop offset="0.5" stop-color="#72b85d"/><stop offset="1" stop-color="#3d7631"/></radialGradient>' +
  '</defs>' +
  '<circle cx="34" cy="35" r="21" fill="#000" opacity="0.25"/>' +
  '<rect x="7" y="22" width="16" height="20" rx="6" fill="#5c9b4a" stroke="#24481c" stroke-width="3"/>' +
  '<circle cx="32" cy="32" r="20" fill="url(#t)" stroke="#24481c" stroke-width="3.5"/>' +
  '<ellipse cx="25" cy="22" rx="8" ry="4.5" transform="rotate(-25 25 22)" fill="#fff" opacity="0.55"/>' +
  // Hatch, a gold star and a radio antenna with an orange pennant.
  '<circle cx="26" cy="33" r="7.5" fill="#86c873" stroke="#24481c" stroke-width="2.5"/><rect x="23" y="31.5" width="6" height="3" rx="1.5" fill="#24481c"/>' +
  '<path d="M41 27 l1.8 3.7 4 .6 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.6 Z" fill="#ffd600" stroke="#a66b00" stroke-width="1.2" stroke-linejoin="round"/>' +
  '<path d="M14 22 L4 6" stroke="#333" stroke-width="1.6" stroke-linecap="round"/><path d="M4 6 L14 4 L7 11 Z" fill="#ff7a1a" stroke="#a84400" stroke-width="1"/>' +
  '</svg>';

export const BARREL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 16" width="62" height="16"><defs>' +
  '<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a6e08f"/><stop offset="1" stop-color="#3f7a33"/></linearGradient>' +
  '</defs>' +
  '<rect x="0" y="4" width="52" height="8" rx="3" fill="url(#b)" stroke="#24481c" stroke-width="2"/>' +
  '<rect x="30" y="3" width="5" height="10" rx="1.5" fill="#5c9b4a" stroke="#24481c" stroke-width="1.5"/>' +
  '<rect x="48" y="2" width="11" height="12" rx="3" fill="#4c8a3c" stroke="#1f3d18" stroke-width="2"/>' +
  '<rect x="50" y="3.5" width="7" height="2" rx="1" fill="#fff" opacity="0.4"/>' +
  '</svg>';

/** Barrels side by side across the turret for a blaster that fires `n` blobs at once. */
export function barrelOffsets(n: number): number[] {
  if (n <= 1) return [0];
  if (n === 2) return [-0.28, 0.28];
  return [-0.45, 0, 0.45];
}

/** Recoil: kick back on firing, then ease home. */
export const RECOIL_UNITS = 0.35, RECOIL_SEC = 0.12;
export const recoilAt = (sinceFireSec: number) => (sinceFireSec >= RECOIL_SEC ? 0 : RECOIL_UNITS * (1 - sinceFireSec / RECOIL_SEC));

export const svgDataUri = (svg: string) => `data:image/svg+xml;base64,${btoa(svg)}`;
