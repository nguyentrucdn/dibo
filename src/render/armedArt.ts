import type { VehicleId } from '../game/vehicles';
import { TAXI_SVG } from './taxiArt';
import { AMBULANCE_SVG, HOVERBIKE_SVG, ICECREAM_SVG, SPORTS_SVG, TRUCK_SVG } from './vehicleArt';

/**
 * Everyday vehicles as they turn up in the fighting modes: the same drawing with guns, armour and a ram bolted on top,
 * so each is still easy to know (the taxi's sign, the ambulance's cross, the van's cone).
 */
const DEFS = '<defs><linearGradient id="gunmetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#90a4ae"/><stop offset="0.5" stop-color="#4c626d"/><stop offset="1" stop-color="#263238"/></linearGradient></defs>';
const both = (f: (up: number) => string) => f(-1) + f(1);
const INK = '#11171a', RED = '#ff1744';
/** A gun on each side, `off` px from the middle: its housing from `x`, a barrel to `tip`, a red muzzle. */
const guns = (off: number, x: number, tip: number) => both(up => { const y = 64 + up * off; return `<rect x="${x + 22}" y="${y - 3.5}" width="${tip - x - 24}" height="7" rx="2" fill="url(#gunmetal)" stroke="${INK}" stroke-width="2"/>` +
  `<rect x="${x}" y="${y - 6}" width="26" height="12" rx="3" fill="url(#gunmetal)" stroke="${INK}" stroke-width="2.5"/><path d="M${x + 5} ${y - 2.5} H${x + 20}" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.45"/>` +
  `<rect x="${tip - 9}" y="${y - 5}" width="8" height="10" rx="2" fill="#263238" stroke="${INK}" stroke-width="2"/><rect x="${tip - 3}" y="${y - 2}" width="4" height="4" rx="1" fill="${RED}"/>`; });
/** Riveted plates along both sides, from `x` to `to`. */
const plates = (off: number, x: number, to: number) => both(up => { const y = 64 + up * off, n = Math.floor((to - x) / 20); return `<rect x="${x}" y="${y - 5}" width="${to - x}" height="10" rx="2" fill="url(#gunmetal)" stroke="${INK}" stroke-width="2.5"/>` +
  Array.from({ length: n + 1 }, (_, i) => `<circle cx="${x + 5 + (i * (to - x - 10)) / n}" cy="${y}" r="1.7" fill="#cfd8dc" stroke="${INK}" stroke-width="0.8"/>`).join(''); });
/** A ram on the nose at `x`: a steel bar as wide as `half` each way, with teeth. */
const ram = (x: number, half: number) => [-0.62, 0, 0.62].map(k => `<path d="M${x + 5} ${64 + k * half - 6} L${x + 15} ${64 + k * half} L${x + 5} ${64 + k * half + 6} Z" fill="#cfd8dc" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`).join('') +
  `<rect x="${x}" y="${64 - half}" width="8" height="${half * 2}" rx="3" fill="url(#gunmetal)" stroke="${INK}" stroke-width="2.5"/>`;
/** Bars over the windscreen between `x` and `to`. */
const bars = (x: number, to: number, half: number) => [-0.55, 0, 0.55].map(k => `<path d="M${x} ${64 + k * half} H${to}" stroke="#37474f" stroke-width="3" stroke-linecap="round"/>`).join('');
const arm = (svg: string, kit: string) => svg.replace('</svg>', `${DEFS}${kit}</svg>`);

export const ARMED: Record<Exclude<VehicleId, 'scooter' | 'tank'> | 'hoverbike', string> = {
  sports: arm(SPORTS_SVG, plates(23, 28, 66) + bars(72, 87, 15) + guns(29, 54, 122) + ram(111, 14)),
  taxi: arm(TAXI_SVG, plates(26, 24, 74) + bars(81, 91, 14) + guns(32, 56, 124) + ram(108, 18)),
  ambulance: arm(AMBULANCE_SVG, plates(28, 16, 70) + bars(97, 109, 16) + guns(34, 56, 124) + ram(109, 20)),
  icecream: arm(ICECREAM_SVG, plates(28, 16, 70) + bars(97, 109, 16) + guns(34, 56, 124) + ram(109, 20)),
  truck: arm(TRUCK_SVG, bars(86, 99, 17) + guns(23, 46, 122) + ram(111, 15)),
  hoverbike: arm(HOVERBIKE_SVG, guns(20, 56, 116)),
};
