import type { Skin } from '../game/looks';
import type { MonsterKind, StreetMonsterKind } from '../game/quests/types';
import { BURST } from './fight/burst';
import { gild, recolor, shiftHue } from './recolor';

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

export const MONSTER_SVG: Record<StreetMonsterKind, string> = {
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
  bat: svg(
    radial('g', [[0, '#e6c8ff'], [0.5, '#8e5cc9'], [1, '#3e1f6b']]) + radial('w', [[0, '#b58ae6'], [1, '#4a2580']], '50%', '20%'),
    // Flying: a small shadow far below.
    '<ellipse cx="64" cy="118" rx="22" ry="5" fill="#000" opacity="0.16"/>' +
      // Scalloped wings.
      '<path d="M50 56 Q34 30 6 34 Q14 44 10 54 Q20 52 24 62 Q32 56 38 66 Q44 60 50 66 Z" fill="url(#w)" stroke="#2a1150" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M78 56 Q94 30 122 34 Q114 44 118 54 Q108 52 104 62 Q96 56 90 66 Q84 60 78 66 Z" fill="url(#w)" stroke="#2a1150" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M14 40 Q26 44 34 56 M114 40 Q102 44 94 56" fill="none" stroke="#2a1150" stroke-width="2" opacity="0.6"/>' +
      // Pointy ears and a round fuzzy body.
      '<path d="M44 40 L42 16 L58 32 Z M84 40 L86 16 L70 32 Z" fill="#7a48b8" stroke="#2a1150" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M48 36 L47 24 L54 32 Z M80 36 L81 24 L74 32 Z" fill="#ff9ccf"/>' +
      '<ellipse cx="64" cy="62" rx="28" ry="30" fill="url(#g)" stroke="#2a1150" stroke-width="4"/>' +
      '<ellipse cx="64" cy="76" rx="15" ry="12" fill="#c9a6f0" opacity="0.7"/>' +
      shine(50, 46) + eye(53, 58, 8.5, 1) + eye(75, 58, 8.5, -1) + blush(70, 20) +
      // A happy grin with two little fangs, and tiny feet.
      '<path d="M54 72 Q64 80 74 72" fill="none" stroke="#2a1150" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M57 74 l2 5 l2 -4 Z M67 74 l2 4 l2 -5 Z" fill="#fff" stroke="#2a1150" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M56 91 l-3 7 M60 92 l0 7 M68 92 l0 7 M72 91 l3 7" stroke="#2a1150" stroke-width="3" stroke-linecap="round"/>',
  ),
  frog: svg(
    radial('g', [[0, '#e8ffc0'], [0.45, '#8bd448'], [1, '#3d7f17']]) + radial('b', [[0, '#fffbe0'], [1, '#e8e3a0']], '50%', '30%'),
    shadow +
      // Big back legs folded at the sides, and front feet.
      '<path d="M22 100 Q6 92 14 74 Q24 62 36 76 Q40 92 30 102 Z" fill="#6cbf33" stroke="#24520c" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M106 100 Q122 92 114 74 Q104 62 92 76 Q88 92 98 102 Z" fill="#6cbf33" stroke="#24520c" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M8 106 q6 -6 12 -2 q4 -6 10 0 q4 4 -2 6 Z M120 106 q-6 -6 -12 -2 q-4 -6 -10 0 q-4 4 2 6 Z" fill="#8bd448" stroke="#24520c" stroke-width="2.5" stroke-linejoin="round"/>' +
      // A wide squat body with a pale belly.
      '<path d="M24 92 Q20 58 64 54 Q108 58 104 92 Q100 110 64 110 Q28 110 24 92 Z" fill="url(#g)" stroke="#24520c" stroke-width="4"/>' +
      '<ellipse cx="64" cy="94" rx="24" ry="12" fill="url(#b)" stroke="#24520c" stroke-width="2" opacity="0.95"/>' +
      '<circle cx="40" cy="74" r="4" fill="#4f9a22" opacity="0.6"/><circle cx="88" cy="78" r="3" fill="#4f9a22" opacity="0.6"/><circle cx="82" cy="66" r="2.5" fill="#4f9a22" opacity="0.6"/>' +
      // Eyes up on top in round bumps, and a huge smile.
      '<circle cx="44" cy="50" r="17" fill="url(#g)" stroke="#24520c" stroke-width="4"/><circle cx="84" cy="50" r="17" fill="url(#g)" stroke="#24520c" stroke-width="4"/>' +
      eye(44, 48, 10, 1) + eye(84, 48, 10, -1) + shine(36, 62) +
      '<path d="M36 76 Q64 96 92 76" fill="none" stroke="#24520c" stroke-width="4" stroke-linecap="round"/>' +
      blush(80, 34),
  ),
  spider: svg(
    radial('g', [[0, '#ffb3a1'], [0.45, '#e5533d'], [1, '#7a1a10']]) + radial('h', [[0, '#ffd2c4'], [1, '#b8321f']], '40%', '30%'),
    shadow +
      // Eight bendy legs, four a side.
      ['M40 70 Q18 54 8 66', 'M38 80 Q14 76 6 92', 'M40 90 Q20 98 16 114', 'M44 96 Q32 110 34 120',
        'M88 70 Q110 54 120 66', 'M90 80 Q114 76 122 92', 'M88 90 Q108 98 112 114', 'M84 96 Q96 110 94 120']
        .map(d => `<path d="${d}" fill="none" stroke="#3a0d07" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#c8402c" stroke-width="3.5" stroke-linecap="round"/>`).join('') +
      // A round body with a heart pattern, and a smaller head.
      '<ellipse cx="64" cy="84" rx="28" ry="24" fill="url(#g)" stroke="#3a0d07" stroke-width="4"/>' +
      '<path d="M64 98 C52 88 54 78 60 78 C62 78 64 80 64 82 C64 80 66 78 68 78 C74 78 76 88 64 98 Z" fill="#ffd54f" stroke="#7a1a10" stroke-width="2"/>' +
      '<circle cx="64" cy="50" r="22" fill="url(#h)" stroke="#3a0d07" stroke-width="4"/>' +
      shine(54, 40) + eye(55, 50, 7.5, 1) + eye(73, 50, 7.5, -1) +
      '<circle cx="47" cy="38" r="3" fill="#1d1d1d"/><circle cx="81" cy="38" r="3" fill="#1d1d1d"/>' +
      blush(60, 14) +
      '<path d="M57 63 Q64 68 71 63" fill="none" stroke="#3a0d07" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M60 64 l-1 5 M68 64 l1 5" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',
  ),
  splitter: svg(
    radial('g', [[0, '#d5fff4'], [0.45, '#4fdcbd'], [1, '#0f7a68']]) + radial('i', [[0, '#f0fffb'], [1, '#7ff0d6']]),
    shadow +
      // A see-through jelly with three little ones squashed inside, ready to get out.
      '<path d="M10 92 C8 66 20 50 34 44 C38 24 52 14 66 16 C84 16 94 28 96 44 C112 50 122 68 118 92 C116 110 98 113 64 113 C30 113 12 110 10 92 Z" fill="url(#g)" stroke="#07473c" stroke-width="4"/>' +
      '<circle cx="64" cy="44" r="21" fill="url(#i)" stroke="#0f7a68" stroke-width="2.5"/><circle cx="38" cy="82" r="21" fill="url(#i)" stroke="#0f7a68" stroke-width="2.5"/><circle cx="90" cy="82" r="21" fill="url(#i)" stroke="#0f7a68" stroke-width="2.5"/>' +
      eye(57, 42, 6, 1) + eye(71, 42, 6, -1) + eye(31, 80, 6, 1) + eye(45, 80, 6, -1) + eye(83, 80, 6, 1) + eye(97, 80, 6, -1) +
      '<path d="M58 54 Q64 59 70 54 M32 92 Q38 97 44 92 M84 92 Q90 97 96 92" fill="none" stroke="#07473c" stroke-width="3" stroke-linecap="round"/>' +
      shine(30, 58),
  ),
  mini: svg(
    radial('g', [[0, '#f0fffb'], [0.45, '#5fe6c8'], [1, '#12907a']]),
    shadow +
      `<path d="${blob}" fill="url(#g)" stroke="#07473c" stroke-width="6"/>` +
      shine(40, 48) + eye(46, 70, 14, 1) + eye(82, 70, 14, -1) + blush(92) +
      '<path d="M56 92 Q64 100 72 92" fill="none" stroke="#07473c" stroke-width="5" stroke-linecap="round"/>',
  ),
  boomBug: svg(
    radial('g', [[0, '#ffc1b0'], [0.45, '#f0402c'], [1, '#8a1208']]),
    shadow +
      // Six stubby legs, a round red body, and a fuse where a tail should be.
      '<path d="M26 92 l-14 10 M24 78 l-16 2 M34 104 l-8 12 M102 92 l14 10 M104 78 l16 2 M94 104 l8 12" stroke="#3a0d07" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M66 30 Q66 14 82 14 Q94 14 96 4" fill="none" stroke="#3a2a18" stroke-width="7" stroke-linecap="round"/><path d="M66 30 Q66 14 82 14 Q94 14 96 4" fill="none" stroke="#e8cf9a" stroke-width="3.5" stroke-linecap="round"/>' +
      '<circle cx="64" cy="72" r="42" fill="url(#g)" stroke="#3a0d07" stroke-width="4"/>' +
      '<rect x="52" y="24" width="24" height="12" rx="4" fill="#5d5148" stroke="#2a211b" stroke-width="3"/>' +
      '<circle cx="32" cy="60" r="6" fill="#5a0d06" opacity="0.75"/><circle cx="96" cy="60" r="6" fill="#5a0d06" opacity="0.75"/><circle cx="36" cy="92" r="5" fill="#5a0d06" opacity="0.75"/><circle cx="92" cy="92" r="5" fill="#5a0d06" opacity="0.75"/>' +
      shine(44, 46) + eye(50, 70, 11, 1) + eye(78, 70, 11, -1) +
      '<path d="M38 56 L58 60 M90 56 L70 60" stroke="#3a0d07" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M50 92 Q64 102 78 92 Z" fill="#fff" stroke="#3a0d07" stroke-width="3" stroke-linejoin="round"/>',
  ),
  mole: svg(
    radial('g', [[0, '#d7b79c'], [0.45, '#8d6248'], [1, '#432818']]) + radial('n', [[0, '#ffd1dc'], [1, '#e8708f']]),
    shadow +
      // Sitting in the hole it came out of: earth all round, big digging claws, dizzy eyes.
      '<ellipse cx="64" cy="106" rx="56" ry="16" fill="#5d4037" stroke="#2b1810" stroke-width="3.5"/><circle cx="14" cy="100" r="8" fill="#795548" stroke="#2b1810" stroke-width="2.5"/><circle cx="114" cy="101" r="9" fill="#795548" stroke="#2b1810" stroke-width="2.5"/>' +
      '<path d="M28 104 C20 58 38 24 64 24 C90 24 108 58 100 104 Q64 116 28 104 Z" fill="url(#g)" stroke="#2b1810" stroke-width="4"/>' +
      '<path d="M42 104 Q46 80 64 80 Q82 80 86 104 Q64 111 42 104 Z" fill="#e9cdb4" opacity="0.8"/>' +
      [24, 104].map(x => `<ellipse cx="${x}" cy="92" rx="15" ry="11" fill="#f3a8b8" stroke="#2b1810" stroke-width="3"/><path d="M${x - 10} 100 l-2 9 M${x} 102 l0 10 M${x + 10} 100 l2 9" stroke="#fffde7" stroke-width="5" stroke-linecap="round"/>`).join('') +
      shine(46, 40) + eye(48, 54, 9, 1) + eye(80, 54, 9, -1) +
      '<ellipse cx="64" cy="68" rx="13" ry="9" fill="url(#n)" stroke="#2b1810" stroke-width="3"/><circle cx="60" cy="65" r="2.5" fill="#fff"/>' +
      '<path d="M36 68 L18 64 M36 73 L18 76 M92 68 L110 64 M92 73 L110 76" stroke="#2b1810" stroke-width="2" stroke-linecap="round"/><rect x="58" y="78" width="12" height="9" rx="2" fill="#fff" stroke="#2b1810" stroke-width="2"/><path d="M64 78 L64 87" stroke="#2b1810" stroke-width="1.5"/>',
  ),
  witch: svg(
    radial('g', [[0, '#e2f7b0'], [0.45, '#8bc34a'], [1, '#33691e']]) + radial('r', [[0, '#b39ddb'], [1, '#4527a0']]) + radial('p', [[0, '#eaff8f'], [1, '#76c813']]),
    shadow +
      // A frog-like witch in a purple robe and a floppy hat, stirring a bubbling pot.
      '<path d="M24 108 Q24 66 54 62 Q86 66 86 108 Q56 116 24 108 Z" fill="url(#r)" stroke="#1f1147" stroke-width="4"/>' +
      '<ellipse cx="54" cy="58" rx="31" ry="22" fill="url(#g)" stroke="#1b3a0c" stroke-width="4"/>' +
      '<path d="M20 42 Q54 30 90 42 Q92 50 54 48 Q16 50 20 42 Z" fill="#4527a0" stroke="#1f1147" stroke-width="3.5"/><path d="M34 40 Q42 12 74 6 Q66 16 72 38 Q54 44 34 40 Z" fill="url(#r)" stroke="#1f1147" stroke-width="3.5" stroke-linejoin="round"/><path d="M35 38 Q54 42 72 36" fill="none" stroke="#ffd54f" stroke-width="5"/>' +
      eye(42, 56, 8, 1) + eye(68, 56, 8, 1) + '<path d="M36 69 Q54 80 74 69" fill="none" stroke="#1b3a0c" stroke-width="3.5" stroke-linecap="round"/><circle cx="33" cy="66" r="3" fill="#558b2f"/>' +
      '<path d="M72 78 L98 74" stroke="#1f1147" stroke-width="9" stroke-linecap="round"/><path d="M104 40 L94 88" stroke="#6d4c2f" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M72 88 L120 88 Q122 114 96 116 Q70 114 72 88 Z" fill="#37474f" stroke="#10181c" stroke-width="4"/><ellipse cx="96" cy="88" rx="25" ry="8" fill="url(#p)" stroke="#10181c" stroke-width="3.5"/>' +
      '<circle cx="86" cy="78" r="5" fill="#cbf078" stroke="#4d8a0f" stroke-width="2"/><circle cx="108" cy="72" r="6.5" fill="#cbf078" stroke="#4d8a0f" stroke-width="2"/><circle cx="113" cy="56" r="3.5" fill="#cbf078" stroke="#4d8a0f" stroke-width="1.5"/>',
  ),
  beetle: svg(
    radial('g', [[0, '#d6e8ff'], [0.4, '#4a7fe8'], [1, '#132a78']]) + radial('h', [[0, '#6f86c9'], [1, '#1c2752']]),
    shadow +
      '<path d="M22 72 L6 62 M20 86 L4 90 M28 100 L14 112 M106 72 L122 62 M108 86 L124 90 M100 100 L114 112" stroke="#0d1538" stroke-width="7" stroke-linecap="round"/>' +
      // A head with a branching horn, low under a shiny shell.
      '<path d="M58 34 L58 16 L44 6 M70 34 L70 16 L84 6 M58 16 L70 16" fill="none" stroke="#0d1538" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M16 88 C14 56 34 34 64 34 C94 34 114 56 112 88 C110 108 92 112 64 112 C36 112 18 108 16 88 Z" fill="url(#g)" stroke="#0d1538" stroke-width="4.5"/>' +
      '<path d="M64 34 L64 66" stroke="#0d1538" stroke-width="3.5"/><path d="M34 52 Q42 42 54 40" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="0.8"/>' +
      '<path d="M30 88 Q32 64 64 64 Q96 64 98 88 Q94 106 64 106 Q34 106 30 88 Z" fill="url(#h)" stroke="#0d1538" stroke-width="3.5"/>' +
      eye(50, 84, 10, 1) + eye(78, 84, 10, -1) +
      '<path d="M38 72 L58 78 M90 72 L70 78" stroke="#0d1538" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M56 99 L72 99" stroke="#d6e8ff" stroke-width="3.5" stroke-linecap="round"/>',
  ),
};

/** How far each kind's two other skins are turned round the colour wheel (degrees). Boom bugs stay reddish, and nothing looks like another kind. */
const TURN: Record<MonsterKind, [number, number] | null> = {
  slime: [110, 225], ghost: [100, -90], zombie: [45, -55], brute: [-50, 100], king: null, bat: [85, -60], frog: [-60, 110], spider: [-85, 115],
  splitter: [120, 40], mini: [120, 40], boomBug: [-30, 25], beetle: [-85, 60], mole: [-25, 190], witch: [-60, 75],
  // (Flight Survival's own; they have no picture here.)
  wasp: [-25, 150], jelly: [-110, 60], eye: [120, -120], gargoyle: [40, -60], phoenix: [-25, 190], dragon: [-110, 130], serpent: [110, -120],
};
/** How far a skin turns a kind's colours (degrees). */
export const turnOf = (kind: MonsterKind, skin: Skin): number => (skin === 'gold' || skin === 0 ? 0 : TURN[kind]?.[skin - 1] ?? 0);
const art = (kind: MonsterKind): string => (MONSTER_SVG as Partial<Record<MonsterKind, string>>)[kind] ?? MONSTER_SVG.bat;
/** The King only ever looks like himself. */
const only = (kind: MonsterKind, skin: Skin): Skin => (TURN[kind] ? skin : 0);
export function monsterSkin(kind: MonsterKind, skin: Skin): string {
  const s = only(kind, skin);
  return s === 'gold' ? gild(art(kind)) : s === 0 ? art(kind) : recolor(art(kind), TURN[kind]![s - 1]);
}
/** What it bursts into, in its own colour. */
export function monsterColor(kind: MonsterKind, skin: Skin): number {
  const s = only(kind, skin), base = BURST[kind].color;
  return s === 'gold' ? 0xffc107 : s === 0 ? base : parseInt(shiftHue(`#${base.toString(16).padStart(6, '0')}`, TURN[kind]![s - 1]).slice(1), 16);
}

/** Texture key for a monster's art. */
export const monsterTexture = (kind: MonsterKind, skin: Skin = 0) => { const s = only(kind, skin); return `monster-${kind}${s === 0 ? '' : `-${s}`}`; };
/** The art as a data URI the Phaser loader can rasterise. */
export const monsterDataUri = (kind: MonsterKind, skin: Skin = 0) => `data:image/svg+xml;base64,${btoa(monsterSkin(kind, skin))}`;

/** Per-kind idle motion: squash/stretch, bob and sway, from time t (s) and a per-monster phase. */
export function monsterPose(kind: MonsterKind, t: number, phase: number): { sx: number; sy: number; dy: number; rot: number; alpha: number } {
  const w = Math.sin(t * 6 + phase);
  switch (kind) {
    case 'slime': return { sx: 1 + w * 0.08, sy: 1 - w * 0.08, dy: 0, rot: 0, alpha: 1 };
    case 'king': return { sx: 1 + w * 0.05, sy: 1 - w * 0.05, dy: 0, rot: 0, alpha: 1 };
    case 'ghost': return { sx: 1, sy: 1, dy: Math.sin(t * 3 + phase) * 0.6, rot: Math.sin(t * 2 + phase) * 0.06, alpha: 0.88 };
    case 'zombie': return { sx: 1, sy: 1, dy: 0, rot: Math.sin(t * 3 + phase) * 0.09, alpha: 1 };
    case 'brute': return { sx: 1 + Math.max(0, w) * 0.04, sy: 1 - Math.max(0, w) * 0.05, dy: -Math.abs(Math.sin(t * 3 + phase)) * 0.4, rot: 0, alpha: 1 };
    // Flapping: the wings beat (squash across) while it bobs in the air.
    case 'bat': return { sx: 1 + Math.sin(t * 18 + phase) * 0.09, sy: 1 - Math.sin(t * 18 + phase) * 0.04, dy: 0.1 + Math.sin(t * 4 + phase) * 0.45, rot: Math.sin(t * 3 + phase) * 0.08, alpha: 1 };
    // Three of them pushing from inside: it wobbles both ways at once.
    case 'splitter': return { sx: 1 + w * 0.09, sy: 1 + Math.sin(t * 7.3 + phase) * 0.07, dy: 0, rot: Math.sin(t * 2.6 + phase) * 0.05, alpha: 1 };
    case 'mini': return { sx: 1 + w * 0.06, sy: 1 - w * 0.06, dy: -Math.abs(Math.sin(t * 8 + phase)) * 0.5, rot: 0, alpha: 1 };
    // Scurrying.
    case 'boomBug': return { sx: 1, sy: 1, dy: -Math.abs(Math.sin(t * 9 + phase)) * 0.2, rot: Math.sin(t * 12 + phase) * 0.07, alpha: 1 };
    // Dizzy; stirring.
    case 'mole': return { sx: 1, sy: 1 + w * 0.03, dy: 0, rot: Math.sin(t * 5 + phase) * 0.09, alpha: 1 };
    case 'witch': return { sx: 1 + w * 0.03, sy: 1 - w * 0.03, dy: 0, rot: Math.sin(t * 2.4 + phase) * 0.06, alpha: 1 };
    case 'beetle': return { sx: 1, sy: 1, dy: 0, rot: Math.sin(t * 4 + phase) * 0.03, alpha: 1 };
    // A frog breathes: a slow puff of the throat.
    case 'frog': return { sx: 1 + Math.max(0, Math.sin(t * 2.5 + phase)) * 0.06, sy: 1 - Math.max(0, Math.sin(t * 2.5 + phase)) * 0.04, dy: 0, rot: 0, alpha: 1 };
    // A spider scuttles: quick little shakes.
    case 'spider': return { sx: 1, sy: 1 + Math.sin(t * 14 + phase) * 0.03, dy: Math.abs(Math.sin(t * 7 + phase)) * 0.15, rot: Math.sin(t * 14 + phase) * 0.04, alpha: 1 };
    default: return { sx: 1, sy: 1, dy: 0, rot: 0, alpha: 1 };
  }
}
