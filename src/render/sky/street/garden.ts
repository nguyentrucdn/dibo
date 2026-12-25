import * as THREE from 'three';
import { picture } from '../bits';
import type { TreeKind } from '../cityStyle';
import { leafLook, treeShape, type Prop } from '../nature';
import { melt, rod, tint } from '../shapes';

// ── Leaves ─────────────────────────────────────────────────────────────────────────────────────────────────────
const sprig = (draw: (c: CanvasRenderingContext2D) => void, w = 256, h = 256) => { const t = picture(w, h, c => draw(c)); t.anisotropy = 8; return t; };
/** Many leaves on a few twigs, pale so that each tree's own green shows. */
const leafy = () => sprig(c => {
  for (let i = 0; i < 95; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, v = 150 + Math.random() * 105; c.save(); c.translate(x, y); c.rotate(Math.random() * 6.28); c.fillStyle = `rgb(${v * 0.93},${v},${v * 0.82})`; c.beginPath(); c.ellipse(0, 0, 17 + Math.random() * 8, 7 + Math.random() * 3, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(40,60,20,0.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-16, 0); c.lineTo(16, 0); c.stroke(); c.restore(); }
});
/** Half a palm leaf's worth on each side of its stalk, stalk along the middle from left to right. */
const frond = () => sprig(c => {
  c.lineCap = 'round'; for (let i = 0; i < 42; i++) for (const s of [-1, 1]) { const x = 6 + i * 11.6, l = 58 * Math.sin(Math.min(1, (i + 3) / 14) * 1.57) * (1 - Math.max(0, i - 24) / 24), v = 170 + ((i * 37) % 60); c.strokeStyle = `rgb(${v * 0.9},${v},${v * 0.72})`; c.lineWidth = 6.5; c.beginPath(); c.moveTo(x, 64); c.quadraticCurveTo(x + 14, 64 + s * l * 0.6, x + 26, 64 + s * l); c.stroke(); }
  c.strokeStyle = '#cfcf8a'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 64); c.lineTo(505, 64); c.stroke();
}, 512, 128);
const blade = () => sprig(c => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#d8e8b0'); g.addColorStop(0.5, '#f2f7d8'); g.addColorStop(1, '#c8dc9c'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 64); c.quadraticCurveTo(140, -10, 380, 14); c.quadraticCurveTo(480, 30, 510, 64); c.quadraticCurveTo(480, 98, 380, 114); c.quadraticCurveTo(140, 138, 0, 64); c.fill(); c.strokeStyle = 'rgba(70,95,30,0.4)'; c.lineWidth = 2; for (let x = 20; x < 490; x += 12) { c.beginPath(); c.moveTo(x, 64); c.lineTo(x + 22, 12); c.moveTo(x, 64); c.lineTo(x + 22, 116); c.stroke(); } c.lineWidth = 6; c.strokeStyle = '#a9b86a'; c.beginPath(); c.moveTo(0, 64); c.lineTo(505, 64); c.stroke(); }, 512, 128);

type Leaves = { wood: THREE.BufferGeometry | null; leaves: THREE.BufferGeometry; look: 'leafy' | 'frond' | 'blade' };
const color = new THREE.Color();
/** Cards of leaves in and on some balls ([x, y, z, radius, how flat]); darker deep inside. */
function cards(balls: number[][], n: number, size: number, greens: number[], bloom?: [number, number], seed = 1): THREE.BufferGeometry {
  let s = seed * 7919; const r = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 2 ** 32; };
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], all = balls.reduce((a, b) => a + b[3] ** 2, 0), top = Math.max(...balls.map(b => b[1] + b[3] * b[4])), low = Math.min(...balls.map(b => b[1] - b[3] * b[4])), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  for (const [bx, by, bz, R, fl] of balls) for (let i = 0, N = Math.round((n * R * R) / all); i < N; i++) {
    const a = r() * 6.283, h = r() * 2 - 1, d = R * (0.45 + 0.55 * Math.sqrt(r())), w = Math.sqrt(1 - h * h), x = bx + Math.cos(a) * w * d, y = by + h * d * fl, z = bz + Math.sin(a) * w * d, k = size * (0.75 + r() * 0.5);
    q.setFromEuler(e.set((r() - 0.5) * 2.2, r() * 6.28, (r() - 0.5) * 2.2)); const n3 = [Math.cos(a) * w, h * 0.9 + 0.35, Math.sin(a) * w], m = Math.hypot(...n3);
    color.set(bloom && r() < bloom[1] ? bloom[0] : greens[Math.floor(r() * greens.length)]).multiplyScalar((0.5 + 0.5 * (d / R)) * (0.72 + 0.38 * ((y - low) / (top - low || 1))));
    for (const [cx, cy, u, t] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { v.set((cx * k) / 2, (cy * k) / 2, 0).applyQuaternion(q); pos.push(x + v.x, y + v.y, z + v.z); nor.push(n3[0] / m, n3[1] / m, n3[2] / m); uv.push(u, t); col.push(color.r, color.g, color.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
/** Long leaves arching out of a crown at `y`. */
function crown(n: number, y: number, len: number, wide: number, rise: number, droop: number, greens: number[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], S = 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, up = rise * (1 - (i / n) * 1.25), L = len * (0.85 + ((i * 7) % 5) * 0.06), ax = Math.cos(a), az = Math.sin(a), at = (k: number): [number, number] => [L * k * (1 - 0.18 * k * k), y + L * (up * k - droop * k * k)]; color.set(greens[i % greens.length]).multiplyScalar(0.8 + ((i * 3) % 5) * 0.08);
    for (let j = 0; j < S; j++) { const [m0, y0] = at(j / S), [m1, y1] = at((j + 1) / S), fold = 0.16 * wide; for (const s of [-1, 1]) { const p = (m: number, h: number, o: number): number[] => [ax * m - az * o * s * wide, h - o * fold * 2, az * m + ax * o * s * wide], A = p(m0, y0, 0), B = p(m1, y1, 0), C = p(m1, y1, 0.5), D = p(m0, y0, 0.5), u0 = j / S, u1 = (j + 1) / S, t = 0.5 + s * 0.5; pos.push(...A, ...B, ...C, ...A, ...C, ...D); uv.push(u0, 0.5, u1, 0.5, u1, t, u0, 0.5, u1, t, u0, t); for (let k = 0; k < 6; k++) { nor.push(ax * 0.25 - az * s * 0.3, 0.9, az * 0.25 + ax * s * 0.3); col.push(color.r, color.g, color.b); } } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
/** A trunk that leans a little, ringed, and branches towards the balls of leaves. */
const trunk = (c: number, h: number, r0: number, r1: number, lean = 0, branches: number[][] = []) => melt([...Array.from({ length: 6 }, (_, i) => { const k = (i + 0.5) / 6; return rod(i % 2 ? c : new THREE.Color(c).multiplyScalar(0.9).getHex(), r0 + (r1 - r0) * ((i + 1) / 6), r0 + (r1 - r0) * (i / 6), h / 6 + 0.02, { x: lean * k * k, y: h * k, rz: -lean * k * 0.3 }, 10); }),
  ...branches.map(([x, y, z]) => { const y0 = h * 0.8, d = Math.hypot(x, y - y0, z), g = new THREE.CylinderGeometry(r1 * 0.3, r1 * 0.75, d, 7).translate(0, d / 2, 0), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y - y0, z).normalize()); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition(0, y0, 0)); return tint(g, c); })], true);
const MIDGREEN = [0x4f7d35, 0x5f9140, 0x44702f, 0x6fa04a], OLIVE = [0x7d8f62, 0x8a9b70, 0x6b7f55], DEEP = [0x2f5a35, 0x3a6a3c, 0x274d2e], round = [[0, 3.6, 0, 1.45, 0.8], [1.15, 3.2, 0.35, 0.95, 0.8], [-1, 3.3, -0.5, 1, 0.8], [0.1, 3.1, 1.1, 0.9, 0.8], [-0.2, 4.5, 0.1, 0.95, 0.8]];
const broad = (greens: number[], bloom?: [number, number], balls = round, bark = 0x6e5a48): Leaves => ({ wood: trunk(bark, 2.7, 0.19, 0.12, 0.05, balls), leaves: cards(balls, 210, 0.95, greens, bloom), look: 'leafy' });
const TREES: Record<TreeKind, () => Leaves> = {
  round: () => broad(MIDGREEN), plane: () => broad([0x6b9440, 0x7ba34c, 0x5a8238], undefined, round, 0x9a917c), blossom: () => broad([0x7a9a55], [0xf3b6cc, 0.82]), flame: () => broad([0x4f8a35, 0x64a045], [0xe2401f, 0.5], [[0, 3.7, 0, 1.6, 0.42], [1.5, 3.5, 0.3, 1.1, 0.42], [-1.4, 3.5, -0.4, 1.15, 0.42], [0.2, 3.4, 1.4, 1, 0.42], [-0.3, 3.5, -1.3, 1, 0.42]]), jacaranda: () => broad([0x6f8f58], [0x8a6fce, 0.75]), olive: () => broad(OLIVE),
  pine: () => ({ wood: trunk(0x6a4a36, 4.6, 0.17, 0.05), leaves: cards([[0, 2.2, 0, 1.25, 0.4], [0, 3, 0, 1.05, 0.4], [0, 3.8, 0, 0.8, 0.45], [0, 4.6, 0, 0.5, 0.7]], 170, 0.75, DEEP), look: 'leafy' }), fir: () => ({ wood: trunk(0x5a4030, 5, 0.17, 0.04), leaves: cards([[0, 1.4, 0, 1.3, 0.4], [0, 2.3, 0, 1.1, 0.4], [0, 3.2, 0, 0.85, 0.45], [0, 4.1, 0, 0.6, 0.5], [0, 5, 0, 0.35, 0.9]], 200, 0.7, DEEP), look: 'leafy' }),
  stonePine: () => ({ wood: trunk(0x8a5a40, 4.6, 0.2, 0.13, 0.15, [[1.2, 5, 0.4], [-1.1, 5, -0.5], [0.2, 5, 1.2]]), leaves: cards([[0, 5.3, 0, 1.9, 0.33], [1.3, 5.2, 0.4, 1.1, 0.35], [-1.2, 5.2, -0.6, 1.1, 0.35]], 200, 0.8, DEEP), look: 'leafy' }), cypress: () => ({ wood: trunk(0x5a4636, 1.2, 0.13, 0.1), leaves: cards([[0, 1.4, 0, 0.5, 1.4], [0, 2.6, 0, 0.48, 1.6], [0, 3.8, 0, 0.36, 1.7], [0, 4.8, 0, 0.2, 2]], 170, 0.55, DEEP), look: 'leafy' }),
  palm: () => ({ wood: trunk(0x9a8468, 5.2, 0.19, 0.12, 0.5), leaves: crown(17, 5.2, 2.9, 0.95, 0.75, 1.05, MIDGREEN).translate(0.5, 0, 0), look: 'frond' }), areca: () => ({ wood: melt([trunk(0xb0a68a, 5.4, 0.1, 0.075), rod(0x7fa04a, 0.085, 0.1, 0.8, { y: 5.6 }, 10)], true), leaves: crown(10, 5.9, 1.9, 0.8, 0.85, 1.05, MIDGREEN), look: 'frond' }), banana: () => ({ wood: trunk(0x8fa05a, 1.9, 0.15, 0.1), leaves: crown(10, 1.8, 2, 0.75, 1.15, 1.15, [0x6fa63c, 0x83b84a, 0x5c9234]), look: 'blade' }),
};
const LOW: Partial<Record<Prop, () => Leaves>> = {
  bush: () => ({ wood: null, leaves: cards([[0, 0.42, 0, 0.62, 0.7], [0.5, 0.35, 0.2, 0.45, 0.7], [-0.4, 0.33, 0.3, 0.45, 0.7]], 70, 0.42, MIDGREEN), look: 'leafy' }), flowers: () => ({ wood: null, leaves: cards([[0.2, 0.3, 0.1, 0.45, 0.6], [-0.4, 0.28, -0.1, 0.42, 0.6]], 64, 0.3, MIDGREEN, [0xe8587e, 0.4]), look: 'leafy' }), vine: () => ({ wood: null, leaves: cards([[0, 0.2, 0, 0.5, 0.7], [0.45, 0.45, 0.1, 0.42, 0.7]], 60, 0.36, MIDGREEN, [0xd8307c, 0.6]), look: 'leafy' }),
};
/** A silk lantern seen from close by: round, ribbed, with caps and a tassel. */
export const silkLantern = () => melt([tint(new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * Math.PI * 0.86; return new THREE.Vector2(Math.cos(a) * 0.45, Math.sin(a) * 0.37); }), 28), 0xffffff), ...Array.from({ length: 14 }, (_, i) => tint(new THREE.TorusGeometry(0.41, 0.006, 4, 16, Math.PI * 0.8).rotateZ(-Math.PI * 0.4).scale(1.1, 0.92, 1).rotateY((i / 14) * Math.PI * 2), 0xc9b89a)), rod(0x8a5a2a, 0.12, 0.12, 0.07, { y: 0.38 }, 16), rod(0x8a5a2a, 0.12, 0.12, 0.07, { y: -0.38 }, 16), rod(0xc9882a, 0.02, 0.06, 0.4, { y: -0.62 }, 10)], true);
export class Garden {
  private look: Record<Leaves['look'], THREE.Material>; private bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }); private made = new Map<string, Leaves>();
  constructor(time: { value: number }) { const of = (map: THREE.Texture) => { const m = leafLook(time); m.map = map; m.alphaTest = 0.45; return m; }; this.look = { leafy: of(leafy()), frond: of(frond()), blade: of(blade()) }; }
  private of(key: string, make: () => Leaves) { let l = this.made.get(key); if (!l) this.made.set(key, (l = make())); return l; }
  /** The parts of a tree, as tall as the plain one it stands in for. */
  tree(kind: TreeKind): [THREE.BufferGeometry, THREE.Material][] {
    const l = this.of(kind, () => { const l = TREES[kind](), plain = treeShape(kind, false), top = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.y; }, k = top(plain) / top(l.leaves); l.leaves.scale(k, k, k); l.wood?.scale(k, k, k); return l; });
    return [...(l.wood ? [[l.wood, this.bark] as [THREE.BufferGeometry, THREE.Material]] : []), [l.leaves, this.look[l.look]]];
  }
  prop(kind: Prop): [THREE.BufferGeometry, THREE.Material] | null { const f = LOW[kind]; if (!f) return null; const l = this.of(`p${kind}`, f); return [l.leaves, this.look[l.look]]; }
}

