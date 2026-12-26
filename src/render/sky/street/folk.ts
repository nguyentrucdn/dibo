import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pool, picture } from '../bits';
import { LIE, box, loft, melt, rod, tint, type Rib } from '../shapes';

/** People with joints, cars and scooters for street level. Everything faces +x, up is +y, right is +z. Metres. */
export const GLOSS = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.12 });
export const TRIM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25 }), CLOTH = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
export const shiny = (map: THREE.Texture) => { for (const [m, k] of [[GLOSS, 0.9], [TRIM, 1]] as const) { m.envMap = map; m.envMapIntensity = k; } };
const orb = (c: number, r: number, p = {}, s: [number, number, number] = [1, 1, 1]) => tint(new THREE.SphereGeometry(r, 20, 14).scale(...s), c, p);
const WHITE = 0xffffff, DARK = 0x191c1f, STEEL = 0xaab2b7, GLASS = 0x10171c, LAMP = 0xfff6dc, RED = 0xc4161c, AMBER = 0xf08a1d;

type P = [number, number];
/** A side view, `w` wide, with rounded edges; `slim(x, y)`: how much narrower it gets there. */
export function hull(pts: P[], w: number, c: number, o: { bevel?: number; holes?: [number, number, number][]; slim?: (x: number, y: number) => number; z?: number; curve?: boolean } = {}): THREE.BufferGeometry {
  const s = new THREE.Shape(), b = o.bevel ?? 0.05; if (o.curve) { s.moveTo(...pts[0]); s.splineThru(pts.slice(1).concat([pts[0]]).map(p => new THREE.Vector2(...p))); } else s.setFromPoints(pts.map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, w - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, b - w / 2);
  const a = g.attributes.position; for (let i = 0; i < a.count; i++) { a.setZ(i, a.getZ(i) * (o.slim?.(a.getX(i), a.getY(i)) ?? 1) + (o.z ?? 0)); }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); return tint(toCreasedNormals(mergeVertices(g, 0.0008), 0.95), c);
}
/** Round wheel arches in the bottom of a side view, going forwards. */
const arch = (x: number, y: number, r: number): P[] => Array.from({ length: 11 }, (_, i) => { const a = Math.PI - (i / 10) * Math.PI; return [x + Math.cos(a) * r, y + Math.sin(a) * r] as P; });

// ── Cars ───────────────────────────────────────────────────────────────────────────────────────────────────────
type CarDef = { front: number; back: number; r: number; w: number; low: P[]; top: P[]; side: P[][]; screen: [P, P]; rear: [P, P]; taxi?: true };
/** `low`: the body from its back bumper over the bonnet; `top`: the cabin; `side`: its windows; `screen`, `rear`: the glass in front and behind, bottom to top. */
export const CARS: CarDef[] = [
  { front: 1.22, back: -1.22, r: 0.31, w: 1.72, low: [[-1.93, 0.36], [-1.97, 0.62], [-1.93, 0.9], [-1.7, 0.97], [0.85, 0.96], [1.45, 0.86], [1.84, 0.72], [1.95, 0.52], [1.92, 0.33]],
    top: [[-1.84, 0.93], [-1.62, 1.36], [-1.35, 1.47], [-0.3, 1.49], [0.12, 1.42], [0.98, 0.93]], side: [[[-1.55, 1.0], [-1.45, 1.32], [-1.22, 1.38], [-0.5, 1.4], [-0.5, 1.0]], [[-0.42, 1.0], [-0.42, 1.4], [0.05, 1.35], [0.68, 1.0]]], screen: [[0.9, 0.99], [0.16, 1.41]], rear: [[-1.8, 1.02], [-1.64, 1.33]] },
  { front: 1.36, back: -1.36, r: 0.32, w: 1.78, low: [[-2.24, 0.36], [-2.28, 0.62], [-2.24, 0.88], [-2.0, 0.97], [-1.3, 0.99], [0.95, 0.95], [1.65, 0.86], [2.1, 0.72], [2.23, 0.52], [2.2, 0.33]],
    top: [[-1.72, 0.96], [-1.0, 1.4], [-0.6, 1.46], [0.0, 1.45], [0.32, 1.38], [1.12, 0.93]], side: [[[-1.35, 1.01], [-0.92, 1.31], [-0.35, 1.37], [-0.35, 1.01]], [[-0.27, 1.01], [-0.27, 1.37], [0.22, 1.32], [0.82, 1.0]]], screen: [[1.04, 0.98], [0.36, 1.37]], rear: [[-1.62, 1.03], [-1.04, 1.38]], taxi: true },
  { front: 1.42, back: -1.38, r: 0.35, w: 1.86, low: [[-2.18, 0.42], [-2.22, 0.75], [-2.19, 1.05], [-2.05, 1.12], [1.05, 1.08], [1.75, 1.0], [2.12, 0.86], [2.22, 0.62], [2.18, 0.4]],
    top: [[-2.12, 1.08], [-2.0, 1.72], [-1.75, 1.82], [-0.2, 1.84], [0.25, 1.76], [1.22, 1.05]], side: [[[-1.95, 1.17], [-1.86, 1.66], [-1.22, 1.7], [-1.22, 1.17]], [[-1.14, 1.17], [-1.14, 1.71], [-0.32, 1.72], [-0.32, 1.17]], [[-0.24, 1.17], [-0.24, 1.72], [0.18, 1.67], [0.86, 1.15]]], screen: [[1.12, 1.12], [0.28, 1.74]], rear: [[-2.11, 1.2], [-2.02, 1.66]] },
];
export function carOf(d: CarDef): { paint: THREE.BufferGeometry; trim: THREE.BufferGeometry; wheels: [number, number][]; r: number } {
  const nose = d.low[d.low.length - 2][0], tail = d.low[1][0], belt = d.top[0][1], roof = Math.max(...d.top.map(p => p[1])), H = d.w / 2;
  // Narrower towards both ends, and the cabin leans in to the roof.
  const plan = (x: number) => 1 - 0.13 * Math.max(0, (x - nose + 0.75) / 0.75) ** 2 - 0.08 * Math.max(0, (tail + 0.5 - x) / 0.5) ** 2, lean = (y: number) => 0.93 - 0.17 * Math.max(0, (y - belt) / (roof - belt)), slim = (x: number, y: number) => plan(x) * (y > belt ? lean(y) : 0.965 + 0.035 * Math.min(1, Math.max(0, (y - 0.3) / 0.25)));
  const y0 = 0.27, bottom: P[] = [[d.low[d.low.length - 1][0], y0], ...arch(d.front, d.r, d.r + 0.065).reverse().filter(p => p[1] >= y0), ...arch(d.back, d.r, d.r + 0.065).reverse().filter(p => p[1] >= y0), [d.low[0][0], y0]];
  const paint = [hull([...d.low, ...bottom], d.w, WHITE, { bevel: 0.07, slim }), hull(d.top, d.w * 0.995, WHITE, { bevel: 0.075, slim: (x, y) => plan(x) * lean(y) })], trim: THREE.BufferGeometry[] = [];
  const zAt = (x: number, y: number) => H * 0.995 * plan(x) * lean(y);
  // Windows: thin dark panes laid on the leaning cabin, a bright line under them.
  for (const pane of d.side) for (const s of [-1, 1]) { const g = new THREE.ShapeGeometry(new THREE.Shape(pane.map(p => new THREE.Vector2(...p)))), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, s * (zAt(a.getX(i), a.getY(i)) + 0.006)); if (s < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, t); } } g.deleteAttribute('normal'); g.computeVertexNormals(); trim.push(tint(g, GLASS)); }
  const pane = ([a, b]: [P, P], out: number) => { const q = (p: P, s: number): [number, number, number] => [p[0] + out, p[1] + 0.012, s * (zAt(p[0], p[1]) - 0.11)], v = [q(a, -1), q(a, 1), q(b, 1), q(b, -1)], pos = (out > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).flatMap(i => v[i]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); trim.push(tint(g, GLASS)); };
  pane(d.screen, 0.022); pane(d.rear, -0.022);
  const yb = d.low[1][1], yl = d.low[d.low.length - 3][1] - 0.06;
  for (const s of [-1, 1]) {
    trim.push(orb(LAMP, 0.15, { x: nose - 0.135, y: yl, z: s * (H - 0.33) }, [1, 0.62, 1.25]), orb(DARK, 0.165, { x: nose - 0.185, y: yl, z: s * (H - 0.33) }, [1, 0.72, 1.3]), box(RED, 0.09, 0.24, 0.2, { x: tail + 0.055, y: yb + 0.2, z: s * (H - 0.27) }), box(AMBER, 0.09, 0.07, 0.2, { x: tail + 0.052, y: yb + 0.045, z: s * (H - 0.27) }));
    const mx = d.screen[0][0] - 0.12; paint.push(orb(WHITE, 0.1, { x: mx, y: belt + 0.12, z: s * (H + 0.06) }, [0.75, 0.75, 1])); trim.push(box(DARK, 0.05, 0.04, 0.14, { x: mx + 0.02, y: belt + 0.06, z: s * (H - 0.03) }), box(DARK, d.front - d.back - 2 * d.r - 0.2, 0.1, 0.06, { x: (d.front + d.back) / 2, y: 0.31, z: s * (H - 0.03) }));
    // Door gaps and handles.
    for (const p of d.side.slice(0, 2)) { const x = p[p.length - 1][0] + 0.04; trim.push(box(0x2a2e31, 0.012, belt - 0.42, 0.006, { x, y: (belt + 0.42) / 2, z: s * (H * plan(x) * 0.985 + 0.002) }), box(STEEL, 0.17, 0.028, 0.03, { x: x - 0.2, y: belt - 0.1, z: s * (H * plan(x) * 0.985 + 0.012) })); }
  }
  trim.push(box(DARK, 0.06, 0.17, d.w * 0.5, { x: nose - 0.0, y: yb - 0.05 }), ...[0, 1, 2].map(i => box(STEEL, 0.065, 0.012, d.w * 0.48, { x: nose + 0.002, y: yb - 0.1 + i * 0.05 })), box(DARK, 0.07, 0.13, d.w * 0.8, { x: nose - 0.06, y: 0.36 }), box(DARK, 0.07, 0.15, d.w * 0.8, { x: tail + 0.055, y: 0.4 }), box(0xf3f3ec, 0.02, 0.11, 0.48, { x: tail - 0.012, y: yb + 0.08 }), box(0xf3f3ec, 0.02, 0.1, 0.46, { x: nose + 0.03, y: 0.42 }), box(DARK, d.front - d.back + 1, 0.12, d.w * 0.8, { x: 0, y: 0.25 }));
  // Lenses, fog lamps, wipers, a badge, an aerial, handles' shadows and dark wheel wells.
  for (const s of [-1, 1]) { trim.push(orb(0xffffff, 0.05, { x: nose - 0.01, y: yl, z: s * (H - 0.31) }, [0.6, 1, 1]), box(0xdfe9f0, 0.02, 0.015, 0.24, { x: nose - 0.03, y: yl + 0.075, z: s * (H - 0.34) }), orb(0xe9eef0, 0.045, { x: nose - 0.02, y: 0.4, z: s * (H - 0.34) }, [0.6, 1, 1]), box(0xffffff, 0.095, 0.05, 0.2, { x: tail + 0.054, y: yb + 0.105, z: s * (H - 0.27) }), rod(0x8d9498, 0.03, 0.03, 0.1, { x: tail + 0.02, y: 0.31, z: s * 0.5, rz: LIE }, 10)); for (const x of [d.front, d.back]) trim.push(rod(0x0b0c0d, d.r + 0.055, d.r + 0.055, 0.3, { x, y: d.r, z: s * (H - 0.24), rx: LIE }, 22)); }
  const [sa, sb] = d.screen, slope = Math.atan2(sb[1] - sa[1], sb[0] - sa[0]); trim.push(...[-0.32, 0.2].map(z => box(0x0c0d0e, 0.42, 0.012, 0.014, { x: sa[0] - 0.12, y: sa[1] + 0.1, z, rz: slope, ry: 0.5 })), rod(DARK, 0.004, 0.007, 0.3, { x: d.rear[1][0] + 0.25, y: roof + 0.13, rz: 0.5 }, 5), rod(0xdfe4e7, 0.045, 0.045, 0.02, { x: nose + 0.02, y: yb - 0.02, rz: LIE }, 18), rod(0xdfe4e7, 0.04, 0.04, 0.02, { x: tail - 0.01, y: yb + 0.27, rz: LIE }, 18), box(0x3a4045, 0.03, 0.03, d.w * 0.55, { x: d.rear[1][0] - 0.02, y: d.rear[1][1] + 0.05 }));
  if (d === CARS[2]) trim.push(...[-1, 1].map(s => box(0x9aa2a7, 2, 0.035, 0.04, { x: -0.9, y: roof + 0.05, z: s * (H * 0.72) })));
  if (d.taxi) trim.push(...[-1, 1].flatMap(s => Array.from({ length: 18 }, (_, i) => box(i % 2 ? 0x17191b : 0xf4f4ee, 0.12, 0.06, 0.006, { x: -1.02 + i * 0.12, y: 0.66 + 0, z: s * (H * 0.985 + 0.004) }))),box(0xf6f1da, 0.16, 0.15, 0.5, { x: -0.25, y: roof + 0.06 }), box(0x1f8a4c, 0.17, 0.05, 0.51, { x: -0.25, y: roof + 0.06 }));
  return { paint: melt(paint, true), trim: melt(trim, true), wheels: [[d.front, H - 0.12], [d.front, -H + 0.12], [d.back, H - 0.12], [d.back, -H + 0.12]], r: d.r };
}
/** A small delivery truck: its cab takes the colour, the box behind is white. */
function truck(): ReturnType<typeof carOf> {
  const cab = (_x: number, y: number) => 1 - 0.1 * Math.max(0, (y - 1.15) / 0.95), paint = [hull([[0.85, 0.5], [2.35, 0.5], [2.4, 1.02], [2.28, 1.2], [1.96, 2.02], [1.8, 2.12], [0.85, 2.12]], 1.84, WHITE, { bevel: 0.08, slim: cab }), ...[-1, 1].map(s => orb(WHITE, 0.09, { x: 2.18, y: 1.45, z: s * 1.1 }, [0.5, 1.7, 0.9]))];
  const trim = [hull([[-2.55, 0.78], [0.74, 0.78], [0.74, 2.5], [-2.55, 2.5]], 1.96, 0xf1f0ea, { bevel: 0.035 }), box(0x2b2f32, 4.7, 0.14, 0.8, { x: -0.2, y: 0.62 }), box(0x2c7a4e, 3.1, 0.24, 1.975, { x: -0.9, y: 1.15 }), ...Array.from({ length: 9 }, (_, i) => box(0xd9d8d0, 0.02, 1.62, 1.972, { x: -2.3 + i * 0.35, y: 1.64 })),
    box(GLASS, 0.02, 0.86, 1.5, { x: 2.155, y: 1.6, rz: 0.38 }), ...[-1, 1].flatMap(s => [box(GLASS, 0.82, 0.62, 0.01, { x: 1.45, y: 1.62, z: s * 0.885, rx: s * -0.1 }), box(LAMP, 0.05, 0.16, 0.3, { x: 2.43, y: 0.82, z: s * 0.66 }), box(AMBER, 0.05, 0.16, 0.09, { x: 2.41, y: 0.82, z: s * 0.86 }), box(RED, 0.05, 0.12, 0.26, { x: -2.6, y: 0.66, z: s * 0.76 }), box(STEEL, 0.15, 0.03, 0.03, { x: 1.08, y: 1.18, z: s * 0.93 }), box(0x23272a, 0.012, 1.2, 0.006, { x: 0.96, y: 1.3, z: s * 0.924 }), rod(DARK, 0.012, 0.012, 0.2, { x: 2.16, y: 1.56, z: s * 1.0, rx: LIE }, 6)]),
    box(DARK, 0.06, 0.2, 1.1, { x: 2.41, y: 0.95 }), box(0x34393c, 0.12, 0.24, 1.8, { x: 2.4, y: 0.52 }), box(0xf3f3ec, 0.02, 0.11, 0.46, { x: 2.47, y: 0.53 }), box(0xf3f3ec, 0.02, 0.11, 0.46, { x: -2.62, y: 0.64 }), box(0x9aa2a7, 0.02, 1.6, 0.03, { x: -2.57, y: 1.64 }), ...[-0.3, 0.3].map(z => rod(0x8d9498, 0.018, 0.018, 1.5, { x: -2.59, y: 1.64, z }, 6)), ...[-1, 1].flatMap(s => [1.6, -1.55].map(x => rod(0x0b0c0d, 0.43, 0.43, 0.3, { x, y: 0.4, z: s * 0.72, rx: LIE }, 22)))];
  return { paint: melt(paint, true), trim: melt(trim, true), wheels: [[1.6, 0.82], [1.6, -0.82], [-1.55, 0.82], [-1.55, -0.82]], r: 0.37 };
}
const wheel = (r: number, w: number) => melt([
  tint(new THREE.TorusGeometry(r - 0.075, 0.078, 10, 28).scale(1, 1, w / 0.156), 0x1a1b1d), rod(0x2b2f32, r - 0.1, r - 0.1, w * 0.7, { rx: LIE }, 24), tint(new THREE.TorusGeometry(r - 0.115, 0.014, 6, 28), 0xd2d7da, { z: w / 2 - 0.005 }), tint(new THREE.TorusGeometry(r - 0.115, 0.014, 6, 28), 0xd2d7da, { z: -w / 2 + 0.005 }),
  ...[0, 1, 2, 3, 4].flatMap(i => { const a = (i / 5) * Math.PI * 2, m = (r - 0.12) / 2; return [1, -1].map(s => box(0xc3c9cd, r - 0.13, 0.045, 0.02, { x: Math.cos(a) * m, y: Math.sin(a) * m, z: s * (w / 2 - 0.012), rz: a })); }), rod(0xc3c9cd, 0.045, 0.045, w, { rx: LIE }, 12), rod(0x6f767a, r * 0.52, r * 0.52, w * 0.3, { rx: LIE }, 22), ...Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return box(0x0c0d0e, 0.004, 0.014, w * 0.8, { x: Math.cos(a) * (r - 0.0005), y: Math.sin(a) * (r - 0.0005), rz: a }); }),
], true);

// ── A scooter ──────────────────────────────────────────────────────────────────────────────────────────────────
const FRONT_X = 0.6, BACK_X = -0.58, BIKE_R = 0.235;
/** `paint` takes its colour. */
export function bikeParts(): { paint: THREE.BufferGeometry; trim: THREE.BufferGeometry; bars: THREE.BufferGeometry; barPaint: THREE.BufferGeometry } {
  const tail = (x: number) => 1 - 0.55 * Math.max(0, (-x - 0.35) / 0.55) ** 1.4;
  return {
    paint: melt([
      hull([[-0.92, 0.7], [-0.8, 0.56], [-0.5, 0.42], [-0.2, 0.3], [0.02, 0.29], [0.0, 0.4], [-0.1, 0.58], [-0.17, 0.7], [-0.5, 0.735], [-0.86, 0.77]], 0.34, WHITE, { bevel: 0.075, slim: x => tail(x), curve: true }),
      hull([[0.02, 0.24], [0.3, 0.26], [0.4, 0.42], [0.47, 0.68], [0.44, 0.9], [0.37, 0.92], [0.37, 0.66], [0.28, 0.4], [0.18, 0.33], [0.02, 0.33]], 0.4, WHITE, { bevel: 0.05, slim: (_x, y) => (y > 0.72 ? 1 - (y - 0.72) * 1.7 : 0.94) }),
      tint(new THREE.TorusGeometry(BIKE_R + 0.045, 0.06, 8, 18, 2.1).scale(1, 1, 1.05), WHITE, { x: FRONT_X, y: BIKE_R + 0.015, rz: 0.7 }),
    ], true),
    trim: melt([
      hull([[-0.8, 0.76], [-0.5, 0.735], [-0.2, 0.7], [-0.13, 0.74], [-0.2, 0.79], [-0.46, 0.8], [-0.55, 0.85], [-0.8, 0.86]], 0.29, 0x1d1b1a, { bevel: 0.06, slim: x => 1 - 0.25 * Math.max(0, (-x - 0.45) / 0.4) }),
      box(0x2b2e30, 0.36, 0.02, 0.32, { x: 0.17, y: 0.335 }), hull([[-0.72, 0.3], [-0.42, 0.24], [-0.2, 0.26], [-0.25, 0.38], [-0.6, 0.4]], 0.2, 0x4b5155, { bevel: 0.04, z: -0.03 }),
      rod(0x8d9498, 0.05, 0.042, 0.5, { x: -0.56, y: 0.33, z: 0.17, rz: LIE - 0.13 }, 14), rod(DARK, 0.03, 0.03, 0.03, { x: -0.81, y: 0.365, z: 0.17, rz: LIE - 0.13 }, 10), box(DARK, 0.2, 0.025, 0.2, { x: -0.9, y: 0.6, rz: 0.5 }),
      orb(RED, 0.075, { x: -0.88, y: 0.68 }, [0.7, 0.75, 1.35]), ...[-1, 1].map(z => orb(AMBER, 0.036, { x: -0.86, y: 0.63, z: z * 0.13 })), ...[-1, 1].map(z => rod(0xb5bcc0, 0.02, 0.02, 0.26, { x: -0.62, y: 0.42, z: z * 0.125, rz: 0.25 }, 8)), ...[-1, 1].flatMap(z => [0, 1, 2, 3, 4].map(i => tint(new THREE.TorusGeometry(0.024, 0.005, 5, 12).rotateX(LIE), 0x4a5054, { x: -0.6 - i * 0.01, y: 0.35 + i * 0.035, z: z * 0.125 }))), ...[0, 1, 2, 3, 4, 5].map(i => box(0x6b7276, 0.012, 0.12, 0.215, { x: -0.62 + i * 0.045, y: 0.31, z: -0.03 })), box(0xf3f3ec, 0.012, 0.15, 0.2, { x: -0.98, y: 0.5, rz: 0.25 }), ...[-1, 1].map(z => rod(STEEL, 0.012, 0.012, 0.3, { x: -0.74, y: 0.82, z: z * 0.11, rz: LIE }, 6)), rod(STEEL, 0.012, 0.012, 0.23, { x: -0.89, y: 0.82, rx: LIE }, 6), rod(DARK, 0.014, 0.014, 0.24, { x: -0.1, y: 0.13, z: -0.1, rz: 0.5 }, 6),
    ], true),
    barPaint: melt([hull([[-0.13, 0.93], [0.02, 0.86], [0.11, 0.92], [0.12, 1.01], [0.02, 1.09], [-0.12, 1.06]], 0.3, WHITE, { bevel: 0.07, curve: true })], true).translate(0.36, 0, 0),
    bars: melt([
      ...[-1, 1].flatMap(z => [rod(STEEL, 0.026, 0.026, 0.62, { x: 0.13, y: 0.52, z: z * 0.085, rz: 0.36 }, 10), rod(DARK, 0.021, 0.021, 0.15, { x: -0.1, y: 1.03, z: z * 0.29, rx: LIE }, 10), rod(STEEL, 0.008, 0.008, 0.2, { x: -0.02, y: 1.13, z: z * 0.2, rx: z * 0.45 }, 6), orb(0x20262a, 0.066, { x: -0.03, y: 1.24, z: z * 0.26 }, [0.35, 0.8, 1.15]), box(0xb9cbd6, 0.004, 0.07, 0.11, { x: -0.056, y: 1.24, z: z * 0.26 }), rod(STEEL, 0.007, 0.007, 0.13, { x: -0.055, y: 1.035, z: z * 0.28, rx: LIE }, 6), orb(AMBER, 0.03, { x: 0.09, y: 0.98, z: z * 0.14 })]),
      rod(STEEL, 0.016, 0.016, 0.5, { x: -0.08, y: 1.03, rx: LIE }, 8), orb(LAMP, 0.075, { x: 0.095, y: 0.985 }, [0.6, 0.85, 1.1]), box(0x14191c, 0.02, 0.07, 0.15, { x: -0.115, y: 1.05, rz: 0.5 }),
    ], true).translate(0.36, 0, 0),
  };
}

// ── People ─────────────────────────────────────────────────────────────────────────────────────────────────────
const up = (g: THREE.BufferGeometry) => g.rotateZ(LIE), THIGH = 0.43, SHIN = 0.43, UPPER = 0.29, FORE = 0.25, HIP_Y = 0.9, SHOULDER_Y = 1.41;
/** More ribs between these, on a smooth line. */
const dense = (ribs: Rib[], n: number): Rib[] => { const at = (k: 'x' | 'w' | 'h') => new THREE.CatmullRomCurve3(ribs.map(r => new THREE.Vector3(r[k], 0, 0)), false, 'catmullrom', 0.35), [x, w, h] = [at('x'), at('w'), at('h')]; return Array.from({ length: n + 1 }, (_, i) => ({ x: x.getPoint(i / n).x, w: Math.max(0.002, w.getPoint(i / n).x), h: Math.max(0.002, h.getPoint(i / n).x) })); };
/** Creases in cloth: `deep` metres, strongest where `where(height)` says. */
function crease(g: THREE.BufferGeometry, deep: number, where: (y: number) => number, seed = 0): THREE.BufferGeometry {
  const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), an = Math.atan2(z, x), d = Math.hypot(x, z) || 1, k = deep * where(y) * (Math.sin(y * 46 + Math.sin(an * 2 + seed) * 2.4 + seed) * 0.6 + Math.sin(y * 83 - an * 3 + seed * 2) * 0.4); a.setX(i, x * (1 + k / d)); a.setZ(i, z * (1 + k / d)); }
  g.deleteAttribute('normal'); const m = mergeVertices(g, 0.0004); m.computeVertexNormals(); return m.toNonIndexed();
}
/** A limb hanging down from its joint. */
const limb = (len: number, a: number, b: number, c = WHITE, bulge = 1.08) => up(loft([{ x: -len - b * 0.85, w: b * 0.45, h: b * 0.45 }, { x: -len - b * 0.5, w: b * 0.86, h: b * 0.86 }, { x: -len, w: b, h: b }, { x: -len * 0.35, w: ((a + b) / 2) * bulge, h: ((a + b) / 2) * bulge }, { x: -0.02, w: a, h: a }, { x: a * 0.5, w: a * 0.86, h: a * 0.86 }, { x: a * 0.85, w: a * 0.45, h: a * 0.45 }], () => c, 12));
const TORSO: Rib[] = [{ x: 0.85, w: 0.152, h: 0.108 }, { x: 0.9, w: 0.168, h: 0.118 }, { x: 1.02, w: 0.156, h: 0.112 }, { x: 1.18, w: 0.17, h: 0.12 }, { x: 1.32, w: 0.191, h: 0.122 }, { x: 1.4, w: 0.182, h: 0.106 }, { x: 1.45, w: 0.125, h: 0.083 }, { x: 1.475, w: 0.062, h: 0.062 }];
const FOLK = {
  shirt: () => melt([crease(up(loft(dense(TORSO, 30), () => WHITE, 28)), 0.0065, y => (y < 0.9 ? 0 : y < 1.05 ? 1 : y > 1.3 ? 0.5 : 0.35)), tint(new THREE.TorusGeometry(0.066, 0.013, 8, 20), 0xdedede, { y: 1.466, rx: LIE })], true),
  /** A collar, buttons and a pocket; bands of colour; an open jacket; a hood. */
  collar: () => melt([...[-1, 1].map(z => box(WHITE, 0.09, 0.05, 0.075, { x: 0.052, y: 1.462, z: z * 0.047, rx: z * 0.5, ry: z * -0.6 })), rod(WHITE, 0.066, 0.075, 0.05, { x: -0.008, y: 1.475 }, 18), box(0xdadada, 0.008, 0.56, 0.03, { x: 0.1205, y: 1.16, rz: -0.01 }), ...[0, 1, 2, 3, 4].map(i => orb(0x5a5a5a, 0.0065, { x: 0.128, y: 1.36 - i * 0.1 })), box(0xe6e6e6, 0.008, 0.09, 0.075, { x: 0.119, y: 1.29, z: 0.085 })], true),
  bands: () => melt([0.96, 1.05, 1.14, 1.23, 1.32].map(y => up(loft(dense(TORSO.map(r => ({ ...r, w: r.w + 0.0035, h: r.h + 0.0035 })), 60).filter(r => Math.abs(r.x - y) < 0.021), () => WHITE, 28))), true),
  belt: () => melt([rod(0x2a211b, 0.153, 0.153, 0.036, { y: 0.838 }, 26).scale(0.72, 1, 1), box(0xc9b26a, 0.012, 0.034, 0.045, { x: 0.112, y: 0.838 })], true),
  skirt: () => crease(up(loft(dense([{ x: 0.42, w: 0.25, h: 0.2 }, { x: 0.6, w: 0.225, h: 0.175 }, { x: 0.78, w: 0.19, h: 0.14 }, { x: 0.9, w: 0.168, h: 0.12 }, { x: 0.96, w: 0.15, h: 0.105 }], 18), () => WHITE, 30)), 0.012, y => (0.96 - y) * 2),
  /** The long tunic: two panels, front and back, over trousers. */
  aodai: () => melt([1, -1].map(f => crease(hull([[0, 0.3], [0.012, 0.3], [0.012, 0.98], [0, 0.98]], 0.29, WHITE, { bevel: 0.003, slim: (_x, y) => 0.92 + (0.98 - y) * 0.22 }).translate(f * 0.128, 0, 0), 0.01, y => (1 - y) * 1.6, f)), true),
  bag: () => melt([hull([[-0.12, 0.78], [0.11, 0.78], [0.12, 0.99], [-0.13, 0.99]], 0.085, WHITE, { bevel: 0.02, z: 0.235 }), box(0xc9b26a, 0.04, 0.025, 0.012, { x: 0, y: 0.93, z: 0.282 }), tint(new THREE.TorusGeometry(0.27, 0.008, 6, 26, Math.PI).scale(0.42, 1.75, 1), 0x3a2c22, { x: 0, y: 0.98, z: 0.12, rx: -0.38 })], true),
  glasses: () => melt([...[-1, 1].flatMap(z => [tint(new THREE.TorusGeometry(0.027, 0.0035, 6, 18).rotateY(LIE), 0x1a1a1c, { x: 0.119, y: 1.668, z: z * 0.036 }), tint(new THREE.CircleGeometry(0.026, 16).rotateY(LIE), 0x2a3238, { x: 0.119, y: 1.668, z: z * 0.036 }), rod(0x1a1a1c, 0.0025, 0.0025, 0.12, { x: 0.058, y: 1.672, z: z * 0.09, rz: LIE, ry: z * 0.32 }, 5)]), box(0x1a1a1c, 0.004, 0.005, 0.02, { x: 0.122, y: 1.672 })], true),
  /** The courier's: a bright vest with silver bands, a badge and a chin guard. */
  vest: () => melt([crease(up(loft(dense(TORSO.map(r => ({ ...r, w: r.w + 0.012, h: r.h + 0.012 })), 36).filter(r => r.x < 1.43), (x, _up, side) => (Math.abs(x - 1.02) < 0.028 || Math.abs(x - 1.2) < 0.028 ? 0xf4f7f8 : x > 1.36 && Math.abs(side) < 0.25 ? 0x1d2a26 : WHITE), 30)), 0.004, () => 0.6, 3), box(0x1f2a26, 0.008, 0.46, 0.014, { x: 0.137, y: 1.14 }), box(0xf4f7f8, 0.008, 0.07, 0.1, { x: 0.133, y: 1.31, z: 0.08 }), box(0x1f2a26, 0.008, 0.1, 0.1, { x: 0.137, y: 1.06, z: -0.085 })], true),
  glove: () => melt([rod(0x24282b, 0.042, 0.037, 0.07, { y: -0.225 }, 14), orb(0x24282b, 0.044, { x: 0.008, y: -0.297 }, [0.86, 1.35, 0.7]), orb(0x24282b, 0.019, { x: 0.036, y: -0.275 }, [0.8, 1.7, 0.9]), box(0xaeea00, 0.01, 0.03, 0.045, { x: -0.036, y: -0.28 })], true),
  watch: () => melt([rod(0x23272a, 0.0325, 0.0325, 0.022, { y: -0.225 }, 14), box(0xdfe5e8, 0.008, 0.026, 0.026, { x: -0.032, y: -0.225 })], true),
  head: () => melt([rod(WHITE, 0.05, 0.056, 0.12, { y: 1.5 }, 12), orb(WHITE, 0.112, { x: 0.008, y: 1.655 }, [0.98, 1.2, 0.86]), orb(WHITE, 0.07, { x: 0.035, y: 1.585 }, [1, 0.8, 0.95]), orb(0xf2f2f2, 0.018, { x: 0.12, y: 1.645 }, [1, 1.25, 0.8]), ...[-1, 1].flatMap(z => [orb(0xefefef, 0.024, { x: -0.002, y: 1.645, z: z * 0.098 }, [0.7, 1.2, 0.5]), orb(0xfafafa, 0.0165, { x: 0.099, y: 1.672, z: z * 0.037 }, [0.75, 0.8, 1.2]), orb(0x2b1a10, 0.0092, { x: 0.1085, y: 1.671, z: z * 0.036 }, [0.55, 1.1, 1]), orb(0xffffff, 0.0024, { x: 0.1138, y: 1.675, z: z * 0.036 - 0.003 }), box(0x3a2418, 0.012, 0.0045, 0.036, { x: 0.105, y: 1.6855, z: z * 0.037, rx: z * -0.12 }), box(0x4a3426, 0.01, 0.007, 0.034, { x: 0.108, y: 1.697, z: z * 0.038, rx: z * -0.1 })]), ...[-1, 0, 1].map(z => box(0xa85f55, 0.009, 0.0095, 0.017, { x: 0.106 - Math.abs(z) * 0.003, y: 1.601 + Math.abs(z) * 0.003, z: z * 0.015, rx: z * -0.35 }))], true),
  sleeve: () => melt([crease(limb(UPPER * 0.6, 0.057, 0.057, WHITE, 1), 0.0045, () => 0.8, 4), rod(0xd8d8d8, 0.058, 0.058, 0.012, { y: -UPPER * 0.6 - 0.018 }, 16)], true), longsleeve: () => crease(limb(FORE - 0.02, 0.05, 0.041), 0.005, () => 0.9, 5), upper: () => limb(UPPER, 0.045, 0.04), fore: () => melt([limb(FORE, 0.041, 0.029), orb(WHITE, 0.04, { x: 0.008, y: -FORE - 0.045 }, [0.8, 1.35, 0.6]), orb(WHITE, 0.016, { x: 0.034, y: -FORE - 0.025 }, [0.8, 1.6, 0.8])], true),
  thigh: () => melt([crease(limb(THIGH, 0.092, 0.068), 0.006, y => (y < -0.3 ? 1 : y > -0.1 ? 0.8 : 0.3), 1), box(0xd2d2d2, 0.006, 0.36, 0.004, { y: -0.2, z: 0.083, rx: 0.045 }), box(0xc8c8c8, 0.05, 0.004, 0.02, { x: 0.05, y: -0.06, z: 0.07 })], true), shin: () => crease(limb(SHIN - 0.05, 0.067, 0.054, WHITE, 1.08), 0.006, y => (y < -0.28 ? 1.2 : 0.4), 2),
  shoe: () => melt([hull([[-0.075, -SHIN - 0.045], [0.17, -SHIN - 0.045], [0.18, -SHIN - 0.01], [0.09, -SHIN + 0.035], [0.02, -SHIN + 0.065], [-0.065, -SHIN + 0.06]], 0.095, WHITE, { bevel: 0.022 }), hull([[-0.08, -SHIN - 0.06], [0.178, -SHIN - 0.06], [0.182, -SHIN - 0.038], [-0.08, -SHIN - 0.038]], 0.1, 0xe9e6df, { bevel: 0.008 })], true),
  short: () => melt([tint(new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, 1.45).scale(1, 1.16, 0.92), WHITE, { x: -0.008, y: 1.668, rz: 0.36 }), orb(WHITE, 0.09, { x: -0.045, y: 1.645 }, [0.85, 1.05, 1.02])], true),
  long: () => melt([tint(new THREE.SphereGeometry(0.124, 20, 12, 0, Math.PI * 2, 0, 1.5).scale(1, 1.17, 0.94), WHITE, { x: -0.008, y: 1.668, rz: 0.34 }), crease(up(loft(dense([{ x: 1.29, w: 0.05, h: 0.016 }, { x: 1.36, w: 0.105, h: 0.04 }, { x: 1.5, w: 0.122, h: 0.062 }, { x: 1.64, w: 0.112, h: 0.075 }, { x: 1.74, w: 0.08, h: 0.06 }], 20), () => WHITE, 26)).translate(-0.062, 0, 0), 0.006, () => 0.7, 2), ...[-1, 1].map(z => tint(new THREE.CapsuleGeometry(0.026, 0.16, 5, 10).scale(1.25, 1, 0.75), WHITE, { x: 0.022, y: 1.6, z: z * 0.103, rx: z * -0.06 })), ...[-1, 1].map(z => orb(WHITE, 0.055, { x: 0.068, y: 1.748, z: z * 0.036 }, [0.75, 0.5, 1]))], true),
  bun: () => melt([tint(new THREE.SphereGeometry(0.121, 20, 12, 0, Math.PI * 2, 0, 1.45).scale(1, 1.16, 0.92), WHITE, { x: -0.008, y: 1.668, rz: 0.36 }), orb(WHITE, 0.052, { x: -0.1, y: 1.755 })], true),
  helmet: () => melt([tint(new THREE.SphereGeometry(0.15, 24, 14, 0, Math.PI * 2, 0, 1.75).scale(1.04, 1, 0.94), WHITE, { x: -0.006, y: 1.69, rz: 0.12 }), hull([[0.1, 1.7], [0.21, 1.685], [0.205, 1.7], [0.11, 1.735]], 0.22, 0x202427, { bevel: 0.006 }), tint(new THREE.TorusGeometry(0.147, 0.008, 6, 28).scale(1.04, 0.94, 1), 0x202427, { x: -0.006, y: 1.675, rx: LIE, ry: 0.12 }), ...[-1, 1].map(z => rod(0x202427, 0.006, 0.006, 0.17, { x: 0.02, y: 1.6, z: z * 0.095, rx: z * -0.25 }, 5)), tint(new THREE.TorusGeometry(0.1525, 0.012, 6, 24, 2.9).scale(1.03, 1, 1), 0xf4f4f0, { x: -0.006, y: 1.69, rz: 0.25 }), ...[-1, 1].flatMap(z => [0, 1].map(i => box(0x202427, 0.05, 0.01, 0.018, { x: -0.03 + i * 0.075, y: 1.812 - i * 0.012, z: z * 0.062, rx: z * 0.5 }))), orb(0x202427, 0.016, { x: 0.02, y: 1.515 }, [1.4, 0.6, 1])], true),
  cone: () => melt([tint(new THREE.ConeGeometry(0.235, 0.165, 28, 4, true), 0xe9d7a4, { y: 1.785 }), tint(new THREE.ConeGeometry(0.228, 0.155, 28, 1, true).scale(1, 1, 1), 0xb89a63, { y: 1.779 }), ...[0.07, 0.13, 0.19].map(r => tint(new THREE.TorusGeometry(r, 0.0022, 4, 28), 0xbfa66c, { y: 1.8675 - r * 0.702, rx: LIE }))], true),
  cap: () => melt([tint(new THREE.SphereGeometry(0.127, 20, 12, 0, Math.PI * 2, 0, 1.4).scale(1, 1.05, 0.93), WHITE, { x: -0.006, y: 1.69, rz: 0.12 }), hull([[0.09, 1.695], [0.205, 1.675], [0.205, 1.687], [0.1, 1.715]], 0.17, WHITE, { bevel: 0.005 })], true),
  pack: () => melt([hull([[-0.27, 0.98], [-0.13, 0.97], [-0.12, 1.36], [-0.2, 1.4], [-0.26, 1.33]], 0.28, WHITE, { bevel: 0.045 }), box(0xcfcfcf, 0.012, 0.13, 0.19, { x: -0.277, y: 1.09 }), ...[-1, 1].map(z => tint(new THREE.TorusGeometry(0.15, 0.014, 6, 14, 3.1).scale(0.9, 1.25, 1), 0x4a4a4a, { x: -0.02, y: 1.25, z: z * 0.115, rz: -1.55 }))], true),
};
type Part = keyof typeof FOLK;
export type Body = { shirt: number; legs: number; skin: number; hair: number; shoes: number; top: 'short' | 'long' | 'bun' | 'helmet' | 'cone' | 'cap'; topColor: number; pack?: number; size: number; /** What else is worn, and its colour. */ more?: [Part, number][]; long?: boolean };
/** Radians; `arm`, `leg`: [at the shoulder or hip (forwards), at the elbow or knee], left then right. */
export type Pose = { lean: number; drop: number; arms: [[number, number], [number, number]]; legs: [[number, number], [number, number]]; spread?: number };
const pick = <T>(l: readonly T[], r: number) => l[Math.floor(r * l.length) % l.length];
const SHIRTS = [0xf2f0ea, 0x3d6b9e, 0xc4473a, 0x2f3b4a, 0xe0b04a, 0x5b8a68, 0x9fc0d8, 0xd98aa0, 0x7a5a8a, 0xe8e2d2, 0x8a3b3b, 0x4a4f54], LEGS = [0x2b3a55, 0x1f2328, 0x5a5148, 0x3e5470, 0xb8a98c, 0x43484d], SKINS = [0xe8b894, 0xd9a27a, 0xc88d64, 0xf0c9a8, 0xa87048], HAIR = [0x17120f, 0x241a14, 0x3a281c, 0x0f0d0c], HATS = [0xd6382e, 0xf0b42c, 0xf4f3ee, 0x1f4f8a, 0x24282c, 0x2f8f57, 0xe48aa8];
function dress(r: () => number, top: Body['top'], rider: boolean): [Part, number][] {
  const w = r(), her = top === 'long' || top === 'bun', out: [Part, number][] = [];
  if (her && !rider && w < 0.3) out.push(['aodai', -1]); else if (her && !rider && w < 0.6) out.push(['skirt', pick(LEGS.concat(SHIRTS), r())]); else out.push(['belt', 0xffffff]);
  const k = r(); if (k < 0.35) out.push(['collar', -1]); else if (k < 0.6) out.push(['bands', pick(SHIRTS, r())]);
  if (r() < 0.2) out.push(['glasses', 0xffffff]); if (her && r() < 0.6) out.push(['bag', pick([0x8a4a2c, 0x23262a, 0xc9a070, 0xb33a4a], r())]); if (r() < 0.35) out.push(['watch', 0xffffff]);
  return out;
}
/** You: a courier in green and yellow. */
export const COURIER: Body = { shirt: 0x1f7a45, legs: 0x232a36, skin: 0xe0ac80, hair: 0x17120f, shoes: 0x2a2624, top: 'helmet', topColor: 0xf5b921, size: 1.02, long: true, more: [['vest', 0xc6e63a], ['glove', 0xffffff]] };
export function someone(r: () => number, rider = false): Body {
  const a = r(), top = rider ? 'helmet' : a < 0.36 ? 'short' : a < 0.6 ? 'long' : a < 0.7 ? 'bun' : a < 0.84 ? 'cone' : 'cap';
  return { shirt: pick(SHIRTS, r()), legs: pick(LEGS, r()), skin: pick(SKINS, r()), hair: pick(HAIR, r()), shoes: pick([0x2a2624, 0xe9e6df, 0x6b4a34], r()), top, topColor: top === 'helmet' || top === 'cap' ? pick(HATS, r()) : top === 'cone' ? 0xffffff : pick(HAIR, r()), ...(r() < 0.2 ? { pack: pick(HATS, r()) } : {}), size: 0.93 + r() * 0.13, long: r() < 0.3, more: dress(r, top, rider) };
}
export const walking = (m: number, k = 1): Pose => {
  const f = m * 4.4, leg = (p: number): [number, number] => [Math.sin(p) * 0.5 * k + 0.04, (0.1 + 0.85 * Math.max(0, Math.cos(p))) * k], arm = (p: number): [number, number] => [-Math.sin(p) * 0.42 * k, 0.28 + 0.16 * Math.sin(-p) * k];
  return { lean: 0.04 * k, drop: 0.018 * k * Math.cos(2 * f), arms: [arm(f), arm(f + Math.PI)], legs: [leg(f), leg(f + Math.PI)] };
};
export const standing = (t: number, i: number): Pose => ({ lean: 0.01 * Math.sin(t + i), drop: 0, arms: i % 3 === 0 ? [[0.55, 1.35], [0.08, 0.2]] : i % 3 === 1 ? [[-0.05, 0.25], [0.06, 0.3]] : [[0.4, 1.7], [0.35, 1.65]], legs: [[0.05, 0.04], [-0.05, 0.02]] });

/** The people, cars and scooters on the street: everything of one kind in one draw. Fill it every frame. */
export class Folk {
  readonly root = new THREE.Group();
  private pools = new Map<string, Pool>();
  private cars = [...CARS.map(carOf), truck()]; private bike = bikeParts();
  private m = new THREE.Matrix4(); private a = new THREE.Matrix4(); private b = new THREE.Matrix4(); private c = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(most = 170) {
    const add = (k: string, g: THREE.BufferGeometry, mat: THREE.Material, n: number) => { const p = new Pool(g, mat, n); p.mesh.castShadow = p.mesh.receiveShadow = true; this.pools.set(k, p); this.root.add(p.mesh); };
    for (const k of Object.keys(FOLK) as Part[]) add(k, FOLK[k](), k === 'head' || k === 'fore' || k === 'upper' ? SKIN : k === 'helmet' || k === 'glasses' ? GLOSS : CLOTH, ['thigh', 'shin', 'shoe', 'sleeve', 'longsleeve', 'fore', 'upper', 'glove', 'watch'].includes(k) ? most * 2 : most);
    this.cars.forEach((c, i) => { add(`car${i}`, c.paint, GLOSS, 50); add(`cartrim${i}`, c.trim, TRIM, 50); }); add('wheel', wheel(0.32, 0.2), TRIM, 400);
    for (const [k, g, m, n] of [['bike', this.bike.paint, GLOSS, 1], ['biketrim', this.bike.trim, TRIM, 1], ['bar', this.bike.bars, TRIM, 1], ['barpaint', this.bike.barPaint, GLOSS, 1], ['bikewheel', wheel(BIKE_R, 0.09), TRIM, 2]] as const) add(k, g, m, most * 2 * n);
    add('box', melt([hull([[-0.27, 0], [0.25, 0], [0.25, 0.46], [-0.27, 0.46]], 0.5, 0x00a651, { bevel: 0.035 }), hull([[-0.285, 0.44], [0.265, 0.44], [0.265, 0.51], [-0.285, 0.51]], 0.53, 0x018043, { bevel: 0.02 }), box(0xf6f6f2, 0.006, 0.17, 0.32, { x: -0.274, y: 0.24 }), box(0xffffff, 0.3, 0.17, 0.006, { y: 0.24, z: 0.252 }), box(0xffffff, 0.3, 0.17, 0.006, { y: 0.24, z: -0.252 }), box(0xe8eef0, 0.007, 0.03, 0.5, { x: -0.272, y: 0.08 })], true), TRIM, 4);
  }
  private mine: THREE.Group | null = null;
  /** What only your scooter has: a phone on the bars, a stripe, the name on the box. */
  private yours(at: THREE.Matrix4, bars: THREE.Matrix4) {
    if (!this.mine) {
      const g = (this.mine = new THREE.Group()), name = picture(512, 300, c => { c.fillStyle = '#00a651'; c.fillRect(0, 0, 512, 300); c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(36, 40, 440, 220, 34); c.fill(); c.fillStyle = '#00863f'; c.font = '900 150px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HAVOC', 256, 158, 390); }), screen = picture(128, 256, c => { c.fillStyle = '#e8efe4'; c.fillRect(0, 0, 128, 256); c.strokeStyle = '#ffffff'; c.lineWidth = 14; c.beginPath(); c.moveTo(20, 256); c.lineTo(50, 130); c.lineTo(128, 90); c.moveTo(0, 60); c.lineTo(128, 200); c.stroke(); c.strokeStyle = '#2979ff'; c.lineWidth = 8; c.beginPath(); c.moveTo(30, 220); c.lineTo(50, 130); c.lineTo(105, 102); c.stroke(); c.fillStyle = '#e53935'; c.beginPath(); c.arc(105, 98, 11, 0, 7); c.fill(); });
      const sticker = new THREE.MeshStandardMaterial({ map: name, roughness: 0.4 }), panel = (w: number, h: number) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), sticker), back = panel(0.42, 0.3), left = panel(0.42, 0.3), right = panel(0.42, 0.3), group = new THREE.Group(), dash = new THREE.Group();
      back.rotation.y = -LIE; back.position.set(-1.1405, 1.08, 0); right.position.set(-0.87, 1.08, 0.259); left.rotation.y = Math.PI; left.position.set(-0.87, 1.08, -0.259);
      const extra = new THREE.Mesh(melt([...[-1, 1].flatMap(z => [hull([[-0.8, 0.6], [-0.3, 0.44], [-0.26, 0.5], [-0.78, 0.66]], 0.004, 0xf5b921, { bevel: 0.001, z: z * 0.158, slim: x => 1 }), box(0xf4f7f8, 0.012, 0.42, 0.018, { x: -1.143, y: 1.08, z: z * 0.235 }), rod(0x3a4045, 0.012, 0.012, 0.24, { x: -0.06, y: 0.33, z: z * 0.25, rx: LIE }, 8)]), box(0xc21818, 0.012, 0.03, 0.3, { x: -1.145, y: 1.305 }), rod(STEEL, 0.011, 0.011, 0.36, { x: -0.86, y: 0.815, rx: LIE }, 6), tint(new THREE.TorusGeometry(0.1, 0.012, 6, 20), 0x6f767a, { x: BACK_X, y: BIKE_R, z: -0.07 })], true), TRIM);
      extra.castShadow = true; group.add(back, left, right, extra);
      const phone = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.15), new THREE.MeshBasicMaterial({ map: screen, toneMapped: false })); phone.rotation.set(0, -LIE, 0); const holder = new THREE.Group(); holder.add(phone, new THREE.Mesh(melt([box(0x17191b, 0.014, 0.162, 0.087, { x: 0.009 }), rod(0x23272a, 0.008, 0.008, 0.09, { x: 0.02, y: -0.1 }, 6)], true), TRIM)); holder.position.set(0.235, 1.185, 0); holder.rotation.z = 0.5; dash.add(holder);
      for (const x of [group, dash]) { x.matrixAutoUpdate = false; g.add(x); } this.root.add(g);
    }
    this.mine.visible = true; const [group, dash] = this.mine.children; group.matrix.copy(at); dash.matrix.copy(bars); this.mine.updateMatrixWorld(true);
  }
  clear() { for (const p of this.pools.values()) p.clear(); if (this.mine) this.mine.visible = false; }
  done() { for (const p of this.pools.values()) p.done(); }
  private put(k: string, m: THREE.Matrix4, color = 0xffffff) { this.pools.get(k)!.add(m, color); }
  private base(x: number, y: number, z: number, dir: number, roll: number, k: number) { return this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(roll, -dir, 0)), this.s.setScalar(k)); }
  /** From `from`, moved, then turned by `r` about the line across. */
  private joint(out: THREE.Matrix4, from: THREE.Matrix4, x: number, y: number, z: number, r: number, side = 0) { return out.copy(from).multiply(J.compose(V.set(x, y, z), Q.setFromEuler(E.set(side, 0, r)), ONE)); }

  person(w: Body, x: number, y: number, z: number, dir: number, pose: Pose, k = 1) { this.base(x, y, z, dir, 0, k * w.size); this.body(w, pose, 0, -pose.drop); }
  private body(w: Body, pose: Pose, dx: number, dy: number) {
    const hip = new THREE.Matrix4(), t = new THREE.Matrix4(); this.joint(hip, this.m, dx, HIP_Y + dy, 0, 0); this.joint(t, hip, 0, 0, 0, -pose.lean); t.multiply(J.makeTranslation(0, -HIP_Y, 0));
    this.put('shirt', t, w.shirt); this.put('head', t, w.skin); this.put(w.top, t, w.topColor); if (w.pack !== undefined) this.put('pack', t, w.pack); for (const [k, c] of w.more ?? []) if (k !== 'glove' && k !== 'watch') this.put(k, t, c < 0 ? w.shirt : c);
    const glove = w.more?.some(m => m[0] === 'glove'), watch = w.more?.some(m => m[0] === 'watch');
    for (const i of [0, 1]) {
      const s = i ? 1 : -1; this.joint(this.a, t, 0, SHOULDER_Y - 0.03, s * 0.176, pose.arms[i][0], -s * 0.1); this.put('sleeve', this.a, w.shirt); this.put('upper', this.a, w.skin); this.joint(this.b, this.a, 0, -UPPER, 0, pose.arms[i][1], s * 0.08); this.put('fore', this.b, w.skin); if (w.long) this.put('longsleeve', this.b, w.shirt); if (glove) this.put('glove', this.b); else if (watch && !i) this.put('watch', this.b);
      this.joint(this.a, hip, 0, -0.01, s * 0.082, pose.legs[i][0], -s * (pose.spread ?? 0.02)); this.put('thigh', this.a, w.legs); this.joint(this.b, this.a, 0, -THIGH, 0, -pose.legs[i][1], s * (pose.spread ?? 0.02)); this.put('shin', this.b, w.legs); this.put('shoe', this.b, w.shoes);
    }
  }
  /** A scooter and whoever rides it. `turn`: how far the bars are turned; `roll`: how far it leans. */
  scooter(color: number, w: Body | null, x: number, y: number, z: number, dir: number, o: { roll?: number; turn?: number; rolled?: number; k?: number; box?: boolean } = {}) {
    this.base(x, y, z, dir, o.roll ?? 0, o.k ?? 1); const root = this.c.copy(this.m), turn = o.turn ?? 0;
    this.put('bike', root, color); this.put('biketrim', root); this.joint(this.a, root, BACK_X, BIKE_R, 0, -(o.rolled ?? 0) / BIKE_R); this.put('bikewheel', this.a); if (o.box) { this.joint(this.a, root, -0.86, 0.83, 0, 0); this.put('box', this.a); }
    const bars = new THREE.Matrix4().copy(root).multiply(J.compose(V.set(0.36, 0, 0), Q.setFromEuler(E.set(0, turn, 0)), ONE)).multiply(new THREE.Matrix4().makeTranslation(-0.36, 0, 0));
    this.put('bar', bars); this.put('barpaint', bars, color); this.joint(this.b, bars, FRONT_X, BIKE_R, 0, -(o.rolled ?? 0) / BIKE_R); this.put('bikewheel', this.b);
    if (o.box) this.yours(root, bars);
    if (!w) return;
    this.m.copy(root); const sx = -0.3, sy = 0.9, lean = 0.16, shoulder = { x: sx + Math.sin(lean) * (SHOULDER_Y - HIP_Y), y: sy + Math.cos(lean) * (SHOULDER_Y - 0.03 - HIP_Y) }, hand = { x: 0.25, y: 1.07 }, dx = hand.x - shoulder.x, dy = hand.y - shoulder.y, L = FORE + 0.045, d = Math.min(UPPER + L - 0.002, Math.hypot(dx, dy));
    // Both hands on the bars: the elbow falls where the two arms meet.
    const way = Math.atan2(dx, -dy), bend = Math.PI - Math.acos((UPPER ** 2 + L ** 2 - d * d) / (2 * UPPER * L)), first = way - Math.acos((UPPER ** 2 + d * d - L ** 2) / (2 * UPPER * d));
    this.body(w, { lean, drop: 0, arms: [[first + lean, bend], [first + lean, bend]], legs: [[1.33, 1.42], [1.33, 1.42]], spread: 0.16 }, sx, sy - HIP_Y);
  }
  car(kind: number, color: number, x: number, y: number, z: number, dir: number, rolled: number, k = 1) {
    const i = kind % this.cars.length, c = this.cars[i]; this.base(x, y, z, dir, 0, k); this.put(`car${i}`, this.m, color); this.put(`cartrim${i}`, this.m);
    for (const [wx, wz] of c.wheels) { this.joint(this.a, this.m, wx, c.r, wz, -rolled / c.r); this.a.scale(this.s.setScalar(c.r / 0.32)); this.put('wheel', this.a); }
  }
}
const J = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
export const CAR_PAINT = [0xe9ebec, 0xb9bfc4, 0x23272b, 0x8c1f22, 0x274d7d, 0xd9d4c6, 0x4b5a52, 0xe8b32c, 0x59646c, 0x2b6e8c], BIKE_PAINT = [0xc62f2b, 0x1d2226, 0xeeeae0, 0x2c5f9b, 0x7e8a90, 0xe3c9a0, 0x3a7a5a, 0x7a2036];
