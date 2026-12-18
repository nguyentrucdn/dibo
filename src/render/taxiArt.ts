import type { RiderKind } from '../game/quests/types';

/**
 * Hand-drawn cartoon taxi (SVG, top-down, facing +x, 128×128 at the tank's 20 px per vehicle unit) and
 * the three passenger faces shown over a waiting fare (64×64, upright).
 */
const checker = (y: number) =>
  Array.from({ length: 11 }, (_, i) => `<rect x="${22 + i * 8}" y="${y}" width="4" height="4" fill="#111"/><rect x="${26 + i * 8}" y="${y}" width="4" height="4" fill="#fff"/>`).join('');

export const TAXI_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>' +
  '<linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe36e"/><stop offset="0.5" stop-color="#ffc400"/><stop offset="1" stop-color="#d99a00"/></linearGradient>' +
  '<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fd3ff"/><stop offset="1" stop-color="#2f6fa8"/></linearGradient>' +
  '</defs>' +
  '<rect x="18" y="42" width="100" height="54" rx="16" fill="#000" opacity="0.22"/>' +
  // Wheels peeking out at the sides.
  '<rect x="26" y="32" width="18" height="10" rx="4" fill="#2b2b2b"/><rect x="84" y="32" width="18" height="10" rx="4" fill="#2b2b2b"/>' +
  '<rect x="26" y="86" width="18" height="10" rx="4" fill="#2b2b2b"/><rect x="84" y="86" width="18" height="10" rx="4" fill="#2b2b2b"/>' +
  // Body, checker stripes along both sides, and a shine.
  '<rect x="14" y="38" width="100" height="52" rx="15" fill="url(#body)" stroke="#6b4a00" stroke-width="4"/>' +
  checker(41) + checker(83) +
  '<rect x="24" y="48" width="70" height="3.5" rx="1.75" fill="#fff" opacity="0.45"/>' +
  // Windows: windscreen at the front, rear window, side glass.
  '<path d="M80 47 L92 51 L92 77 L80 81 Z" fill="url(#glass)" stroke="#3b2a00" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<path d="M36 49 L28 52 L28 76 L36 79 Z" fill="url(#glass)" stroke="#3b2a00" stroke-width="2.5" stroke-linejoin="round"/>' +
  // Roof with the TAXI sign.
  '<rect x="38" y="48" width="42" height="32" rx="8" fill="#ffd54a" stroke="#8a6200" stroke-width="2.5"/>' +
  '<rect x="46" y="57" width="26" height="14" rx="3" fill="#fff" stroke="#111" stroke-width="2"/>' +
  '<text x="59" y="67.5" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="bold" text-anchor="middle" fill="#111">TAXI</text>' +
  // Mirrors, headlights, tail lights.
  '<rect x="76" y="34" width="6" height="5" rx="2" fill="#ffc400" stroke="#6b4a00" stroke-width="1.5"/><rect x="76" y="89" width="6" height="5" rx="2" fill="#ffc400" stroke="#6b4a00" stroke-width="1.5"/>' +
  '<circle cx="110" cy="47" r="4" fill="#fffde7" stroke="#8a6d00" stroke-width="1.5"/><circle cx="110" cy="81" r="4" fill="#fffde7" stroke="#8a6d00" stroke-width="1.5"/>' +
  '<rect x="14.5" y="44" width="4" height="8" rx="2" fill="#e53935"/><rect x="14.5" y="76" width="4" height="8" rx="2" fill="#e53935"/>' +
  '</svg>';

const head = (fill: string) =>
  `<circle cx="32" cy="36" r="22" fill="${fill}" stroke="#5d4037" stroke-width="3"/><ellipse cx="25" cy="27" rx="6" ry="3.5" transform="rotate(-25 25 27)" fill="#fff" opacity="0.5"/>`;
const svg64 = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${body}</svg>`;

export const RIDER_SVG: Record<RiderKind, string> = {
  // In a hurry: worried brows, an "oh no" mouth, a sweat drop and a little clock.
  hurry: svg64(
    head('#ffcc99') +
      '<path d="M20 30 L28 27 M44 30 L36 27" stroke="#3e2723" stroke-width="2.5" stroke-linecap="round"/>' +
      '<circle cx="25" cy="35" r="3" fill="#3e2723"/><circle cx="39" cy="35" r="3" fill="#3e2723"/>' +
      '<ellipse cx="32" cy="47" rx="4" ry="5" fill="#6d2b2b"/>' +
      '<path d="M50 22 q4 7 0 10 q-4 -3 0 -10 Z" fill="#4fc3f7" stroke="#0277bd" stroke-width="1.2"/>' +
      '<circle cx="52" cy="10" r="8" fill="#fff" stroke="#e53935" stroke-width="2.5"/><path d="M52 10 V5 M52 10 L56 12" stroke="#222" stroke-width="1.8" stroke-linecap="round"/>',
  ),
  // Carsick: green cheeks, swirly eyes, a wobbly mouth.
  carsick: svg64(
    head('#c5e1a5') +
      '<path d="M25 35 m-4 0 a4 4 0 1 1 4 4 a2.5 2.5 0 1 1 -2 -3" fill="none" stroke="#33691e" stroke-width="2"/>' +
      '<path d="M39 35 m-4 0 a4 4 0 1 1 4 4 a2.5 2.5 0 1 1 -2 -3" fill="none" stroke="#33691e" stroke-width="2"/>' +
      '<path d="M23 48 q3 -3 6 0 t6 0 t6 0" fill="none" stroke="#33691e" stroke-width="2.5" stroke-linecap="round"/>' +
      '<ellipse cx="19" cy="42" rx="4" ry="2.5" fill="#8bc34a" opacity="0.7"/><ellipse cx="45" cy="42" rx="4" ry="2.5" fill="#8bc34a" opacity="0.7"/>',
  ),
  // Party fan: a party hat, happy closed eyes and a big grin.
  party: svg64(
    head('#ffcc99') +
      '<path d="M22 18 L32 0 L42 18 Z" fill="#ab47bc" stroke="#4a148c" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M26 11 L38 11 M24 15 L40 15" stroke="#ffeb3b" stroke-width="2"/><circle cx="32" cy="2" r="3" fill="#ffeb3b" stroke="#f57f17" stroke-width="1.2"/>' +
      '<path d="M21 35 q4 -5 8 0 M35 35 q4 -5 8 0" fill="none" stroke="#3e2723" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M22 43 Q32 56 42 43 Z" fill="#6d2b2b" stroke="#3e2723" stroke-width="2" stroke-linejoin="round"/><path d="M26 44 H38" stroke="#fff" stroke-width="2"/>' +
      '<ellipse cx="19" cy="42" rx="4" ry="2.5" fill="#ff6f91" opacity="0.5"/><ellipse cx="45" cy="42" rx="4" ry="2.5" fill="#ff6f91" opacity="0.5"/>',
  ),
};

export const riderTexture = (k: RiderKind) => `rider-${k}`;
