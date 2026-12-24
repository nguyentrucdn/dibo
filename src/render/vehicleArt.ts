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

/** Your jet, facing +x: a slim orange-and-white dart with swept wings. */
export const JET_SVG = open + grad('body', '#ffcc80', '#ff7a1a', '#b84a00') + glass + '</defs>' +
  '<path d="M70 54 L34 8 L22 8 L36 56 Z M70 74 L34 120 L22 120 L36 72 Z" fill="url(#body)" stroke="#7a3200" stroke-width="3.5" stroke-linejoin="round"/>' +
  '<path d="M46 26 L38 16 L30 16 L38 34 Z M46 102 L38 112 L30 112 L38 94 Z" fill="#fff"/>' +
  '<path d="M28 56 L12 38 L4 38 L10 60 Z M28 72 L12 90 L4 90 L10 68 Z" fill="#fff" stroke="#7a3200" stroke-width="3" stroke-linejoin="round"/>' +
  '<path d="M124 64 Q104 50 74 51 L14 54 L8 64 L14 74 L74 77 Q104 78 124 64 Z" fill="#fafafa" stroke="#7a3200" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M124 64 Q114 56 102 53 L102 75 Q114 72 124 64 Z" fill="#ff7a1a"/><path d="M70 58 Q84 55 96 64 Q84 73 70 70 Q64 64 70 58 Z" fill="url(#glass)" stroke="#263238" stroke-width="3"/>' +
  '<rect x="4" y="57" width="10" height="14" rx="3" fill="#37474f" stroke="#14191c" stroke-width="2.5"/><path d="M20 64 L58 64" stroke="#ff7a1a" stroke-width="4" stroke-linecap="round"/></svg>';

/** The Starfighter: a dark blue wedge with two long guns and three glowing engines. */
export const STAR_SVG = open + grad('body', '#b3c7ff', '#3d5afe', '#1a237e') + glass + '</defs>' +
  '<rect x="52" y="13" width="62" height="7" rx="3" fill="#90a4ae" stroke="#14191c" stroke-width="2.5"/><rect x="52" y="108" width="62" height="7" rx="3" fill="#90a4ae" stroke="#14191c" stroke-width="2.5"/>' +
  '<path d="M112 13 h8 v7 h-8 Z M112 108 h8 v7 h-8 Z" fill="#76ff03"/>' +
  '<path d="M92 56 L64 8 L30 8 L16 34 L22 58 Z M92 72 L64 120 L30 120 L16 94 L22 70 Z" fill="url(#body)" stroke="#0d1445" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M60 16 L36 16 L28 30 L66 30 Z M60 112 L36 112 L28 98 L66 98 Z" fill="#ff7a1a"/>' +
  '<path d="M122 64 L92 50 L20 48 L12 64 L20 80 L92 78 Z" fill="url(#body)" stroke="#0d1445" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M66 56 L90 56 L104 64 L90 72 L66 72 Q60 64 66 56 Z" fill="url(#glass)" stroke="#0d1445" stroke-width="3"/>' +
  '<circle cx="15" cy="42" r="6" fill="#18ffff" stroke="#0d1445" stroke-width="3"/><circle cx="12" cy="64" r="7" fill="#18ffff" stroke="#0d1445" stroke-width="3"/><circle cx="15" cy="86" r="6" fill="#18ffff" stroke="#0d1445" stroke-width="3"/></svg>';

/** Your UFO: a silver saucer with a ring of lights and a green dome. */
export const UFO_SVG = open + grad('body', '#ffffff', '#b0bec5', '#607d8b') + grad('dome', '#e8ffd9', '#76ff03', '#2e7d32') + '</defs>' +
  '<circle cx="64" cy="64" r="58" fill="url(#body)" stroke="#263238" stroke-width="4"/><circle cx="64" cy="64" r="43" fill="none" stroke="#546e7a" stroke-width="3"/>' +
  Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return `<circle cx="${(64 + 50.5 * Math.cos(a)).toFixed(1)}" cy="${(64 + 50.5 * Math.sin(a)).toFixed(1)}" r="5" fill="${i % 2 ? '#ff7a1a' : '#ffee58'}" stroke="#263238" stroke-width="2"/>`; }).join('') +
  '<circle cx="64" cy="64" r="26" fill="url(#dome)" stroke="#1b5e20" stroke-width="4"/><ellipse cx="56" cy="54" rx="9" ry="6" fill="#fff" opacity="0.8"/><path d="M96 56 L108 64 L96 72 Z" fill="#ff7a1a" stroke="#263238" stroke-width="2.5" stroke-linejoin="round"/></svg>';

/** The Hoverbike: a long low bike with no wheels, glowing pads and a rider. */
export const HOVERBIKE_SVG = open + grad('body', '#b2ebf2', '#00acc1', '#006064') + glass + '</defs>' +
  '<rect x="80" y="38" width="30" height="13" rx="6" fill="#18ffff" stroke="#00363a" stroke-width="3"/><rect x="80" y="77" width="30" height="13" rx="6" fill="#18ffff" stroke="#00363a" stroke-width="3"/>' +
  '<rect x="10" y="40" width="30" height="13" rx="6" fill="#18ffff" stroke="#00363a" stroke-width="3"/><rect x="10" y="75" width="30" height="13" rx="6" fill="#18ffff" stroke="#00363a" stroke-width="3"/>' +
  '<path d="M124 64 L100 50 L58 54 L30 46 L8 54 L8 74 L30 82 L58 74 L100 78 Z" fill="url(#body)" stroke="#00363a" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M124 64 L104 55 L104 73 Z" fill="#fffde7" stroke="#00363a" stroke-width="2"/><path d="M84 44 L84 84" stroke="#263238" stroke-width="6" stroke-linecap="round"/>' +
  '<path d="M40 48 Q60 42 74 50 L84 46 M40 80 Q60 86 74 78 L84 82" stroke="#ff7a1a" stroke-width="9" stroke-linecap="round" fill="none"/>' +
  '<ellipse cx="50" cy="64" rx="17" ry="19" fill="#ff7a1a" stroke="#7a3200" stroke-width="3.5"/><circle cx="60" cy="64" r="13" fill="#eceff1" stroke="#263238" stroke-width="3.5"/><path d="M64 54 Q74 64 64 74 Z" fill="url(#glass)" stroke="#263238" stroke-width="2"/></svg>';

/** The Mech, from above: broad shoulders, two gun arms and a glass cockpit (its feet are drawn as it walks). */
export const MECH_SVG = open + grad('body', '#ffe082', '#f9a825', '#a05a00') + glass + '</defs>' +
  '<rect x="52" y="8" width="66" height="13" rx="4" fill="#455a64" stroke="#14191c" stroke-width="3"/><rect x="52" y="107" width="66" height="13" rx="4" fill="#455a64" stroke="#14191c" stroke-width="3"/><path d="M108 10 v9 M108 109 v9" stroke="#76ff03" stroke-width="5"/>' +
  '<rect x="26" y="2" width="44" height="30" rx="9" fill="url(#body)" stroke="#4e2c00" stroke-width="4"/><rect x="26" y="96" width="44" height="30" rx="9" fill="url(#body)" stroke="#4e2c00" stroke-width="4"/>' +
  '<path d="M34 28 L82 32 L96 48 L96 80 L82 96 L34 100 L18 84 L18 44 Z" fill="url(#body)" stroke="#4e2c00" stroke-width="4.5" stroke-linejoin="round"/>' +
  '<path d="M66 44 L84 44 L92 54 L92 74 L84 84 L66 84 Q58 64 66 44 Z" fill="url(#glass)" stroke="#263238" stroke-width="3.5"/>' +
  '<rect x="22" y="46" width="24" height="14" rx="3" fill="#455a64" stroke="#14191c" stroke-width="2.5"/><rect x="22" y="68" width="24" height="14" rx="3" fill="#455a64" stroke="#14191c" stroke-width="2.5"/>' +
  '<path d="M34 9 L46 25 M46 9 L58 25 M34 103 L46 119 M46 103 L58 119" stroke="#263238" stroke-width="5"/></svg>';

/** The Hover tank: a smooth violet shell on two glowing skirts, with a wide plasma cannon. */
export const HOVERTANK_SVG = open + grad('body', '#d1c4e9', '#7e57c2', '#311b92') + grad('tur', '#ede7f6', '#9575cd', '#4527a0') + '</defs>' +
  '<path d="M18 18 L106 18 L118 30 L106 38 L18 38 L8 28 Z M18 110 L106 110 L118 98 L106 90 L18 90 L8 100 Z" fill="#18ffff" stroke="#1a0a4a" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M12 40 L28 26 L98 26 L122 52 L122 76 L98 102 L28 102 L12 88 Z" fill="url(#body)" stroke="#1a0a4a" stroke-width="4.5" stroke-linejoin="round"/>' +
  '<path d="M100 36 L114 52 L114 76 L100 92" fill="none" stroke="#fff" stroke-width="3" opacity="0.6"/><path d="M20 48 L20 80" stroke="#18ffff" stroke-width="6" stroke-linecap="round"/>' +
  '<rect x="72" y="55" width="52" height="18" rx="7" fill="#37474f" stroke="#0a0a14" stroke-width="3.5"/><rect x="112" y="51" width="13" height="26" rx="5" fill="#ea80fc" stroke="#1a0a4a" stroke-width="3"/>' +
  '<circle cx="58" cy="64" r="25" fill="url(#tur)" stroke="#1a0a4a" stroke-width="4"/><circle cx="54" cy="64" r="10" fill="#ea80fc" stroke="#1a0a4a" stroke-width="3"/></svg>';
