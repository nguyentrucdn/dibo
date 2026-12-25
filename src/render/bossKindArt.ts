/**
 * Top-down art (128×128 SVG, facing +x) for the later bosses and headquarters: see game/bossKinds.ts.
 */
const svg = (defs: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>${defs}</defs>${body}</svg>`;
const radial = (id: string, ...c: string[]) => `<radialGradient id="${id}" cx="0.4" cy="0.35" r="0.72">${c.map((x, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${x}"/>`).join('')}</radialGradient>`;
const linear = (id: string, ...c: string[]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${c.map((x, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient>`;
const glow = (id: string, c: string) => `<radialGradient id="${id}"><stop offset="0" stop-color="#fff"/><stop offset="0.4" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const hazard = '<pattern id="haz" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#ffc400"/><rect width="5" height="10" fill="#1b1b1b"/></pattern>';
const round = (n: number, r: number, turn: number, f: (x: number, y: number, deg: number, i: number) => string) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return f(+(64 + Math.cos(a) * r).toFixed(1), +(64 + Math.sin(a) * r).toFixed(1), +((a * 180) / Math.PI).toFixed(1), i); }).join('');
const shade = (r: number) => `<circle cx="69" cy="71" r="${r}" fill="#000" opacity="0.25"/>`;

/** A living nest: a lumpy mound with roots running out to its sacs, ribs, and a glowing mouth. */
const hive = svg(
  radial('flesh', '#c77dd8', '#8e3fa3', '#4a1a5c') + radial('mound', '#7a4a86', '#4b2a55', '#2c1634') + glow('maw', '#aeea00') + radial('lip', '#f48fb1', '#ad1457'),
  shade(58) + round(9, 40, 0.2, (x, y, d) => `<ellipse cx="${x}" cy="${y}" rx="24" ry="20" transform="rotate(${d} ${x} ${y})" fill="url(#mound)" stroke="#1f0d26" stroke-width="3"/>`) + '<circle cx="64" cy="64" r="44" fill="url(#mound)"/>' +
  round(4, 36, Math.PI / 4, (x, y) => `<path d="M64 64 Q${(x + 64) / 2 + 8} ${(y + 64) / 2 - 8} ${x} ${y}" stroke="#9c4dac" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M64 64 Q${(x + 64) / 2 + 8} ${(y + 64) / 2 - 8} ${x} ${y}" stroke="#e1a6ec" stroke-width="3" fill="none" opacity="0.7"/>`) +
  round(4, 45, 0, (x, y) => `<circle cx="${x}" cy="${y}" r="6" fill="#aeea00" stroke="#33691e" stroke-width="2"/><circle cx="${x - 2}" cy="${y - 2}" r="2" fill="#f9fbe7"/>`) +
  '<circle cx="64" cy="64" r="29" fill="url(#flesh)" stroke="#2d0f38" stroke-width="3.5"/>' + round(8, 23, 0, (x, y, d) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="4.5" transform="rotate(${d} ${x} ${y})" fill="url(#lip)" stroke="#4a0a26" stroke-width="1.5"/>`) +
  '<circle cx="64" cy="64" r="17" fill="#1a2300"/><circle cx="64" cy="64" r="17" fill="url(#maw)"/>' + round(8, 15, 0.4, (x, y, d) => `<path d="M-4 -3 L5 0 L-4 3 Z" transform="translate(${x} ${y}) rotate(${d + 180})" fill="#fffde7" stroke="#5d4037" stroke-width="1"/>`));

const eggSac = svg(
  radial('sac', '#f4ffb8', '#b2d84a', '#5f8f1c') + radial('root', '#9c4dac', '#4a1a5c'),
  shade(44) + round(7, 42, 0.3, (x, y, d) => `<path d="M0 -7 Q14 -3 20 0 Q14 3 0 7 Z" transform="translate(${x} ${y}) rotate(${d})" fill="url(#root)" stroke="#1f0d26" stroke-width="2"/>`) + '<circle cx="64" cy="64" r="46" fill="url(#root)" stroke="#1f0d26" stroke-width="3"/>' +
  '<ellipse cx="64" cy="64" rx="37" ry="35" fill="url(#sac)" stroke="#33510c" stroke-width="3"/><path d="M36 50 Q52 60 44 86 M92 46 Q78 62 88 84 M64 30 Q58 44 66 50" stroke="#7da32b" stroke-width="2.5" fill="none"/>' +
  '<path d="M50 74 Q46 54 64 50 Q84 52 78 74 Q66 84 50 74 Z" fill="#33510c" opacity="0.55"/><circle cx="58" cy="64" r="4.5" fill="#fff59d"/><circle cx="71" cy="64" r="4.5" fill="#fff59d"/><circle cx="58" cy="64" r="2" fill="#1b1b1b"/><circle cx="71" cy="64" r="2" fill="#1b1b1b"/><ellipse cx="50" cy="44" rx="9" ry="5" fill="#fff" opacity="0.7" transform="rotate(-28 50 44)"/>');

/** A concrete launch base: blast pads for the four hatches, pipes, and one great missile in the middle. */
const silo = svg(
  linear('con', '#cfd4d2', '#9aa3a1', '#69726f') + radial('pit', '#263238', '#0b0e10') + glow('heat', '#ff9100') + linear('nose', '#ff8a80', '#e53935', '#8e1414') + hazard,
  '<rect x="8" y="10" width="116" height="116" rx="16" fill="#000" opacity="0.25"/><path d="M22 5 H106 L123 22 V106 L106 123 H22 L5 106 V22 Z" fill="url(#con)" stroke="#2b3230" stroke-width="3"/><path d="M27 13 H101 L115 27 V101 L101 115 H27 L13 101 V27 Z" fill="#7f8987" stroke="#4d5654" stroke-width="2"/>' +
  '<path d="M64 14 V114 M14 64 H114" stroke="#59625f" stroke-width="9"/><path d="M64 14 V114 M14 64 H114" stroke="#ffca28" stroke-width="1.6" stroke-dasharray="6 5"/>' +
  [[28, 28], [100, 28], [28, 100], [100, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="21" fill="#656e6b" stroke="#343b39" stroke-width="2.5"/>`).join('') +
  '<circle cx="64" cy="64" r="32" fill="url(#haz)" stroke="#1b1b1b" stroke-width="2"/><circle cx="64" cy="64" r="26" fill="url(#pit)" stroke="#1b1b1b" stroke-width="2"/><circle cx="64" cy="64" r="25" fill="url(#heat)" opacity="0.75"/>' +
  round(4, 19, Math.PI / 4, (x, y, d) => `<rect x="-7" y="-3.2" width="14" height="6.4" rx="1.5" transform="translate(${x} ${y}) rotate(${d})" fill="#b71c1c" stroke="#3b0606" stroke-width="1.5"/>`) + '<circle cx="64" cy="64" r="15" fill="#eceff1" stroke="#263238" stroke-width="2.5"/><circle cx="64" cy="64" r="10" fill="url(#nose)" stroke="#5a0c0c" stroke-width="1.5"/><circle cx="61" cy="60" r="3" fill="#fff" opacity="0.8"/>');

/** Shut: two steel doors with teeth. What's inside shows when it opens (fight/bossArt). */
const siloHatch = svg(
  linear('door', '#aab4b8', '#77848a', '#46525a') + hazard,
  shade(52) + '<circle cx="64" cy="64" r="56" fill="#5c6567" stroke="#1f2628" stroke-width="3"/><circle cx="64" cy="64" r="49" fill="none" stroke="url(#haz)" stroke-width="8"/><circle cx="64" cy="64" r="43" fill="url(#door)" stroke="#1f2628" stroke-width="3"/>' +
  '<path d="M64 21 V32 L72 40 L56 52 L72 64 L56 76 L72 88 L64 96 V107" fill="none" stroke="#14191c" stroke-width="4" stroke-linejoin="round"/>' + round(10, 52.5, 0.2, (x, y) => `<circle cx="${x}" cy="${y}" r="2" fill="#eceff1" stroke="#263238"/>`) + '<path d="M38 52 H48 M38 76 H48 M82 52 H92 M82 76 H92" stroke="#2f3a40" stroke-width="5" stroke-linecap="round"/><circle cx="64" cy="14" r="4" fill="#ff1744" stroke="#4a0000"/>');

/** The pad the Sky carrier stands on; it stays when the ship leaves. */
const pad = svg(
  linear('deck', '#6d7a85', '#4b5863', '#343f48') + hazard,
  '<rect x="8" y="10" width="116" height="116" rx="10" fill="#000" opacity="0.25"/><rect x="5" y="5" width="118" height="118" rx="9" fill="url(#deck)" stroke="#161c21" stroke-width="3"/><rect x="12" y="12" width="104" height="104" rx="5" fill="none" stroke="url(#haz)" stroke-width="4"/>' +
  [[28, 28], [100, 28], [28, 100], [100, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="#39444d" stroke="#161c21" stroke-width="2.5"/>`).join('') + '<circle cx="64" cy="64" r="38" fill="none" stroke="#eceff1" stroke-width="3"/><path d="M52 46 V82 M76 46 V82 M52 64 H76" stroke="#eceff1" stroke-width="5"/>' + round(12, 44, 0, (x, y) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#80d8ff"/>`));

/** A flying aircraft carrier: a broad deck with a runway, an island, four great fans. */
const carrier = svg(
  linear('hull', '#aeb9c2', '#6f7d88', '#3e4a54') + radial('fan', '#37474f', '#0f1518') + glow('jet', '#40c4ff'),
  [[36, 32], [36, 96], [88, 36], [88, 92]].map(([x, y]) => `<path d="M${x} ${y} L${x} 64" stroke="#263238" stroke-width="10"/><circle cx="${x}" cy="${y}" r="15" fill="url(#fan)" stroke="#90a4ae" stroke-width="4"/>${[0, 60, 120].map(d => `<path d="M-12 0 H12" transform="translate(${x} ${y}) rotate(${d})" stroke="#cfd8dc" stroke-width="3"/>`).join('')}<circle cx="${x}" cy="${y}" r="3.5" fill="#ff5252"/>`).join('') +
  '<path d="M8 48 L22 43 H94 L122 64 L94 85 H22 L8 80 Z" fill="url(#hull)" stroke="#161c21" stroke-width="3.5" stroke-linejoin="round"/><path d="M14 57 H100 L112 64 L100 71 H14 Z" fill="#37424b"/><path d="M20 64 H106" stroke="#fff" stroke-width="2" stroke-dasharray="8 6"/><path d="M16 58.500 H98 M16 69.500 H98" stroke="#ffca28" stroke-width="1.4"/>' +
  '<rect x="54" y="72" width="26" height="11" rx="3" fill="#cfd8dc" stroke="#161c21" stroke-width="2"/><rect x="58" y="75" width="18" height="4" rx="1.5" fill="#29b6f6"/><path d="M62 83 V88" stroke="#161c21" stroke-width="2"/>' + [[30, 51], [44, 51], [58, 51]].map(([x, y]) => `<path d="M${x - 5} ${y} L${x + 5} ${y} M${x - 1} ${y - 4} L${x + 1} ${y} L${x - 1} ${y + 4}" stroke="#eceff1" stroke-width="2.4" fill="none"/>`).join('') + '<circle cx="8" cy="56" r="6" fill="url(#jet)"/><circle cx="8" cy="72" r="6" fill="url(#jet)"/>');

/** The Walker's body only: its legs are drawn as they go (fight/bossArt). */
const walker = svg(
  linear('arm', '#b7c08f', '#7c8757', '#454d2c') + radial('eye', '#ffecb3', '#ff6d00', '#8a2b00') + hazard,
  '<ellipse cx="60" cy="64" rx="42" ry="35" fill="url(#arm)" stroke="#1d2410" stroke-width="4"/><path d="M26 48 Q44 34 70 34 M26 80 Q44 94 70 94" stroke="#dfe6b8" stroke-width="2.500" fill="none" opacity="0.6"/><rect x="24" y="52" width="26" height="24" rx="5" fill="#4d5633" stroke="#1d2410" stroke-width="2.5"/><path d="M29 58 H45 M29 64 H45 M29 70 H45" stroke="#1d2410" stroke-width="2.5"/><path d="M20 50 L12 44 M20 78 L12 84" stroke="#37474f" stroke-width="6" stroke-linecap="round"/>' +
  [48, 80].map(y => `<rect x="78" y="${y - 5}" width="44" height="10" rx="3" fill="#455a64" stroke="#14191c" stroke-width="2.5"/><rect x="112" y="${y - 6.5}" width="11" height="13" rx="2" fill="url(#haz)" stroke="#14191c" stroke-width="1.500"/>`).join('') +
  '<path d="M66 44 H88 L104 56 V72 L88 84 H66 Z" fill="#8f9a66" stroke="#1d2410" stroke-width="3" stroke-linejoin="round"/><circle cx="88" cy="64" r="11" fill="#14191c"/><circle cx="88" cy="64" r="9" fill="url(#eye)"/>');

const mothership = svg(
  radial('disc', '#eceff1', '#90a4ae', '#455a64') + radial('dome', '#e0f7fa', '#26c6da', '#00616e') + glow('lamp', '#e040fb'),
  '<circle cx="64" cy="64" r="60" fill="url(#disc)" stroke="#1c262b" stroke-width="3.5"/>' + round(12, 45, 0, (x, y, d) => `<path d="M-13 0 H13" transform="translate(${x} ${y}) rotate(${d})" stroke="#546e7a" stroke-width="2.5"/>`) + '<circle cx="64" cy="64" r="43" fill="none" stroke="#37474f" stroke-width="4"/>' +
  round(12, 52, Math.PI / 12, (x, y, _d, i) => `<circle cx="${x}" cy="${y}" r="6.5" fill="url(#lamp)"/><circle cx="${x}" cy="${y}" r="2.6" fill="${i % 2 ? '#ea80fc' : '#80d8ff'}"/>`) + round(3, 43, 0, (x, y, d) => `<rect x="-9" y="-8" width="18" height="16" rx="4" transform="translate(${x} ${y}) rotate(${d})" fill="#37474f" stroke="#14191c" stroke-width="2.5"/>`) +
  '<circle cx="64" cy="64" r="28" fill="#546e7a" stroke="#1c262b" stroke-width="3"/><circle cx="64" cy="64" r="22" fill="url(#dome)" stroke="#003c44" stroke-width="2.5"/><circle cx="59" cy="60" r="4" fill="#1b5e20"/><circle cx="70" cy="60" r="4" fill="#1b5e20"/><path d="M57 70 Q64 76 72 70" stroke="#1b5e20" stroke-width="2.5" fill="none"/><ellipse cx="55" cy="51" rx="9" ry="5" fill="#fff" opacity="0.75" transform="rotate(-32 55 51)"/>');

/** A huge drill facing +x on a tracked body. */
const driller = svg(
  linear('body', '#ffd54f', '#f9a825', '#a65f00') + linear('bit', '#eceff1', '#90a4ae', '#37474f') + glow('eye', '#ff1744'),
  [30, 98].map(y => `<rect x="6" y="${y - 12}" width="66" height="24" rx="10" fill="#263238" stroke="#0f1518" stroke-width="3"/>${[14, 26, 38, 50, 62].map(x => `<path d="M${x} ${y - 11} V${y + 11}" stroke="#607d8b" stroke-width="4"/>`).join('')}`).join('') +
  '<path d="M12 40 H62 Q74 42 76 64 Q74 86 62 88 H12 Q6 64 12 40 Z" fill="url(#body)" stroke="#4a2b00" stroke-width="3.5"/><path d="M14 52 L30 41 M12 68 L46 42 M18 82 L62 48 M34 87 L70 60" stroke="#4a2b00" stroke-width="5" opacity="0.75"/><rect x="24" y="52" width="24" height="24" rx="6" fill="#37474f" stroke="#14191c" stroke-width="2.5"/><circle cx="36" cy="64" r="8" fill="url(#eye)"/>' +
  '<path d="M72 34 Q84 38 126 64 Q84 90 72 94 Z" fill="url(#bit)" stroke="#14191c" stroke-width="3.5" stroke-linejoin="round"/><path d="M80 38 Q88 64 78 92 M92 45 Q99 64 90 86 M104 52 Q109 64 102 78" stroke="#263238" stroke-width="4" fill="none"/>');

export const BOSS_KIND_ART = { hive: { base: hive }, eggSac: { base: eggSac }, silo: { base: silo }, siloHatch: { base: siloHatch }, carrier: { base: carrier, yard: pad }, walker: { base: walker }, mothership: { base: mothership }, driller: { base: driller } };
