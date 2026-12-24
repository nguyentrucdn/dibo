import * as THREE from 'three';
import type { TreeKind } from './cityStyle';
import { LIE, ball, box, loft, melt, rod, tint } from './shapes';

/** What grows and stands about in the 3D city: trees, bushes, lamps, poles, stalls, lanterns, boats and people. Metres, standing on y = 0. */

const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** A clump of leaves: [x, y, z, how big, how flat]. */
type Clump = [number, number, number, number, number?];
/** Leaves: rough balls, dark below and inside, light on top, every facet a little different. `fine`: near enough to see them. */
function leaves(clumps: Clump[], dark: number, light: number, fine: boolean, fleck?: [number, number]): THREE.BufferGeometry[] {
  const D = new THREE.Color(dark), L = new THREE.Color(light), F = fleck && new THREE.Color(fleck[0]), c = new THREE.Color(), mid = clumps.reduce((s, k) => s.add(new THREE.Vector3(k[0], k[1], k[2])), new THREE.Vector3()).divideScalar(clumps.length), top = Math.max(...clumps.map(k => k[1] + k[3])), low = Math.min(...clumps.map(k => k[1] - k[3]));
  return clumps.map(([x, y, z, r, flat = 1], i) => {
    const g = tint(new THREE.IcosahedronGeometry(1, fine ? 1 : 0), 0xffffff), p = g.attributes.position, n = g.attributes.normal, col = g.attributes.color, v = new THREE.Vector3();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).normalize();
      const rough = 1 + (rnd(Math.round(v.x * 50) + Math.round(v.y * 50) * 7 + Math.round(v.z * 50) * 13 + i) - 0.5) * 0.42;
      p.setXYZ(k, x + v.x * r * rough, y + v.y * r * rough * flat, z + v.z * r * rough);
      const at = Math.max(0, Math.min(1, ((p.getY(k) - low) / (top - low)) * 0.65 + (v.y * 0.5 + 0.5) * 0.35)), f = Math.floor(k / 3) * 3 + i * 1000;
      c.copy(D).lerp(L, at); if (F && rnd(f + 5) < fleck![1] && v.y > -0.3) c.copy(F); c.multiplyScalar(0.88 + rnd(f) * 0.24); col.setXYZ(k, c.r, c.g, c.b);
      v.add(new THREE.Vector3(x, y, z).sub(mid).divideScalar(r * 1.6)).normalize(); n.setXYZ(k, v.x, v.y, v.z);
    }
    return g;
  });
}
const ringOf = (n: number, out: number, y: number, r: number, flat = 1, turn = 0): Clump[] => Array.from({ length: n }, (_, i) => { const a = turn + (i * Math.PI * 2) / n; return [Math.cos(a) * out, y + (rnd(i + n) - 0.5) * r * 0.5, Math.sin(a) * out, r * (0.85 + rnd(i * 3 + n) * 0.3), flat]; });
/** A long leaf: up and out from the crown, then bending down, folded along its middle. */
function frond(a: number, y: number, len: number, wide: number, rise: number, droop: number, color: number, fine: boolean, x0 = 0): THREE.BufferGeometry {
  const N = fine ? 5 : 2, pos: number[] = [], at = (k: number, s: number) => { const t = k / N, o = len * t, w = wide * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) * s; return [x0 + Math.cos(a) * o - Math.sin(a) * w, y + rise * t * 2 - droop * t * t - Math.abs(w) * 0.45, Math.sin(a) * o + Math.cos(a) * w]; };
  for (let k = 0; k < N; k++) for (const s of [-1, 1]) { const A = at(k, 0), B = at(k + 1, 0), C = at(k + 1, s), D = at(k, s); for (const q of s > 0 ? [A, C, B, A, D, C] : [A, B, C, A, C, D]) pos.push(...q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  // (Leaves shine from above, whichever way they are bent.)
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.4, 0.85, n.getZ(i) * 0.4);
  return tint(g, color);
}
/** A trunk through these points [x, height, z, how thick]. */
const trunk = (c: number, pts: [number, number, number, number][], n = 6) => pts.slice(1).map((b, i) => {
  const a = pts[i], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = new THREE.CylinderGeometry(b[3], a[3], d.length(), n, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return tint(g, c, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 });
});
const BARK = 0x6b4e38, GREY = 0x8b7f70;

const TREE: Record<TreeKind, (fine: boolean) => THREE.BufferGeometry[]> = {
  round: f => [...trunk(BARK, [[0, 0, 0, 0.26], [0.1, 1.8, 0, 0.18], [0.1, 3, 0.1, 0.12]]), ...trunk(BARK, [[0.1, 1.7, 0, 0.12], [1, 3, 0.5, 0.06]], 4), ...leaves([[0, 4.7, 0, 1.6], ...ringOf(4, 1.35, 3.7, 1.25)], 0x2f6b2c, 0x86bb4d, f)],
  // Tall street trees with patchy bark and a high crown.
  plane: f => [...trunk(GREY, [[0, 0, 0, 0.34], [0, 3, 0, 0.26], [0.2, 5, 0.1, 0.17]]), ...trunk(GREY, [[0, 2.9, 0, 0.17], [-1.2, 4.8, 0.5, 0.08]], 4), ...trunk(GREY, [[0, 3.1, 0, 0.17], [1, 5, -0.8, 0.08]], 4), ...leaves([[0.1, 8, 0, 1.75], ...ringOf(5, 1.6, 6.2, 1.55, 1.05, 0.4)], 0x3a6a2d, 0x92bd55, f)],
  // Spreading, with scarlet flowers.
  flame: f => [...trunk(GREY, [[0, 0, 0, 0.3], [0.2, 2.4, 0, 0.22]]), ...[0.3, 2.4, 4.5].flatMap(a => trunk(GREY, [[0.2, 2.3, 0, 0.14], [0.2 + Math.cos(a) * 1.7, 3.9, Math.sin(a) * 1.7, 0.06]], 4)), ...leaves([[0, 4.7, 0, 1.7, 0.5], ...ringOf(3, 2, 4.2, 1.3, 0.5, 0.5)], 0x3f7a30, 0x86b848, f), ...leaves([[0.3, 5.35, 0.2, 1.25, 0.5], ...ringOf(5, 1.9, 4.85, 1, 0.5)], 0xb52d1c, 0xf0572e, f, [0xd8401f, 0.3])],
  blossom: f => [...trunk(0x5c4238, [[0, 0, 0, 0.2], [0.15, 1.5, 0, 0.15]]), ...[0.4, 2.5, 4.6].flatMap(a => trunk(0x5c4238, [[0.15, 1.4, 0, 0.1], [0.15 + Math.cos(a) * 1.2, 3, Math.sin(a) * 1.2, 0.05]], 4)), ...leaves([[0, 4, 0, 1.2, 0.8], ...ringOf(5, 1.35, 3.3, 0.98, 0.8)], 0xdc7f9f, 0xffc4d8, f, [0xffd3e2, 0.3])],
  jacaranda: f => [...trunk(GREY, [[0, 0, 0, 0.24], [0.15, 2.2, 0, 0.17]]), ...[0.4, 2.5, 4.6].flatMap(a => trunk(GREY, [[0.15, 2.1, 0, 0.12], [0.15 + Math.cos(a) * 1.5, 4, Math.sin(a) * 1.5, 0.05]], 4)), ...leaves([[0, 5.6, 0, 1.5, 0.75], ...ringOf(5, 1.65, 4.7, 1.2, 0.75)], 0x6d55ad, 0xb9a4ec, f, [0xa58be0, 0.3])],
  olive: f => [...trunk(0x7d7264, [[0, 0, 0, 0.28], [0.25, 0.9, 0.1, 0.2], [0, 1.7, 0, 0.12]]), ...leaves([[0, 2.9, 0, 1.05], ...ringOf(3, 0.9, 2.4, 0.9)], 0x5d7350, 0xb3c199, f)],
  // Đà Lạt's pines: a tall bare reddish trunk, needles in clouds near the top.
  pine: f => [...trunk(0x8a5a40, [[0, 0, 0, 0.27], [0.12, 5, 0.05, 0.2], [0, 9.5, 0, 0.1]]), ...[[1, 6, 0.5], [3.1, 7, 0.45], [5, 7.9, 0.4]].flatMap(([a, y, k]) => trunk(0x8a5a40, [[0.05, y - 0.5, 0, 0.08], [Math.cos(a) * 3 * k, y + 0.2, Math.sin(a) * 3 * k, 0.04]], 4)), ...leaves([[0, 10.2, 0, 1.05, 0.95], [0.5, 9, 0.7, 1.15, 0.6], [-0.9, 8.6, -0.4, 1.1, 0.6], [1.3, 6.4, 1.2, 0.95, 0.5], [-1.5, 7.2, 0.1, 1, 0.5], [0.5, 8, -1.2, 1.05, 0.55]], 0x1f4d33, 0x5f9455, f)],
  fir: f => [...trunk(BARK, [[0, 0, 0, 0.24], [0, 2, 0, 0.18]]), ...[[2, 2.6, 2.4], [1.65, 2.4, 3.9], [1.25, 2.2, 5.3], [0.8, 2, 6.7]].flatMap(([r, h, y], i) => { const g = new THREE.ConeGeometry(r, h, f ? 12 : 6, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const s = k % 2 ? 0.8 : 1.1; p.setXYZ(k, p.getX(k) * s, p.getY(k) - (k % 2 ? 0 : 0.25), p.getZ(k) * s); } return [tint(g, [0x24573a, 0x2b6341, 0x357249, 0x458253][i], { y, ry: i })]; })],
  // The Mediterranean's umbrella.
  stonePine: f => [...trunk(0x84593f, [[0, 0, 0, 0.3], [0.35, 3.4, 0, 0.22], [0.2, 6.2, 0, 0.14]]), ...[0.5, 2.6, 4.7].flatMap(a => trunk(0x84593f, [[0.3, 4.8, 0, 0.12], [0.2 + Math.cos(a) * 1.8, 6.6, Math.sin(a) * 1.8, 0.06]], 4)), ...leaves([[0.2, 7.5, 0, 1.6, 0.5], ...ringOf(5, 1.9, 7.1, 1.35, 0.48)], 0x2c5a34, 0x76a456, f)],
  cypress: f => [...trunk(BARK, [[0, 0, 0, 0.16], [0, 1, 0, 0.14]]), ...leaves([[0, 2.2, 0, 0.85, 1.7], [0.05, 4.2, 0, 0.8, 1.8], [0, 6.4, 0, 0.6, 1.9]], 0x1f4a30, 0x4c7a47, f)],
  // Coconut: a leaning ringed trunk, long drooping leaves, nuts.
  palm: f => { const top = [0.95, 7.6, 0] as const; return [...trunk(0x9a8468, [[0, 0, 0, 0.26], [0.12, 2, 0, 0.18], [0.4, 4.6, 0, 0.15], [top[0], top[1], 0, 0.13]]), ...Array.from({ length: f ? 13 : 8 }, (_, i) => frond(i * 2.4, top[1], 3.1 + rnd(i) * 0.6, 0.42, i % 3 ? 0.55 : 1.15, i % 3 ? 2.6 : 2, [0x4c8f3c, 0x66a845, 0x3f7f38][i % 3], f, top[0])), ...[0, 2.1, 4.2].map(a => ball(0x7a8f3a, 0.2, { x: top[0] + Math.cos(a) * 0.28, y: top[1] - 0.25, z: Math.sin(a) * 0.28 }))]; },
  // Areca: slender and straight, a small crown.
  areca: f => [...trunk(0xa39a84, [[0, 0, 0, 0.12], [0, 5.6, 0, 0.09]], 5), rod(0x7fae52, 0.1, 0.14, 0.9, { y: 6 }, 6), ...Array.from({ length: f ? 9 : 6 }, (_, i) => frond(i * 2.4, 6.4, 1.75, 0.36, 0.75, 1.75, i % 2 ? 0x4f9641 : 0x6db04a, f))],
  banana: f => [rod(0x9aa85c, 0.13, 0.2, 1.7, { y: 0.85 }, 6), ...Array.from({ length: 7 }, (_, i) => frond(i * 2.4, 1.6, 2 + rnd(i) * 0.4, 0.42, 1.15, 1.5 + (i % 3) * 0.5, i % 2 ? 0x6fb544 : 0x8cc751, f)), ...Array.from({ length: 5 }, (_, i) => frond(i * 2.4 + 1, 0.7, 1.2, 0.3, 0.8, 1, 0x7dbd4a, f, 0.8))],
};
export const treeShape = (kind: TreeKind, fine: boolean) => melt(TREE[kind](fine).map(even), true);
/** (Shapes can only be melted together if they hold the same things.) */
const even = (g: THREE.BufferGeometry) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
/** How it is lit; leaves and flowers sway. */
export function leafLook(time: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float bend = uTime * 1.3 + instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.09; transformed.xz += vec2(sin(bend), cos(bend * 0.8)) * position.y * position.y * 0.0028 + sin(uTime * 3.1 + position.x * 2.0 + position.z) * 0.012 * position.y;
      #endif`);
    // Seen from behind, a leaf is as bright as from the front.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  return m;
}

export type Prop = 'bush' | 'flowers' | 'vine' | 'lamp' | 'pole' | 'stall' | 'parked' | 'bench' | 'lantern' | 'sampan' | 'swan' | 'rowboat';
const wheel = (x: number, z: number, r = 0.32, w = 0.14) => [rod(0x1d1f22, r, r, w, { x, y: r, z, rx: LIE }, 12), rod(0xb8bec4, r * 0.5, r * 0.5, w + 0.02, { x, y: r, z, rx: LIE }, 8)];
/** A scooter; its panels are white, to be painted. */
const scooter = () => [...wheel(-0.62, 0), ...wheel(0.62, 0), box(0xffffff, 0.95, 0.3, 0.3, { x: -0.32, y: 0.68 }), box(0xffffff, 0.5, 0.12, 0.34, { x: 0.18, y: 0.42 }), box(0xffffff, 0.12, 0.75, 0.4, { x: 0.46, y: 0.75, rz: 0.3 }), box(0x24272b, 0.8, 0.1, 0.3, { x: -0.3, y: 0.88 }), rod(0x3b4046, 0.03, 0.03, 0.62, { x: 0.38, y: 1.12, rx: LIE }, 5), box(0xfff3c4, 0.08, 0.14, 0.18, { x: 0.52, y: 1.02 }), rod(0x8a9096, 0.05, 0.05, 0.6, { x: -0.55, y: 0.36, z: 0.2, rz: LIE }, 6)];
const PROP: Record<Prop, () => THREE.BufferGeometry[]> = {
  bush: () => leaves([[0, 0.45, 0, 0.62, 0.8], [0.55, 0.38, 0.2, 0.48, 0.8], [-0.4, 0.35, 0.35, 0.45, 0.8]], 0x356b2f, 0x8cbd50, false),
  flowers: () => [[0.2, 0.33, 0.1, 0.5, 0xff5c8a], [-0.4, 0.3, -0.1, 0.44, 0xffd23f]].flatMap(([x, y, z, r, c]) => leaves([[x, y, z, r, 0.75]], 0x3f7a35, 0x7fb84a, true, [c, 0.45])),
  // Bougainvillea.
  vine: () => leaves([[0, 0.2, 0, 0.55, 0.8], [0.45, 0.5, 0.1, 0.45, 0.8]], 0x3f7a35, 0x7fb84a, true, [0xe0287c, 0.68]),
  lamp: () => [rod(0x3d464d, 0.07, 0.12, 5.4, { y: 2.7 }, 6), rod(0x3d464d, 0.05, 0.05, 1.3, { x: 0.6, y: 5.35, rz: LIE - 0.15 }, 5), box(0x2f363c, 0.7, 0.12, 0.26, { x: 1.35, y: 5.45 }), box(0xfff0c4, 0.55, 0.05, 0.2, { x: 1.35, y: 5.37 })],
  // Concrete, with cross-arms, a coil of spare cable and a meter box.
  pole: () => [rod(0xa9aaa5, 0.12, 0.19, 8.2, { y: 4.1 }, 8), ...[7.8, 7, 6.2].map(y => box(0x6b6f70, 0.12, 0.12, 1.7, { y })), ...[7.8, 7].flatMap(y => [-0.7, 0, 0.7].map(z => rod(0x7a4a34, 0.06, 0.08, 0.22, { y: y + 0.16, z }, 6))), tint(new THREE.TorusGeometry(0.32, 0.07, 5, 10), 0x25282b, { x: 0.2, y: 5.5, ry: LIE }), box(0x8c9296, 0.3, 0.55, 0.4, { x: 0.25, y: 3.2 })],
  // A cart, stools and a parasol (white: to be coloured).
  stall: () => [tint(new THREE.ConeGeometry(1.45, 0.6, 8, 1, true), 0xffffff, { y: 2.55 }), rod(0xd8d8d8, 0.035, 0.035, 2.6, { y: 1.3 }, 5), box(0xb9c2c7, 1.3, 0.75, 0.7, { x: 0.1, y: 0.72 }), box(0x8a5a3a, 1.4, 0.08, 0.8, { x: 0.1, y: 1.13 }), ...[[-0.3, 0xf0a030], [0.05, 0xd84a3a], [0.4, 0x7fb53c]].map(([x, c]) => ball(c, 0.17, { x, y: 1.28 })), ...[[0.9, 0.9], [-0.7, 1], [0.2, 1.25]].map(([x, z]) => rod(0x2f6fc4, 0.17, 0.22, 0.4, { x, y: 0.2, z }, 6))],
  parked: scooter,
  bench: () => [box(0x8a5f3f, 1.7, 0.08, 0.5, { y: 0.48 }), box(0x8a5f3f, 1.7, 0.4, 0.07, { y: 0.8, z: -0.25, rx: -0.15 }), ...[-0.65, 0.65].map(x => box(0x3d464d, 0.08, 0.48, 0.45, { x, y: 0.24 }))],
  // Silk on ribs, with a tassel (white: to be coloured).
  lantern: () => [tint(new THREE.LatheGeometry([[0.1, -0.36], [0.33, -0.22], [0.45, 0], [0.33, 0.22], [0.1, 0.36]].map(([r, y]) => new THREE.Vector2(r, y)), 8), 0xffffff), rod(0x8a5a2a, 0.12, 0.12, 0.08, { y: 0.38 }, 6), rod(0xc9882a, 0.02, 0.07, 0.4, { y: -0.6 }, 4)],
  // Long and low, turned up at both ends, under a round mat roof.
  sampan: () => [loft([{ x: -4.2, y: 0.85, w: 0.1, h: 0.1 }, { x: -3.2, y: 0.42, w: 0.62, h: 0.32 }, { x: 0, y: 0.25, w: 0.9, h: 0.36 }, { x: 3, y: 0.42, w: 0.6, h: 0.32 }, { x: 4.3, y: 1, w: 0.08, h: 0.08 }], (_x, up) => (up > 0.5 ? 0xa8794c : 0x6b4530), 10), tint(new THREE.CylinderGeometry(0.85, 0.85, 2.6, 10, 1, true, 0, Math.PI).rotateZ(LIE).rotateX(LIE), 0xb89a63, { x: -0.3, y: 0.55 }), ball(0xd9b48a, 0.18, { x: 2.3, y: 1.45 }), rod(0x5b4a8a, 0.16, 0.24, 0.7, { x: 2.3, y: 0.95 }, 6), tint(new THREE.ConeGeometry(0.36, 0.24, 8), 0xe6cf95, { x: 2.3, y: 1.68 }), ...[-2.2].map(x => tint(new THREE.LatheGeometry([[0.05, -0.2], [0.2, 0], [0.05, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 6), 0xe5391f, { x, y: 1.3 }))],
  swan: () => [loft([{ x: -1.9, y: 1.05, w: 0.1, h: 0.12 }, { x: -1.3, y: 0.7, w: 0.75, h: 0.45 }, { x: 0, y: 0.45, w: 1.05, h: 0.5 }, { x: 1.2, y: 0.5, w: 0.75, h: 0.45 }, { x: 1.8, y: 0.6, w: 0.2, h: 0.2 }], () => 0xf7f9fa, 12), ...trunk(0xf7f9fa, [[1.35, 0.7, 0, 0.25], [1.75, 1.5, 0, 0.18], [1.5, 2.3, 0, 0.15], [1.75, 2.6, 0, 0.17]], 8), ball(0xf7f9fa, 0.24, { x: 1.85, y: 2.6 }), tint(new THREE.ConeGeometry(0.12, 0.4, 6), 0xf28a1e, { x: 2.2, y: 2.53, rz: -LIE }), box(0x3a7fc4, 1.3, 0.1, 1.5, { x: -0.2, y: 2 }), ...[-0.75, 0.35].flatMap(x => [-0.6, 0.6].map(z => rod(0xd0d6da, 0.03, 0.03, 1.2, { x, y: 1.4, z }, 4)))],
  rowboat: () => [loft([{ x: -2.4, y: 0.4, w: 0.5, h: 0.3 }, { x: 0, y: 0.32, w: 0.85, h: 0.36 }, { x: 1.8, y: 0.42, w: 0.5, h: 0.32 }, { x: 2.7, y: 0.6, w: 0.05, h: 0.12 }], (_x, up) => (up > 0.55 ? 0x9a6b42 : up > 0 ? 0xf2efe6 : 0x2f5d8a), 10), ...[-1, 0.3].map(x => box(0xc79a68, 0.3, 0.08, 1.3, { x, y: 0.7 }))],
};
export const propShape = (p: Prop) => melt(PROP[p]().map(even), true);

/** A scooter with someone on it: the bike is painted. */
export const bikeShape = () => melt([...scooter(), loft([{ x: -0.02, w: 0.2, h: 0.13 }, { x: 0.3, w: 0.24, h: 0.15 }, { x: 0.58, w: 0.2, h: 0.12 }], () => 0x3f6fae, 8).rotateZ(LIE).translate(-0.2, 0.92, 0), box(0x2d3a4d, 0.5, 0.15, 0.38, { x: 0.02, y: 0.95 }), ...[-0.2, 0.2].flatMap(z => [box(0x2d3a4d, 0.14, 0.45, 0.13, { x: 0.22, y: 0.7, z }), box(0xe0ac80, 0.55, 0.09, 0.09, { x: 0.1, y: 1.28, z, rz: -0.3 })]), tint(new THREE.SphereGeometry(0.16, 8, 6), 0xe0ac80, { x: -0.16, y: 1.68 }), tint(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, 1.7), 0xf4c430, { x: -0.17, y: 1.71 })].map(even), true);
/** Someone walking; the shirt is coloured. */
export const walkerShape = () => melt([rod(0xffffff, 0.17, 0.2, 0.62, { y: 1.12 }, 8), ...[-0.09, 0.09].map(z => rod(0x3a4356, 0.08, 0.07, 0.84, { x: z, y: 0.42, z }, 5)), ...[-0.24, 0.24].map(z => rod(0xe0ac80, 0.05, 0.05, 0.6, { x: -z * 0.5, y: 1.08, z, rz: z }, 5)), tint(new THREE.SphereGeometry(0.15, 8, 6), 0xe0ac80, { y: 1.6 }), tint(new THREE.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, 0, 1.5), 0x33261f, { y: 1.62 })].map(even), true);
/** A car, a white one: each is painted its own colour. */
export const carShape = () => melt([
  loft([{ x: -2.1, y: 0.72, w: 0.78, h: 0.26, flat: 0.35 }, { x: -1.9, y: 0.7, w: 0.88, h: 0.38, flat: 0.35 }, { x: 1.2, y: 0.66, w: 0.9, h: 0.36, flat: 0.35 }, { x: 1.95, y: 0.6, w: 0.84, h: 0.28, flat: 0.35 }, { x: 2.12, y: 0.56, w: 0.74, h: 0.18, flat: 0.35 }], () => 0xffffff, 16),
  loft([{ x: -1.75, y: 1.02, w: 0.72, h: 0.08, flat: 0.45 }, { x: -1.1, y: 1.14, w: 0.72, h: 0.36, flat: 0.45 }, { x: 0.2, y: 1.14, w: 0.72, h: 0.36, flat: 0.45 }, { x: 1.05, y: 0.98, w: 0.74, h: 0.08, flat: 0.45 }], (_x, up) => (up > 0.75 ? 0xffffff : 0x2c3a44), 16),
  ...[-1.3, 1.3].flatMap(x => [-0.82, 0.82].flatMap(z => wheel(x, z, 0.34, 0.22))), ...[-0.55, 0.55].flatMap(z => [box(0xfff6d6, 0.08, 0.14, 0.32, { x: 2.08, y: 0.66, z }), box(0xc62828, 0.08, 0.14, 0.32, { x: -2.08, y: 0.78, z })]),
].map(even), true);
