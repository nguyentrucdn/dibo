import type { EnemyKind } from '../game/enemies';
import { BOSS_KIND_ART } from './bossKindArt';

/**
 * War & sci-fi art for the road shooters: top-down SVG, a 128×128 base and (except the zapper) a 128×32 gun that
 * turns to aim. The gun faces +x and pivots at (16, 16), which sits on the base's centre.
 */
const base = (defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>${defs}</defs>${body}</svg>`;
const gun = (defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 32" width="128" height="32"><defs>${defs}</defs>${body}</svg>`;
const radial = (id: string, a: string, b: string) =>
  `<radialGradient id="${id}" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
const linear = (id: string, a: string, b: string, c: string) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="0.5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const glow = (id: string, c: string) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const shadow = '<ellipse cx="68" cy="70" rx="56" ry="54" fill="#000" opacity="0.25"/>';

/** Points of a regular polygon around (64, 64). */
const poly = (n: number, r: number, turn = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i * Math.PI * 2) / n;
    return `${(64 + Math.cos(a) * r).toFixed(1)},${(64 + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
const rivets = (n: number, r: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n + Math.PI / n;
    return `<circle cx="${(64 + Math.cos(a) * r).toFixed(1)}" cy="${(64 + Math.sin(a) * r).toFixed(1)}" r="2.6" fill="#c9cfb6" stroke="#262a1f" stroke-width="1"/>`;
  }).join('');
/** Sandbags in a ring. */
const sandbags = (n: number, r: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i * 360) / n, x = 64 + Math.cos((a * Math.PI) / 180) * r, y = 64 + Math.sin((a * Math.PI) / 180) * r;
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="13" ry="8" transform="rotate(${(a + 90).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="url(#bag)" stroke="#5b4a2c" stroke-width="2"/>`;
  }).join('');

/** Armoured gun emplacement: riveted octagon, hazard-striped rim, red sensor eye. */
const TURRET_BASE = base(
  linear('plate', '#7c8668', '#5a6349', '#3b4230') + glow('eye', '#ff1744') +
  '<pattern id="haz" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#ffc400"/><rect width="8" height="16" fill="#1b1b1b"/></pattern>',
  shadow +
  `<polygon points="${poly(8, 60, Math.PI / 8)}" fill="url(#haz)" stroke="#111" stroke-width="3"/>` +
  `<polygon points="${poly(8, 50, Math.PI / 8)}" fill="url(#plate)" stroke="#20241a" stroke-width="3"/>` +
  `<polygon points="${poly(8, 34, Math.PI / 8)}" fill="none" stroke="#2e3426" stroke-width="2"/>` + rivets(8, 43) +
  '<circle cx="64" cy="64" r="20" fill="#3a4130" stroke="#1d2117" stroke-width="2"/>' +
  '<circle cx="96" cy="64" r="11" fill="url(#eye)"/><circle cx="96" cy="64" r="4" fill="#fff"/>');
/** Twin-barrel autocannon on a round mount. */
const TURRET_GUN = gun(
  linear('steel', '#b0bec5', '#607d8b', '#37474f'),
  '<rect x="18" y="7" width="98" height="6" rx="2" fill="url(#steel)" stroke="#1c262b" stroke-width="1.5"/>' +
  '<rect x="18" y="19" width="98" height="6" rx="2" fill="url(#steel)" stroke="#1c262b" stroke-width="1.5"/>' +
  '<rect x="108" y="5" width="10" height="10" rx="2" fill="#263238"/><rect x="108" y="17" width="10" height="10" rx="2" fill="#263238"/>' +
  '<rect x="30" y="4" width="36" height="24" rx="5" fill="#546e7a" stroke="#1c262b" stroke-width="2"/>' +
  '<circle cx="16" cy="16" r="14" fill="#455a64" stroke="#1c262b" stroke-width="2.5"/><circle cx="16" cy="16" r="5" fill="#ff5252"/>');

/** Mortar pit: a ring of sandbags round a dark pit with an ammo crate. */
const MORTAR_BASE = base(
  linear('bag', '#e3cf9c', '#c9b07a', '#9c8452') + radial('pit', '#4e4636', '#1f1a12'),
  shadow + '<circle cx="64" cy="64" r="44" fill="url(#pit)"/>' + sandbags(11, 46) +
  '<rect x="24" y="80" width="22" height="14" rx="2" fill="#4e5b31" stroke="#1d2410" stroke-width="2"/><line x1="24" y1="87" x2="46" y2="87" stroke="#1d2410" stroke-width="1.5"/>' +
  '<circle cx="64" cy="64" r="15" fill="#3e4434" stroke="#16190f" stroke-width="2"/>');
/** Fat mortar tube with a muzzle ring. */
const MORTAR_GUN = gun(
  linear('tube', '#8d9a6a', '#5f6b42', '#373f24'),
  '<rect x="12" y="6" width="74" height="20" rx="6" fill="url(#tube)" stroke="#1d2410" stroke-width="2.5"/>' +
  '<rect x="80" y="3" width="12" height="26" rx="4" fill="#4b5535" stroke="#1d2410" stroke-width="2.5"/>' +
  '<ellipse cx="91" cy="16" rx="3" ry="8" fill="#111"/>' +
  '<rect x="40" y="6" width="5" height="20" fill="#2f3720"/><circle cx="16" cy="16" r="11" fill="#5f6b42" stroke="#1d2410" stroke-width="2.5"/>');

/** Hovering sentry drone: armoured hexagon, glowing cyan core, rotor rings. */
const DRONE_BASE = base(
  linear('hull', '#cfd8dc', '#78909c', '#37474f') + glow('core', '#18ffff') + glow('rot', '#80deea'),
  '<ellipse cx="70" cy="76" rx="44" ry="40" fill="#000" opacity="0.2"/>' +
  [[26, 26], [102, 26], [26, 102], [102, 102]].map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="19" fill="url(#rot)" opacity="0.55"/><circle cx="${x}" cy="${y}" r="19" fill="none" stroke="#263238" stroke-width="3"/><line x1="${x}" y1="${y}" x2="64" y2="64" stroke="#37474f" stroke-width="6"/>`).join('') +
  `<polygon points="${poly(6, 36)}" fill="url(#hull)" stroke="#1c262b" stroke-width="3"/>` +
  `<polygon points="${poly(6, 24)}" fill="#263238" stroke="#0f1518" stroke-width="2"/>` +
  '<circle cx="64" cy="64" r="16" fill="url(#core)"/>');
/** Twin plasma emitters on a turning bar. */
const DRONE_GUN = gun(
  glow('tip', '#18ffff'),
  '<rect x="4" y="12" width="120" height="8" rx="4" fill="#455a64" stroke="#1c262b" stroke-width="2"/>' +
  '<circle cx="8" cy="16" r="7" fill="url(#tip)"/><circle cx="120" cy="16" r="7" fill="url(#tip)"/>' +
  '<circle cx="16" cy="16" r="6" fill="#263238"/>');

/** Sniper nest under camouflage netting, with sandbags. */
const SNIPER_BASE = base(
  linear('bag', '#c8b98a', '#a8996a', '#7f7149') + radial('net', '#6b7f3a', '#3a4a1c'),
  shadow + sandbags(9, 44) +
  '<path d="M20 60 Q24 30 52 24 Q78 14 98 30 Q116 44 108 70 Q104 98 76 106 Q46 112 30 94 Q14 80 20 60 Z" fill="url(#net)" stroke="#20290e" stroke-width="3"/>' +
  '<path d="M34 46 Q48 40 56 50 M70 36 Q84 34 90 46 M38 80 Q52 74 62 86 M76 78 Q90 72 98 84" stroke="#2c3a12" stroke-width="5" fill="none" stroke-linecap="round"/>' +
  '<circle cx="50" cy="64" r="6" fill="#8a7a3a"/><circle cx="82" cy="58" r="5" fill="#556b2f"/><circle cx="72" cy="88" r="6" fill="#8a7a3a"/>');
/** Long railgun: twin rails, blue coils, a scope. */
const SNIPER_GUN = gun(
  linear('rail', '#eceff1', '#90a4ae', '#455a64') + glow('coil', '#40c4ff'),
  '<rect x="14" y="9" width="112" height="4" fill="url(#rail)" stroke="#1c262b" stroke-width="1"/>' +
  '<rect x="14" y="19" width="112" height="4" fill="url(#rail)" stroke="#1c262b" stroke-width="1"/>' +
  [44, 62, 80, 98].map(x => `<rect x="${x}" y="8" width="6" height="16" rx="2" fill="#0277bd"/><circle cx="${x + 3}" cy="16" r="4" fill="url(#coil)"/>`).join('') +
  '<rect x="26" y="1" width="24" height="7" rx="3" fill="#263238"/><circle cx="50" cy="4.5" r="2.5" fill="#ff1744"/>' +
  '<circle cx="16" cy="16" r="10" fill="#37474f" stroke="#1c262b" stroke-width="2"/>');

/** Ion pylon: hazard-marked pad, copper coils, a glowing cap. */
const PYLON_BASE = base(
  radial('pad', '#90a4ae', '#455a64') + glow('cap', '#b388ff') + linear('cu', '#ffcc80', '#e08a3a', '#8d4a12'),
  shadow + `<polygon points="${poly(4, 58, Math.PI / 4)}" fill="url(#pad)" stroke="#1c262b" stroke-width="3"/>` +
  [[20, 20], [108, 20], [20, 108], [108, 108]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#ffc400" stroke="#111" stroke-width="2"/>`).join('') +
  '<circle cx="64" cy="64" r="38" fill="none" stroke="url(#cu)" stroke-width="8"/>' +
  '<circle cx="64" cy="64" r="27" fill="none" stroke="url(#cu)" stroke-width="7"/>' +
  '<circle cx="64" cy="64" r="17" fill="#311b92" stroke="#1a0e52" stroke-width="3"/>' +
  '<circle cx="64" cy="64" r="22" fill="url(#cap)" opacity="0.85"/>');

/** Rammer: an armoured buggy seen from above, facing +x, with a spiked bumper. The whole body turns. */
const RAMMER_BASE = base(
  linear('body', '#ff8a65', '#d84315', '#8d2507') + linear('steel', '#eceff1', '#90a4ae', '#455a64'),
  shadow +
  [[26, 22], [84, 22], [26, 94], [84, 94]].map(([x, y]) => `<rect x="${x}" y="${y}" width="24" height="13" rx="4" fill="#1b1b1b" stroke="#000" stroke-width="2"/>`).join('') +
  '<path d="M14 40 Q14 32 24 32 L88 32 L104 44 L104 84 L88 96 L24 96 Q14 96 14 88 Z" fill="url(#body)" stroke="#3e1104" stroke-width="3.5"/>' +
  '<rect x="40" y="42" width="34" height="44" rx="7" fill="#263238" stroke="#0f1518" stroke-width="2.5"/><path d="M66 47 L72 47 L72 81 L66 81 Z" fill="#4fc3f7"/>' +
  '<path d="M20 58 L38 58 M20 70 L38 70" stroke="#ffc400" stroke-width="5"/>' +
  '<rect x="102" y="34" width="9" height="60" rx="3" fill="url(#steel)" stroke="#1c262b" stroke-width="2.5"/>' +
  [40, 56, 72, 88].map(y => `<polygon points="111,${y - 7} 126,${y} 111,${y + 7}" fill="url(#steel)" stroke="#1c262b" stroke-width="2"/>`).join('') +
  '<circle cx="93" cy="42" r="4.5" fill="#ff1744"/><circle cx="93" cy="86" r="4.5" fill="#ff1744"/>');

/** Rocket truck: a long flatbed, its launcher a turning rack of rockets. */
const TRUCK_BASE = base(
  linear('cab', '#a5b48a', '#6b7b4a', '#3c4726'),
  shadow +
  [18, 44, 88].flatMap(x => [24, 92].map(y => `<rect x="${x}" y="${y}" width="20" height="12" rx="4" fill="#1b1b1b" stroke="#000" stroke-width="2"/>`)).join('') +
  '<rect x="10" y="34" width="78" height="60" rx="6" fill="url(#cab)" stroke="#1d2410" stroke-width="3"/>' +
  '<path d="M88 38 L108 38 Q118 40 118 50 L118 78 Q118 88 108 90 L88 90 Z" fill="url(#cab)" stroke="#1d2410" stroke-width="3"/><rect x="102" y="45" width="9" height="38" rx="3" fill="#4fc3f7" stroke="#1c262b" stroke-width="2"/>' +
  '<path d="M14 40 L26 34 M14 52 L32 34 M14 94 L26 88 M14 82 L26 94" stroke="#ffc400" stroke-width="3.5"/><circle cx="64" cy="64" r="19" fill="#3e4434" stroke="#16190f" stroke-width="2.5"/>');
const TRUCK_GUN = gun(
  linear('rack', '#90a4ae', '#546e7a', '#263238'),
  '<rect x="4" y="1" width="78" height="30" rx="5" fill="url(#rack)" stroke="#12181b" stroke-width="2.5"/>' +
  [8.5, 23.5].map(y => `<rect x="14" y="${y - 5}" width="70" height="10" rx="3" fill="#eceff1" stroke="#37474f" stroke-width="1.5"/><path d="M84 ${y - 5} Q100 ${y - 4} 104 ${y} Q100 ${y + 4} 84 ${y + 5} Z" fill="#ff1744" stroke="#7f0000" stroke-width="1.5"/>`).join(''));

/** Shield tower: a round pad with a ring of emitters and a glowing blue coil. */
const SHIELD_BASE = base(
  radial('dish', '#b0bec5', '#455a64') + glow('orb', '#40c4ff'),
  shadow + `<polygon points="${poly(8, 56, Math.PI / 8)}" fill="url(#dish)" stroke="#1c262b" stroke-width="3"/>` +
  '<circle cx="64" cy="64" r="40" fill="#1a2a3a" stroke="#0b141c" stroke-width="3"/><circle cx="64" cy="64" r="33" fill="none" stroke="#00b0ff" stroke-width="4" stroke-dasharray="14 7"/>' +
  Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return `<circle cx="${(64 + Math.cos(a) * 46).toFixed(1)}" cy="${(64 + Math.sin(a) * 46).toFixed(1)}" r="6" fill="#80d8ff" stroke="#01579b" stroke-width="2"/>`; }).join('') +
  '<circle cx="64" cy="64" r="27" fill="url(#orb)"/><circle cx="64" cy="64" r="12" fill="#e1f5fe" stroke="#0288d1" stroke-width="3"/>');

/** Helicopter: a gunship seen from above, facing +x; its "gun" is the rotor, which spins about its middle. */
const HELI_BASE = base(
  linear('hull', '#a5b48a', '#5f7042', '#333d20') + linear('tail', '#8a9a6c', '#55643c', '#333d20'),
  '<path d="M46 58 L10 61 L10 67 L46 70 Z" fill="url(#tail)" stroke="#1d2410" stroke-width="3" stroke-linejoin="round"/>' +
  '<path d="M4 50 L14 50 L18 78 L8 78 Z" fill="#5f7042" stroke="#1d2410" stroke-width="2.5" stroke-linejoin="round"/><path d="M2 58 L24 58" stroke="#ffc400" stroke-width="4"/>' +
  [38, 90].map(y => `<path d="M62 ${y} L62 64" stroke="#3c4726" stroke-width="9"/><rect x="48" y="${y - 7}" width="34" height="14" rx="6" fill="#455a64" stroke="#14191c" stroke-width="2.5"/><rect x="80" y="${y - 3}" width="12" height="6" rx="2" fill="#14191c"/><circle cx="54" cy="${y}" r="3.5" fill="#ff1744"/>`).join('') +
  '<path d="M38 64 Q40 44 66 43 L92 46 Q116 52 118 64 Q116 76 92 82 L66 85 Q40 84 38 64 Z" fill="url(#hull)" stroke="#1d2410" stroke-width="3.5"/>' +
  '<path d="M88 50 Q108 54 111 64 Q108 74 88 78 Q93 64 88 50 Z" fill="#4fc3f7" stroke="#14191c" stroke-width="2.5"/><path d="M94 55 Q103 58 105 63" fill="none" stroke="#e1f5fe" stroke-width="2.5" stroke-linecap="round"/>' +
  '<circle cx="64" cy="64" r="9" fill="#263238" stroke="#0f1518" stroke-width="2.5"/>');
const HELI_ROTOR = gun(
  linear('blade', '#90a4ae', '#455a64', '#263238'),
  '<rect x="1" y="12" width="126" height="8" rx="4" fill="url(#blade)" stroke="#14191c" stroke-width="1.5" opacity="0.9"/><path d="M4 16 L16 16 M112 16 L124 16" stroke="#ffc400" stroke-width="5"/><circle cx="64" cy="16" r="6" fill="#cfd8dc" stroke="#14191c" stroke-width="2"/>');

/** Minelayer: a small yellow-and-black truck seen from above, facing +x, with mines racked on its bed and a chute behind. */
const LAYER_BASE = base(
  linear('cab', '#ffe082', '#f9a825', '#b26a00') + radial('mine', '#78909c', '#263238'),
  shadow +
  [[24, 24], [84, 24], [24, 92], [84, 92]].map(([x, y]) => `<rect x="${x}" y="${y}" width="22" height="12" rx="4" fill="#1b1b1b" stroke="#000" stroke-width="2"/>`).join('') +
  '<rect x="6" y="50" width="16" height="28" rx="3" fill="#455a64" stroke="#14191c" stroke-width="2.5"/>' +
  '<rect x="16" y="34" width="64" height="60" rx="6" fill="#37474f" stroke="#14191c" stroke-width="3"/><path d="M18 42 L30 34 M18 58 L42 34 M18 86 L30 94 M18 70 L42 94" stroke="#ffc400" stroke-width="4"/>' +
  '<path d="M80 36 L102 36 Q116 40 116 52 L116 76 Q116 88 102 92 L80 92 Z" fill="url(#cab)" stroke="#5d3a00" stroke-width="3"/><rect x="98" y="44" width="9" height="40" rx="3" fill="#4fc3f7" stroke="#14191c" stroke-width="2"/><circle cx="87" cy="64" r="6" fill="#ff6d00" stroke="#5d3a00" stroke-width="2"/>' +
  [[36, 52], [36, 76], [60, 52], [60, 76]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="url(#mine)" stroke="#0f1518" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="3.5" fill="#ff1744"/>`).join(''));

/** Fortress: a star-shaped bunker with a gun dome at each corner, round an armoured core. */
const FORTRESS_BASE = base(
  radial('wall', '#a7adb0', '#565e63') + radial('dome', '#8d9a78', '#3c4630') + glow('core', '#ff5252'),
  shadow + `<polygon points="${Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8 + Math.PI / 8, r = i % 2 ? 60 : 49; return `${(64 + Math.cos(a) * r).toFixed(1)},${(64 + Math.sin(a) * r).toFixed(1)}`; }).join(' ')}" fill="url(#wall)" stroke="#1f2427" stroke-width="3" stroke-linejoin="round"/>` +
  `<polygon points="${poly(8, 41, Math.PI / 8)}" fill="#6d767b" stroke="#2b3236" stroke-width="2.5"/>` +
  `<circle cx="64" cy="64" r="34" fill="none" stroke="#ffc400" stroke-width="4" stroke-dasharray="9 7"/>` +
  [0, 1, 2, 3].map(i => { const a = (i * Math.PI) / 2 + Math.PI / 4, x = 64 + Math.cos(a) * 45, y = 64 + Math.sin(a) * 45, X = 64 + Math.cos(a) * 62, Y = 64 + Math.sin(a) * 62; return `<path d="M${x.toFixed(1)} ${y.toFixed(1)} L${X.toFixed(1)} ${Y.toFixed(1)}" stroke="#20262a" stroke-width="7"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="url(#dome)" stroke="#1d2410" stroke-width="2.5"/>`; }).join('') +
  `<polygon points="${poly(6, 25)}" fill="#37474f" stroke="#14191c" stroke-width="3"/>` + rivets(6, 21) +
  '<circle cx="64" cy="64" r="15" fill="#14191c"/><circle cx="64" cy="64" r="13" fill="url(#core)"/>');

/** Airship: a long armoured balloon seen from above, facing +x, with side engines, a tail and a gun deck. */
const AIRSHIP_BASE = base(
  linear('hull', '#f3e3c3', '#c0563f', '#6b2418') + radial('pod', '#cfd8dc', '#455a64'),
  '<path d="M12 64 L2 44 L22 54 Z M12 64 L2 84 L22 74 Z" fill="#8d2f20" stroke="#2f0f09" stroke-width="2.5" stroke-linejoin="round"/>' +
  [30, 98].map(y => `<path d="M58 ${y} L58 64" stroke="#263238" stroke-width="5"/><ellipse cx="58" cy="${y}" rx="13" ry="6.5" fill="url(#pod)" stroke="#1c262b" stroke-width="2.5"/><ellipse cx="43" cy="${y}" rx="3" ry="13" fill="#cfd8dc" opacity="0.65" stroke="#546e7a" stroke-width="1.5"/>`).join('') +
  '<path d="M8 64 Q22 38 66 37 Q112 39 125 64 Q112 89 66 91 Q22 90 8 64 Z" fill="url(#hull)" stroke="#2f0f09" stroke-width="3.5"/>' +
  '<path d="M34 42 Q28 64 34 86 M62 37 Q58 64 62 91 M92 42 Q94 64 92 86" fill="none" stroke="#2f0f09" stroke-width="2" opacity="0.55"/>' +
  '<path d="M12 64 L121 64" stroke="#2f0f09" stroke-width="2.5" opacity="0.6"/>' +
  '<rect x="50" y="54" width="36" height="20" rx="8" fill="#37474f" stroke="#14191c" stroke-width="2.5"/><rect x="72" y="58" width="9" height="12" rx="3" fill="#80d8ff"/>' +
  '<circle cx="104" cy="54" r="5" fill="#fff" stroke="#2f0f09" stroke-width="2"/><circle cx="104" cy="74" r="5" fill="#fff" stroke="#2f0f09" stroke-width="2"/><circle cx="106" cy="54" r="2.3" fill="#14191c"/><circle cx="106" cy="74" r="2.3" fill="#14191c"/><path d="M98 47 L110 50 M98 81 L110 78" stroke="#2f0f09" stroke-width="3" stroke-linecap="round"/>');

/** Radar bunker: a sandbagged concrete block with hazard corners; its "gun" is the dish, which turns to watch you. */
const OUTPOST_BASE = base(
  linear('wall', '#b9b39d', '#8a846f', '#57523f') + linear('bag', '#e3cf9c', '#c9b07a', '#9c8452') +
  '<pattern id="haz" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#ffc400"/><rect width="7" height="14" fill="#1b1b1b"/></pattern>',
  shadow + sandbags(14, 53) + `<polygon points="${poly(8, 47, Math.PI / 8)}" fill="url(#wall)" stroke="#2b281d" stroke-width="3"/>` +
  `<polygon points="${poly(8, 38, Math.PI / 8)}" fill="none" stroke="url(#haz)" stroke-width="5"/>` + rivets(8, 43) +
  '<rect x="24" y="56" width="10" height="16" rx="2" fill="#14191c"/><rect x="94" y="56" width="10" height="16" rx="2" fill="#14191c"/>' +
  '<path d="M88 34 L98 24 M98 24 L98 14" stroke="#263238" stroke-width="3"/><circle cx="98" cy="14" r="4" fill="#ff1744" stroke="#4a0000" stroke-width="1.5"/>' +
  '<circle cx="64" cy="64" r="22" fill="#4a4636" stroke="#211f16" stroke-width="3"/>');
const OUTPOST_DISH = gun(
  linear('dish', '#ffffff', '#cfd8dc', '#78909c'),
  '<path d="M16 1 Q46 4 50 16 Q46 28 16 31 Q30 16 16 1 Z" fill="url(#dish)" stroke="#37474f" stroke-width="2"/><path d="M26 16 L58 16" stroke="#37474f" stroke-width="3"/><circle cx="60" cy="16" r="4.5" fill="#ff1744" stroke="#4a0000" stroke-width="1.5"/>' +
  '<circle cx="16" cy="16" r="9" fill="#546e7a" stroke="#1c262b" stroke-width="2.5"/>');

/** The headquarters: a square walled yard with a gate, pads for its four gun towers, and the reactor core in the middle. */
const HQ_BASE = base(
  linear('wall', '#90989c', '#5f686d', '#363d41') + radial('yard', '#6b7468', '#3f473d') + glow('core', '#ff5252') +
  '<pattern id="haz" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#ffc400"/><rect width="5" height="10" fill="#1b1b1b"/></pattern>',
  '<rect x="8" y="10" width="116" height="116" rx="10" fill="#000" opacity="0.25"/><rect x="5" y="5" width="118" height="118" rx="9" fill="url(#wall)" stroke="#1a1f22" stroke-width="2.5"/>' +
  '<rect x="13" y="13" width="102" height="102" rx="5" fill="url(#yard)" stroke="#1a1f22" stroke-width="2"/>' +
  [[50, 3, 28, 11], [50, 114, 28, 11], [3, 50, 11, 28], [114, 50, 11, 28]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#haz)" stroke="#14191c" stroke-width="1.5"/>`).join('') +
  [[28, 28], [100, 28], [28, 100], [100, 100]].map(([x, y]) => `<path d="M${x} ${y} L64 64" stroke="#2b3236" stroke-width="7"/><circle cx="${x}" cy="${y}" r="21" fill="#4a5257" stroke="#1f2427" stroke-width="2.5"/>`).join('') +
  `<polygon points="${poly(8, 31, Math.PI / 8)}" fill="url(#wall)" stroke="#14191c" stroke-width="3"/><circle cx="64" cy="64" r="25" fill="none" stroke="#ffc400" stroke-width="3" stroke-dasharray="7 5"/>` + rivets(8, 28) +
  '<circle cx="64" cy="64" r="19" fill="#14191c" stroke="#0b0e10" stroke-width="2"/><circle cx="64" cy="64" r="17" fill="url(#core)"/>');

export const SHOOTER_ART: Record<EnemyKind, { base: string; gun?: string; /** What stays on the ground when it takes off. */ yard?: string }> = {
  turret: { base: TURRET_BASE, gun: TURRET_GUN },
  catapult: { base: MORTAR_BASE, gun: MORTAR_GUN },
  spinner: { base: DRONE_BASE, gun: DRONE_GUN },
  sniper: { base: SNIPER_BASE, gun: SNIPER_GUN },
  zapper: { base: PYLON_BASE },
  rammer: { base: RAMMER_BASE },
  rocketTruck: { base: TRUCK_BASE, gun: TRUCK_GUN },
  shieldTower: { base: SHIELD_BASE },
  helicopter: { base: HELI_BASE, gun: HELI_ROTOR },
  minelayer: { base: LAYER_BASE },
  fortress: { base: FORTRESS_BASE },
  airship: { base: AIRSHIP_BASE },
  outpost: { base: OUTPOST_BASE, gun: OUTPOST_DISH },
  hq: { base: HQ_BASE },
  ...BOSS_KIND_ART,
};

/** `skin`: its paint (0 as drawn, 1 desert, 2 night). */
export const shooterTexture = (kind: EnemyKind, part: 'base' | 'gun' | 'yard', skin = 0) => `shooter-${kind}-${part}${skin ? `-${skin}` : ''}`;
