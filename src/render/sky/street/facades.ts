import * as THREE from 'three';
import { LIE, box, melt, rod, tint } from '../shapes';

// ── Upper floors: a bay 4 m wide, one floor (3.2 m) high, the old wall at z = 0 and the street at +z ─────────────
type Bay = { wall: THREE.BufferGeometry; accent: THREE.BufferGeometry | null; trim: THREE.BufferGeometry; glass: THREE.BufferGeometry };
const T = 0.17, FRAME = 0xf0ebdf, IRON = 0x22262a, LEAF = [0x4d7a3c, 0x63924a, 0x3d6833];
/** A wall with holes in it ([left, right, bottom, top], left to right). */
function pierced(holes: [number, number, number, number][]): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], put = (x0: number, x1: number, y0: number, y1: number) => { if (x1 - x0 > 0.004 && y1 - y0 > 0.004) out.push(box(0xffffff, x1 - x0, y1 - y0, T, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: T / 2 })); };
  let x = -2; for (const [a, b, y0, y1] of holes) { put(x, a, 0, 3.2); put(a, b, 0, y0); put(a, b, y1, 3.2); x = b; } put(x, 2, 0, 3.2);
  return out;
}
const pane = (x0: number, x1: number, y0: number, y1: number) => box(0x2c3b44, x1 - x0, y1 - y0, 0.02, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: 0.035 });
/** A frame round a hole, with bars, a sill below and half a curtain inside. */
function sash([x0, x1, y0, y1]: [number, number, number, number], o: { c?: number; v?: number; h?: number[]; sill?: boolean; curtain?: number } = {}): THREE.BufferGeometry[] {
  const c = o.c ?? FRAME, w = x1 - x0, m = (x0 + x1) / 2, my = (y0 + y1) / 2, F = 0.06, out = [box(c, F, y1 - y0, 0.09, { x: x0 + F / 2, y: my, z: 0.085 }), box(c, F, y1 - y0, 0.09, { x: x1 - F / 2, y: my, z: 0.085 }), box(c, w, F, 0.09, { x: m, y: y1 - F / 2, z: 0.085 }), box(c, w, F, 0.09, { x: m, y: y0 + F / 2, z: 0.085 })];
  for (let i = 1; i <= (o.v ?? 1); i++) out.push(box(c, 0.045, y1 - y0, 0.06, { x: x0 + (w * i) / ((o.v ?? 1) + 1), y: my, z: 0.075 })); for (const k of o.h ?? []) out.push(box(c, w, 0.04, 0.06, { x: m, y: y0 + (y1 - y0) * k, z: 0.075 }));
  if (o.sill !== false) out.push(box(0xd9d3c5, w + 0.22, 0.07, 0.3, { x: m, y: y0 - 0.035, z: 0.19 }), box(0xe4dfd2, w + 0.16, 0.1, 0.23, { x: m, y: y1 + 0.07, z: 0.14 }));
  if (o.curtain !== undefined) for (let i = 0; i < 5; i++) out.push(box([0xd9cdb6, 0xc9bda6][i % 2], (w * 0.4) / 5, y1 - y0 - 0.08, 0.012, { x: (o.curtain > 0 ? x1 - w * 0.4 : x0) + (w * 0.4 * (i + 0.5)) / 5, y: my, z: 0.05 + (i % 2) * 0.007 }));
  return out;
}
const louvre = (x: number, y0: number, y1: number, w = 0.5, c = 0xffffff) => [box(c, w, y1 - y0, 0.035, { x, y: (y0 + y1) / 2, z: T + 0.03 }), ...Array.from({ length: Math.floor((y1 - y0 - 0.2) / 0.09) }, (_, i) => box(c, w - 0.12, 0.055, 0.03, { x, y: y0 + 0.14 + i * 0.09, z: T + 0.052, rx: 0.5 }))];
/** A potted plant: slim leaves fanning out, some with a flower on top. */
export const sprout = (x: number, y: number, z: number, size: number, bloom?: number) => Array.from({ length: 15 }, (_, k) => {
  const ring = k % 3, a = k * 2.4, tip = bloom !== undefined && k % 4 === 0, h = size * (0.62 + ring * 0.14);
  return tint(new THREE.OctahedronGeometry(1).scale(size * 0.13, h / 2, size * 0.035).translate(0, h / 2, 0).rotateZ(-(1.05 - ring * 0.38)).rotateY(a), tip ? bloom : LEAF[k % 3], { x, y, z });
});
const pot = (x: number, y: number, z: number, i: number) => [rod(0xa4593a, 0.11, 0.085, 0.2, { x, y: y + 0.1, z }, 10), ...sprout(x, y + 0.18, z, 0.3, i % 2 ? 0xd9486a : undefined)];
const rail = (w: number, y: number, z: number, c = IRON) => [box(c, w, 0.045, 0.045, { y: y + 0.98, z }), box(c, w, 0.03, 0.03, { y: y + 0.12, z }), ...Array.from({ length: Math.round(w / 0.13) + 1 }, (_, i) => rod(c, 0.011, 0.011, 0.88, { x: -w / 2 + (i * w) / Math.round(w / 0.13), y: y + 0.55, z }, 5)), ...[-1, 1].flatMap(s => [box(c, 0.045, 0.045, z - T, { x: (s * w) / 2, y: y + 0.98, z: (z + T) / 2 }), ...[0.3, 0.6].map(k => rod(c, 0.011, 0.011, 0.88, { x: (s * w) / 2, y: y + 0.55, z: T + (z - T) * k }, 5))])];
const G = (l: THREE.BufferGeometry[]) => melt(l, true);
const BAYS: (() => Bay)[] = [
  // Two windows with louvred shutters.
  () => { const h: [number, number, number, number][] = [[-1.35, -0.45, 0.85, 2.55], [0.45, 1.35, 0.85, 2.55]]; return { wall: G(pierced(h)), accent: G([-1.62, -0.18, 0.18, 1.62].flatMap(x => louvre(x, 0.85, 2.55, 0.46))), trim: G(h.flatMap((r, i) => sash(r, { h: [0.62], curtain: i ? 1 : undefined }))), glass: G(h.map(r => pane(...r))) }; },
  // A balcony with an iron railing, pots and a glass door.
  () => { const h: [number, number, number, number][] = [[-0.85, 0.85, 0.1, 2.55]]; return { wall: G([...pierced(h), box(0xffffff, 3.3, 0.16, 0.95, { y: 0.02, z: T + 0.47 }), ...[-1.35, 1.35].map(x => box(0xffffff, 0.14, 0.3, 0.6, { x, y: -0.2, z: T + 0.3 }))]), accent: G([-1.13, 1.13].flatMap(x => louvre(x, 0.1, 2.55, 0.5))), trim: G([...sash(h[0], { v: 1, h: [0.3, 0.78], sill: false, curtain: 1 }), ...rail(3.2, 0.08, T + 0.88), ...pot(-1.3, 0.1, T + 0.62, 1), ...pot(1.25, 0.1, T + 0.6, 2), ...pot(0.95, 0.1, T + 0.66, 3)]), glass: G([pane(...h[0])]) }; },
  // A wide modern window.
  () => { const h: [number, number, number, number][] = [[-1.72, 1.72, 0.75, 2.6]]; return { wall: G([...pierced(h), box(0xffffff, 0.24, 3.2, 0.3, { x: -1.9, y: 1.6, z: 0.15 })]), accent: null, trim: G([...sash(h[0], { c: 0x545d63, v: 3, h: [0.3], curtain: -1 }), box(0xc9ced0, 3.5, 0.02, 0.2, { y: 0.77, z: 0.12 })]), glass: G([pane(...h[0])]) }; },
  // Arched windows with a keystone and a little iron rail.
  () => { const h: [number, number, number, number][] = [[-1.3, -0.4, 0.5, 2.45], [0.4, 1.3, 0.5, 2.45]], arc = (x: number) => [tint(new THREE.TorusGeometry(0.5, 0.07, 6, 18, Math.PI), 0xeee8da, { x, y: 2.42, z: T + 0.03 }), tint(new THREE.CircleGeometry(0.46, 18, 0, Math.PI), 0x3a4a52, { x, y: 2.42, z: T + 0.012 }), box(0xeee8da, 0.14, 0.24, 0.12, { x, y: 2.95, z: T + 0.05 }), ...[0.5, 1.05, 1.57, 2.1, 2.64].map(a => box(0xeee8da, 0.44, 0.03, 0.03, { x: x + Math.cos(a) * 0.22, y: 2.42 + Math.sin(a) * 0.22, z: T + 0.03, rz: a }))]; return { wall: G(pierced(h)), accent: null, trim: G([...h.flatMap(r => sash(r, { h: [0.5], curtain: 1 })), ...[-0.85, 0.85].flatMap(x => [...arc(x), box(IRON, 1, 0.035, 0.035, { x, y: 1.3, z: T + 0.14 }), box(IRON, 1, 0.025, 0.025, { x, y: 0.66, z: T + 0.14 }), ...Array.from({ length: 9 }, (_, i) => rod(IRON, 0.009, 0.009, 0.64, { x: x - 0.48 + i * 0.12, y: 0.98, z: T + 0.14 }, 5))])]), glass: G(h.map(r => pane(...r))) }; },
  // Windows behind a steel cage, washing on a pole, a small awning.
  () => { const h: [number, number, number, number][] = [[-1.45, 0.75, 0.8, 2.45]]; return { wall: G(pierced(h)), accent: G([box(0xffffff, 2.6, 0.03, 0.85, { x: -0.35, y: 2.72, z: T + 0.4, rx: 0.3 })]), trim: G([...sash(h[0], { c: 0x7b868c, v: 2, h: [0.7], curtain: -1 }), ...[0.72, 1.55, 2.4].map(y => box(0x9aa4a9, 2.4, 0.03, 0.03, { x: -0.35, y, z: T + 0.5 })), ...Array.from({ length: 13 }, (_, i) => rod(0x9aa4a9, 0.01, 0.01, 1.7, { x: -1.55 + i * 0.2, y: 1.56, z: T + 0.5 }, 4)), box(0x8a9297, 2.4, 0.03, 0.5, { x: -0.35, y: 0.71, z: T + 0.25 }), ...pot(-1.2, 0.72, T + 0.3, 1), ...pot(0.4, 0.72, T + 0.28, 3), rod(STEEL, 0.014, 0.014, 1.2, { x: 1.4, y: 2.3, z: T + 0.45, rz: LIE }, 6), ...[0xd8dde0, 0xc9584a, 0x4f7f9c, 0xe6d9b8].map((c, i) => box(c, 0.24, 0.5 + (i % 2) * 0.15, 0.03, { x: 0.98 + i * 0.29, y: 2.03 - (i % 2) * 0.07, z: T + 0.45 }))]), glass: G([pane(...h[0])]) }; },
  // Dark timber: folding shutters between posts behind a turned balustrade.
  () => { const W = 0x5e3b25, D = 0x43291a, h: [number, number, number, number][] = [[-1.8, 1.8, 0.15, 2.6]]; return { wall: G(pierced(h)), accent: null, trim: G([box(D, 3.6, 2.45, 0.03, { y: 1.37, z: 0.03 }), ...[-1.8, -0.6, 0.6, 1.8].map(x => box(W, 0.13, 2.5, 0.2, { x, y: 1.36, z: 0.12 })), box(W, 3.75, 0.14, 0.24, { y: 2.62, z: 0.13 }), box(W, 3.75, 0.12, 0.3, { y: 0.12, z: 0.18 }), ...[-1.45, -0.95, -0.25, 0.25, 0.95, 1.45].flatMap((x, i) => louvre(x, 0.3, 2.5, 0.44, i % 2 ? 0x6b452c : 0x734b30).map(g => g.translate(0, 0, -0.1))), box(W, 3.7, 0.07, 0.09, { y: 1.02, z: T + 0.16 }), ...Array.from({ length: 19 }, (_, i) => rod(0x7a5034, 0.022, 0.028, 0.8, { x: -1.74 + i * 0.193, y: 0.6, z: T + 0.16 }, 6))]), glass: G([box(0x20150e, 0.01, 0.01, 0.01, { y: 1, z: 0.02 })]) }; },
];
const STEEL = 0x9aa4a9;
let bays: Bay[] | null = null;
export const baysOf = () => (bays ??= BAYS.map(f => f()));
export const WALL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }), WOODWORK = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), PANE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.55 });

// ── Old wooden shopfronts ──────────────────────────────────────────────────────────────────────────────────────
export const WOOD_SHOPS: { name: [string, string]; fill: 'silk' | 'lanterns' | 'tea' | 'shut' }[] = [{ name: ['LỤA', 'SILK'], fill: 'silk' }, { name: ['ĐÈN LỒNG', 'LANTERNS'], fill: 'lanterns' }, { name: ['TRÀ QUÁN', 'TEA HOUSE'], fill: 'tea' }, { name: ['MAY ĐO', 'TAILOR'], fill: 'silk' }, { name: ['NHÀ CỔ', 'OLD HOUSE'], fill: 'shut' }];
const SILK = [0xc8372f, 0xe0a32e, 0x2f8a7c, 0xc95a8a, 0x5a4a9a, 0xe9dfc8, 0x3f6fb0, 0x7fa83c];
export function woodBody(fill: (typeof WOOD_SHOPS)[number]['fill'], k: number): THREE.BufferGeometry {
  const W = 0x96643f, L = 0xad7850, D = 0x644027, P: THREE.BufferGeometry[] = [box(D, 4, 0.62, 0.05, { y: 3.08, z: 0.035 }), box(0x1a110b, 3.7, 2.55, 0.02, { y: 1.35, z: 0.02 }), box(0x8a8378, 4, 0.14, 0.42, { y: 0.07, z: 0.21 }), box(D, 4, 0.2, 0.32, { y: 2.62, z: 0.17 }), box(W, 4, 0.09, 0.4, { y: 2.76, z: 0.2 })];
  for (const x of [-1.9, -0.72, 0.72, 1.9]) P.push(rod(W, 0.09, 0.1, 2.5, { x, y: 1.38, z: 0.2 }, 14), rod(0x9a9184, 0.15, 0.17, 0.16, { x, y: 0.2, z: 0.2 }, 14), box(L, 0.36, 0.09, 0.12, { x, y: 2.46, z: 0.24 }));
  const planks = (x: number) => { for (let i = 0; i < 6; i++) P.push(box([W, L, 0x855539][(i + k) % 3], 0.165, 2.3, 0.05, { x: x - 0.44 + i * 0.175, y: 1.32, z: 0.13 })); P.push(box(D, 1.06, 0.07, 0.06, { x, y: 0.75, z: 0.17 }), box(D, 1.06, 0.07, 0.06, { x, y: 1.95, z: 0.17 })); };
  if (fill === 'shut') { planks(-1.31); planks(1.31); for (const s of [-1, 1]) P.push(box(L, 0.62, 2.3, 0.07, { x: s * 0.33, y: 1.32, z: 0.13 }), box(D, 0.44, 0.7, 0.03, { x: s * 0.33, y: 1.8, z: 0.175 }), box(D, 0.44, 0.7, 0.03, { x: s * 0.33, y: 0.8, z: 0.175 }), tint(new THREE.TorusGeometry(0.06, 0.014, 6, 14), 0xc9a24a, { x: s * 0.1, y: 1.3, z: 0.19 })); }
  else { planks(k % 2 ? 1.31 : -1.31); const at = k % 2 ? [-1.31, 0] : [1.31, 0]; for (const [n, x] of at.entries()) {
    P.push(box(0xffd58a, 0.9, 0.5, 0.01, { x, y: 2.1, z: 0.035 }));
    if (fill === 'silk') for (let i = 0; i < 6; i++) P.push(box(SILK[(i * 3 + n + k) % 8], 0.15, 1.35, 0.04 + (i % 2) * 0.02, { x: x - 0.42 + i * 0.17, y: 1.65, z: 0.12 }), box(SILK[(i * 5 + n) % 8], 0.16, 0.09, 0.3, { x: x - 0.42 + i * 0.17, y: 0.86, z: 0.2 }));
    if (fill === 'lanterns') for (let i = 0; i < 6; i++) { const r = 0.13 + (i % 3) * 0.03; P.push(tint(new THREE.SphereGeometry(r, 14, 10).scale(1, 1.15, 1), SILK[(i + n * 3) % 8], { x: x - 0.36 + (i % 3) * 0.36, y: 2 - Math.floor(i / 3) * 0.52, z: 0.22 }), rod(0xc9a24a, 0.03, 0.03, 0.05, { x: x - 0.36 + (i % 3) * 0.36, y: 2 - Math.floor(i / 3) * 0.52 - r * 1.2, z: 0.22 }, 8)); }
    if (fill === 'tea') { P.push(box(L, 1, 0.06, 0.4, { x, y: 0.9, z: 0.32 }), box(W, 0.94, 0.75, 0.05, { x, y: 0.52, z: 0.45 })); for (let i = 0; i < 4; i++) P.push(tint(new THREE.SphereGeometry(0.075, 12, 9), [0xe9e2d2, 0x5a7a8a][i % 2], { x: x - 0.33 + i * 0.22, y: 1, z: 0.32 })); }
  } if (fill === 'tea') for (const x of [-1.2, 1.2]) P.push(box(L, 0.6, 0.05, 0.6, { x, y: 0.55, z: 1.2 }), rod(W, 0.05, 0.08, 0.53, { x, y: 0.27, z: 1.2 }, 8), ...[-0.5, 0.5].map(o => rod(W, 0.15, 0.13, 0.32, { x: x + o, y: 0.16, z: 1.2 }, 10))); }
  for (const x of [-1.32, 1.32]) P.push(tint(new THREE.SphereGeometry(0.2, 16, 12).scale(1, 1.15, 1), SILK[(k + (x > 0 ? 1 : 0)) % 3], { x, y: 2.25, z: 0.62 }), rod(0xc9a24a, 0.05, 0.05, 0.05, { x, y: 2.49, z: 0.62 }, 8), rod(0xc9a24a, 0.05, 0.05, 0.05, { x, y: 2.01, z: 0.62 }, 8), rod(0xc8372f, 0.012, 0.022, 0.22, { x, y: 1.88, z: 0.62 }, 6));
  P.push(...pot(1.75, 0.02, 0.75, 1), ...pot(-1.75, 0.02, 0.75, 2));
  return melt(P, true);
}
export const woodSign = () => new THREE.BoxGeometry(1.9, 0.42, 0.07).translate(0, 2.98, 0.42);

