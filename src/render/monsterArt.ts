import type { MonsterKind } from '../game/quests/types';

/**
 * Hand-drawn cartoon monster art (SVG, 128×128, family-friendly): soft gradient shading, a glossy shine,
 * big sparkly eyes and a dark outline so they read on the map. Each has a ground shadow at the bottom.
 * The scene rasterises them into textures once (see RunScene.preload).
 */
const shadow = '<ellipse cx="64" cy="114" rx="40" ry="8" fill="#000" opacity="0.22"/>';
const eye = (x: number, y: number, r: number, look = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="#fff" stroke="#1d1d1d" stroke-width="2.5"/>` +
  `<circle cx="${x + look}" cy="${y + r * 0.25}" r="${r * 0.55}" fill="#1d1d1d"/>` +
  `<circle cx="${x + look - r * 0.2}" cy="${y}" r="${r * 0.2}" fill="#fff"/>` +
  `<circle cx="${x + look + r * 0.22}" cy="${y + r * 0.45}" r="${r * 0.1}" fill="#fff"/>`;
const blush = (y: number, dx = 28) =>
  `<ellipse cx="${64 - dx}" cy="${y}" rx="7" ry="4" fill="#ff6f91" opacity="0.45"/><ellipse cx="${64 + dx}" cy="${y}" rx="7" ry="4" fill="#ff6f91" opacity="0.45"/>`;
const shine = (x: number, y: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="11" ry="6" transform="rotate(-30 ${x} ${y})" fill="#fff" opacity="0.75"/><circle cx="${x + 12}" cy="${y - 4}" r="3" fill="#fff" opacity="0.8"/>`;
const svg = (defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>${defs}</defs>${body}</svg>`;
const radial = (id: string, stops: [number, string][], cx = '38%', cy = '30%') =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="75%">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;

const blob = 'M14 98 C14 62 36 26 64 26 C92 26 114 62 114 98 C114 110 98 112 64 112 C30 112 14 110 14 98 Z';

export const MONSTER_SVG: Record<MonsterKind, string> = {
  slime: svg(
    radial('g', [[0, '#d4ffb0'], [0.45, '#6fd64a'], [1, '#2c8a1c']]),
    shadow +
      `<path d="${blob}" fill="url(#g)" stroke="#1b5410" stroke-width="4"/>` +
      '<path d="M96 104 q4 8 0 12 q-4 -4 0 -12 Z" fill="#5cc93a" stroke="#1b5410" stroke-width="2"/>' +
      shine(42, 46) + eye(48, 70, 11, 1) + eye(80, 70, 11, -1) + blush(88) +
      '<path d="M55 89 Q64 98 73 89" fill="none" stroke="#1b5410" stroke-width="3.5" stroke-linecap="round"/>',
  ),
  ghost: svg(
    radial('g', [[0, '#ffffff'], [0.6, '#eef1ff'], [1, '#b9c3f0']], '40%', '28%') +
      '<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>',
    '<ellipse cx="64" cy="116" rx="26" ry="6" fill="#000" opacity="0.15"/>' +
      '<path d="M24 98 L24 56 C24 30 42 14 64 14 C86 14 104 30 104 56 L104 98 Q96 112 88 98 Q80 86 72 98 Q64 112 56 98 Q48 86 40 98 Q32 112 24 98 Z" fill="#c9d4ff" opacity="0.7" filter="url(#glow)"/>' +
      '<path d="M24 98 L24 56 C24 30 42 14 64 14 C86 14 104 30 104 56 L104 98 Q96 112 88 98 Q80 86 72 98 Q64 112 56 98 Q48 86 40 98 Q32 112 24 98 Z" fill="url(#g)" stroke="#6f7fc0" stroke-width="3.5"/>' +
      '<path d="M24 62 Q10 58 12 72 Q18 70 24 74 Z M104 62 Q118 58 116 72 Q110 70 104 74 Z" fill="#eef1ff" stroke="#6f7fc0" stroke-width="3"/>' +
      shine(44, 34) +
      '<ellipse cx="50" cy="54" rx="7" ry="10" fill="#2b2140"/><ellipse cx="78" cy="54" rx="7" ry="10" fill="#2b2140"/>' +
      '<circle cx="48" cy="50" r="2.6" fill="#fff"/><circle cx="76" cy="50" r="2.6" fill="#fff"/>' +
      blush(68, 24) + '<ellipse cx="64" cy="76" rx="6" ry="8" fill="#4b3b6b"/><ellipse cx="64" cy="80" rx="3.5" ry="3" fill="#ff8fb1"/>',
  ),
  zombie: svg(
    radial('h', [[0, '#d8f5c8'], [0.5, '#9ccf8a'], [1, '#5e8f52']]) + radial('s', [[0, '#a98be0'], [1, '#5b3d99']], '40%', '20%'),
    shadow +
      // Shirt with a torn hem, and hands reaching out in front.
      '<path d="M36 80 Q36 72 46 72 L82 72 Q92 72 92 80 L94 108 L86 104 L80 110 L72 104 L64 110 L56 104 L48 110 L42 104 L34 108 Z" fill="url(#s)" stroke="#2f1d57" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<rect x="22" y="78" width="22" height="12" rx="6" fill="#9ccf8a" stroke="#2f4d29" stroke-width="3" transform="rotate(-12 33 84)"/>' +
      '<rect x="84" y="78" width="22" height="12" rx="6" fill="#9ccf8a" stroke="#2f4d29" stroke-width="3" transform="rotate(12 95 84)"/>' +
      '<circle cx="20" cy="88" r="7" fill="#9ccf8a" stroke="#2f4d29" stroke-width="3"/><circle cx="108" cy="88" r="7" fill="#9ccf8a" stroke="#2f4d29" stroke-width="3"/>' +
      // Big round head, a tuft of hair, a stitched forehead and mismatched googly eyes.
      '<circle cx="64" cy="48" r="32" fill="url(#h)" stroke="#2f4d29" stroke-width="4"/>' +
      '<path d="M46 20 Q52 8 58 18 Q62 6 68 17 Q76 8 80 21" fill="none" stroke="#3b2a1a" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M44 32 L62 28" stroke="#2f4d29" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M48 27 l2 8 M54 26 l2 8 M59 25 l2 8" stroke="#2f4d29" stroke-width="2" stroke-linecap="round"/>' +
      shine(42, 40) + eye(50, 50, 10, 2) + eye(79, 52, 7, -1) +
      '<path d="M50 68 Q58 64 64 68 Q70 72 78 66" fill="none" stroke="#2f4d29" stroke-width="3.5" stroke-linecap="round"/>' +
      '<rect x="57" y="66" width="6" height="6" rx="1" fill="#fff" stroke="#2f4d29" stroke-width="1.5"/>',
  ),
  brute: svg(
    radial('g', [[0, '#d9c2ff'], [0.45, '#9c6ade'], [1, '#4a2a7a']]),
    shadow +
      // Curvy horns behind the head.
      '<path d="M34 34 Q18 20 24 4 Q32 18 46 24 Z" fill="#fff3c4" stroke="#7a5b1e" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M94 34 Q110 20 104 4 Q96 18 82 24 Z" fill="#fff3c4" stroke="#7a5b1e" stroke-width="3" stroke-linejoin="round"/>' +
      // A big furry body with little fists.
      '<path d="M18 96 Q12 60 26 38 Q40 18 64 18 Q88 18 102 38 Q116 60 110 96 Q106 112 64 112 Q22 112 18 96 Z" fill="url(#g)" stroke="#2e1653" stroke-width="4"/>' +
      '<path d="M30 30 l4 -6 l4 6 M60 20 l4 -6 l4 6 M88 28 l4 -6 l4 6" fill="none" stroke="#2e1653" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<ellipse cx="64" cy="88" rx="26" ry="18" fill="#c7a7f5" opacity="0.7"/>' +
      '<circle cx="14" cy="84" r="10" fill="#8c5ad0" stroke="#2e1653" stroke-width="3.5"/><circle cx="114" cy="84" r="10" fill="#8c5ad0" stroke="#2e1653" stroke-width="3.5"/>' +
      shine(40, 40) +
      // One bushy brow over two eyes, and a goofy underbite.
      '<path d="M36 44 Q64 34 92 44" fill="none" stroke="#2e1653" stroke-width="7" stroke-linecap="round"/>' +
      eye(50, 58, 10, 1) + eye(78, 58, 10, -1) +
      '<path d="M44 78 Q64 90 84 78 Q64 98 44 78 Z" fill="#3b1a5e" stroke="#2e1653" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M52 82 l4 -9 l4 9 Z M68 82 l4 -9 l4 9 Z" fill="#fff" stroke="#2e1653" stroke-width="1.5" stroke-linejoin="round"/>',
  ),
  king: svg(
    radial('g', [[0, '#d6f4ff'], [0.45, '#4fc3f7'], [1, '#0b5f94']]) +
      '<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff59d"/><stop offset="0.5" stop-color="#ffd600"/><stop offset="1" stop-color="#e09b00"/></linearGradient>',
    shadow +
      `<path d="${blob}" fill="url(#g)" stroke="#073b5e" stroke-width="4"/>` +
      shine(40, 52) + eye(48, 72, 10, 1) + eye(80, 72, 10, -1) + blush(90) +
      // A royal curly moustache.
      '<path d="M64 88 Q54 80 44 88 Q38 92 36 86 Q38 98 50 94 Q58 92 64 90 Q70 92 78 94 Q90 98 92 86 Q90 92 84 88 Q74 80 64 88 Z" fill="#5d3a1a" stroke="#2e1a08" stroke-width="2"/>' +
      // A gold crown with gems.
      '<path d="M34 40 L30 10 L46 24 L64 4 L82 24 L98 10 L94 40 Z" fill="url(#gold)" stroke="#8a5a00" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<rect x="33" y="34" width="62" height="8" rx="3" fill="#ffca28" stroke="#8a5a00" stroke-width="3"/>' +
      '<circle cx="64" cy="22" r="5" fill="#e53935" stroke="#7f0000" stroke-width="2"/><circle cx="44" cy="30" r="3.5" fill="#43a047" stroke="#1b5e20" stroke-width="1.5"/><circle cx="84" cy="30" r="3.5" fill="#1e88e5" stroke="#0d47a1" stroke-width="1.5"/>' +
      '<circle cx="30" cy="10" r="3" fill="#fff59d" stroke="#8a5a00" stroke-width="1.5"/><circle cx="64" cy="4" r="3" fill="#fff59d" stroke="#8a5a00" stroke-width="1.5"/><circle cx="98" cy="10" r="3" fill="#fff59d" stroke="#8a5a00" stroke-width="1.5"/>',
  ),
};

/** Texture key for a monster's art. */
export const monsterTexture = (kind: MonsterKind) => `monster-${kind}`;
/** The art as a data URI the Phaser loader can rasterise. */
export const monsterDataUri = (kind: MonsterKind) => `data:image/svg+xml;base64,${btoa(MONSTER_SVG[kind])}`;

/** Per-kind idle motion: squash/stretch, bob and sway, from time t (s) and a per-monster phase. */
export function monsterPose(kind: MonsterKind, t: number, phase: number): { sx: number; sy: number; dy: number; rot: number; alpha: number } {
  const w = Math.sin(t * 6 + phase);
  switch (kind) {
    case 'slime': return { sx: 1 + w * 0.08, sy: 1 - w * 0.08, dy: 0, rot: 0, alpha: 1 };
    case 'king': return { sx: 1 + w * 0.05, sy: 1 - w * 0.05, dy: 0, rot: 0, alpha: 1 };
    case 'ghost': return { sx: 1, sy: 1, dy: Math.sin(t * 3 + phase) * 0.6, rot: Math.sin(t * 2 + phase) * 0.06, alpha: 0.88 };
    case 'zombie': return { sx: 1, sy: 1, dy: 0, rot: Math.sin(t * 3 + phase) * 0.09, alpha: 1 };
    case 'brute': return { sx: 1 + Math.max(0, w) * 0.04, sy: 1 - Math.max(0, w) * 0.05, dy: -Math.abs(Math.sin(t * 3 + phase)) * 0.4, rot: 0, alpha: 1 };
  }
}
