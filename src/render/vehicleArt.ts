/**
 * Cartoon art for the Breakthrough vehicles that don't already have it (SVG, top-down, facing +x, 128×128 at the
 * tank's 20 px per vehicle unit, in the taxi's style).
 */
const open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>';
const glass = '<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fd3ff"/><stop offset="1" stop-color="#2f6fa8"/></linearGradient>';
const grad = (id: string, a: string, b: string, c: string) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="0.5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const wheels = (x1: number, x2: number, yTop: number, yBot: number, w = 18, h = 10) =>
  [x1, x2].map(x => `<rect x="${x}" y="${yTop}" width="${w}" height="${h}" rx="4" fill="#2b2b2b"/><rect x="${x}" y="${yBot}" width="${w}" height="${h}" rx="4" fill="#2b2b2b"/>`).join('');
const lights = (front: number, y1: number, y2: number, back: number) =>
  `<circle cx="${front}" cy="${y1}" r="4" fill="#fffde7" stroke="#8a6d00" stroke-width="1.5"/><circle cx="${front}" cy="${y2}" r="4" fill="#fffde7" stroke="#8a6d00" stroke-width="1.5"/>` +
  `<rect x="${back}" y="${y1 - 4}" width="4" height="8" rx="2" fill="#e53935"/><rect x="${back}" y="${y2 - 4}" width="4" height="8" rx="2" fill="#e53935"/>`;

/** Low red sports car with a white racing stripe and a spoiler. */
export const SPORTS_SVG = open + grad('body', '#ff8a80', '#e53935', '#a3171a') + glass + '</defs>' +
  '<rect x="14" y="44" width="104" height="44" rx="18" fill="#000" opacity="0.22"/>' + wheels(26, 84, 34, 86) +
  '<path d="M12 50 Q12 40 26 40 L96 42 Q118 46 120 64 Q118 82 96 86 L26 88 Q12 88 12 78 Z" fill="url(#body)" stroke="#5c0a0e" stroke-width="4" stroke-linejoin="round"/>' +
  '<rect x="16" y="59" width="100" height="10" fill="#fff" opacity="0.9"/>' +
  '<path d="M70 46 L88 50 L88 78 L70 82 Q64 64 70 46 Z" fill="url(#glass)" stroke="#3b0a0a" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<path d="M44 48 L36 52 L36 76 L44 80 Z" fill="url(#glass)" stroke="#3b0a0a" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<rect x="6" y="40" width="8" height="48" rx="3" fill="#212121"/>' + lights(114, 52, 76, 12) + '</svg>';

/** White ambulance with a red cross and blue lights on the roof. */
export const AMBULANCE_SVG = open + grad('body', '#ffffff', '#f1f1f1', '#cfd8dc') + glass + '</defs>' +
  '<rect x="10" y="40" width="108" height="56" rx="12" fill="#000" opacity="0.22"/>' + wheels(22, 84, 30, 88) +
  '<rect x="8" y="36" width="106" height="56" rx="12" fill="url(#body)" stroke="#455a64" stroke-width="4"/>' +
  '<rect x="8" y="58" width="106" height="8" fill="#e53935" opacity="0.85"/>' +
  '<path d="M96 42 L110 48 L110 80 L96 86 Z" fill="url(#glass)" stroke="#263238" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<rect x="34" y="46" width="34" height="36" rx="6" fill="#fff" stroke="#b0bec5" stroke-width="2"/>' +
  '<path d="M46 52 h10 v8 h8 v10 h-8 v8 h-10 v-8 h-8 v-10 h8 Z" fill="#e53935"/>' +
  '<rect x="78" y="46" width="10" height="14" rx="3" fill="#2196f3" stroke="#0d47a1" stroke-width="1.5"/><rect x="78" y="68" width="10" height="14" rx="3" fill="#f44336" stroke="#b71c1c" stroke-width="1.5"/>' +
  lights(112, 46, 82, 8) + '</svg>';

/** Pastel ice-cream van with a big cone on the roof. */
export const ICECREAM_SVG = open + grad('body', '#fce4ec', '#f8bbd0', '#ec8fb0') + glass + '</defs>' +
  '<rect x="10" y="40" width="108" height="56" rx="14" fill="#000" opacity="0.22"/>' + wheels(22, 84, 30, 88) +
  '<rect x="8" y="36" width="106" height="56" rx="14" fill="url(#body)" stroke="#880e4f" stroke-width="4"/>' +
  [16, 30, 44, 58, 72].map((x, i) => `<path d="M${x} 36 q7 8 14 0" fill="${['#80deea', '#fff59d', '#a5d6a7', '#ffab91', '#ce93d8'][i]}" stroke="#880e4f" stroke-width="2"/>`).join('') +
  '<path d="M96 42 L110 48 L110 80 L96 86 Z" fill="url(#glass)" stroke="#4a148c" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<path d="M40 64 L70 52 L70 76 Z" fill="#e0a35b" stroke="#7a4a12" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<path d="M48 61 L66 55 M48 67 L66 73" stroke="#7a4a12" stroke-width="1.5"/>' +
  '<circle cx="74" cy="64" r="11" fill="#fff8e1" stroke="#880e4f" stroke-width="2.5"/><circle cx="78" cy="58" r="3" fill="#e91e63"/>' +
  lights(112, 46, 82, 8) + '</svg>';

/** Chunky monster truck: big knobbly tyres sticking out, a raised green body and a roll bar. */
export const TRUCK_SVG = open + grad('body', '#b9f6ca', '#43a047', '#1b5e20') + glass + '</defs>' +
  '<rect x="8" y="30" width="112" height="70" rx="14" fill="#000" opacity="0.22"/>' +
  [[14, 12], [78, 12], [14, 92], [78, 92]].map(([x, y]) =>
    `<rect x="${x}" y="${y}" width="34" height="24" rx="8" fill="#212121"/>` +
    [0, 1, 2, 3].map(k => `<rect x="${x + 3 + k * 8}" y="${y}" width="4" height="24" fill="#424242"/>`).join('')).join('') +
  '<rect x="10" y="34" width="108" height="60" rx="14" fill="url(#body)" stroke="#0b3d12" stroke-width="4"/>' +
  '<path d="M84 42 L100 46 L100 82 L84 86 Z" fill="url(#glass)" stroke="#0b3d12" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<rect x="44" y="40" width="6" height="48" rx="3" fill="#cfd8dc" stroke="#37474f" stroke-width="1.5"/>' +
  '<path d="M18 50 L36 50 M18 64 L36 64 M18 78 L36 78" stroke="#ffeb3b" stroke-width="4" stroke-linecap="round"/>' +
  lights(114, 46, 82, 10) + '</svg>';

/** Survival's IFV: a long six-wheeled armoured body, sloped nose, hatches, and a small turret with an autocannon. */
export const IFV_SVG = open + grad('body', '#c5cf9a', '#7d8a4e', '#4b5530') + grad('tur', '#a9b37c', '#68743f', '#3e4726') + '</defs>' +
  '<rect x="8" y="34" width="112" height="64" rx="10" fill="#000" opacity="0.22"/>' +
  [18, 50, 82].map(x => `<rect x="${x}" y="24" width="22" height="12" rx="5" fill="#2b2b2b"/><rect x="${x}" y="92" width="22" height="12" rx="5" fill="#2b2b2b"/>`).join('') +
  '<path d="M8 36 L98 36 L120 50 L120 78 L98 92 L8 92 Z" fill="url(#body)" stroke="#2c3319" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M98 40 L114 51 L114 77 L98 88 Z" fill="#5f6b38" stroke="#2c3319" stroke-width="2" stroke-linejoin="round"/>' +
  '<rect x="104" y="57" width="8" height="14" rx="2" fill="#2f6fa8" stroke="#1b2a3a" stroke-width="1.5"/>' +
  '<rect x="14" y="42" width="18" height="14" rx="3" fill="#6b7741" stroke="#2c3319" stroke-width="2"/><rect x="14" y="72" width="18" height="14" rx="3" fill="#6b7741" stroke="#2c3319" stroke-width="2"/>' +
  '<path d="M12 64 L30 64" stroke="#2c3319" stroke-width="2" stroke-dasharray="3 3"/>' +
  '<rect x="66" y="61" width="46" height="6" rx="2" fill="#333" stroke="#111" stroke-width="1.5"/>' +
  '<rect x="44" y="48" width="30" height="32" rx="8" fill="url(#tur)" stroke="#2c3319" stroke-width="3"/>' +
  '<circle cx="54" cy="58" r="4" fill="#4b5530" stroke="#2c3319" stroke-width="1.5"/>' +
  '<circle cx="114" cy="44" r="3" fill="#fffde7" stroke="#8a6d00" stroke-width="1.2"/><circle cx="114" cy="84" r="3" fill="#fffde7" stroke="#8a6d00" stroke-width="1.2"/>' +
  '</svg>';

/** Your helicopter: a round orange-and-white rescue chopper, clearly not the enemy's; its rotor spins on its own. */
export const COPTER_SVG = open + grad('body', '#ffcc80', '#ff7a1a', '#b84a00') + glass + '</defs>' +
  '<path d="M48 58 L10 60 L10 68 L48 70 Z" fill="#fff" stroke="#7a3200" stroke-width="3" stroke-linejoin="round"/><rect x="6" y="46" width="9" height="36" rx="4" fill="#ff7a1a" stroke="#7a3200" stroke-width="3"/>' +
  '<path d="M46 32 L88 32 M46 96 L88 96" stroke="#455a64" stroke-width="6" stroke-linecap="round"/><path d="M58 32 L58 96 M78 32 L78 96" stroke="#455a64" stroke-width="5"/>' +
  '<ellipse cx="74" cy="64" rx="40" ry="26" fill="url(#body)" stroke="#7a3200" stroke-width="4"/>' +
  '<path d="M42 50 Q36 64 42 78 L58 86 Q50 64 58 42 Z" fill="#fff" opacity="0.95"/>' +
  '<path d="M88 45 Q112 50 112 64 Q112 78 88 83 Q95 64 88 45 Z" fill="url(#glass)" stroke="#263238" stroke-width="3" stroke-linejoin="round"/>' +
  '<rect x="92" y="24" width="18" height="7" rx="3" fill="#37474f"/><rect x="92" y="97" width="18" height="7" rx="3" fill="#37474f"/><circle cx="68" cy="64" r="8" fill="#37474f" stroke="#14191c" stroke-width="2.5"/></svg>';
export const ROTOR_SVG = open + '</defs>' +
  [0, 90].map(a => `<rect x="4" y="60" width="120" height="8" rx="4" fill="#37474f" opacity="0.82" transform="rotate(${a} 64 64)"/><path d="M6 64 L18 64 M110 64 L122 64" stroke="#fff" stroke-width="5" transform="rotate(${a} 64 64)"/>`).join('') +
  '<circle cx="64" cy="64" r="62" fill="#90a4ae" opacity="0.13"/><circle cx="64" cy="64" r="6" fill="#eceff1" stroke="#14191c" stroke-width="2"/></svg>';
