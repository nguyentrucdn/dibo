import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Building blocks for the 3D models: coloured shapes, melted together. Everything faces +x, up is +y, right is +z. Metres. */
type At = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number };
export const LIE = Math.PI / 2;

/** A shape in one colour (corners not shared, so that shapes can be melted together), moved and turned into place. */
export const tint = (g: THREE.BufferGeometry, color: number, p: At = {}): THREE.BufferGeometry => {
  let geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  geo = geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
};
export const box = (c: number, x: number, y: number, z: number, p?: At) => tint(new THREE.BoxGeometry(x, y, z), c, p);
export const rod = (c: number, r0: number, r1: number, h: number, p?: At, n = 10) => tint(new THREE.CylinderGeometry(r0, r1, h, n), c, p);
export const ball = (c: number, r: number, p?: At) => tint(new THREE.IcosahedronGeometry(r, 1), c, p);
/** One mesh of many: every face flat, or (`smooth`) as round as the shapes were made. */
export const melt = (parts: THREE.BufferGeometry[], smooth = false) => { const g = mergeGeometries(parts)!; if (!smooth) g.computeVertexNormals(); return g; };

/** A cross-section of a body: where along it, how high its middle is, half its width and height. `flat`: how square (1: round). */
export type Rib = { x: number; y?: number; w: number; h: number; flat?: number };
/** A smooth body through its ribs, back to front, closed at both ends. `paint`: the colour at `x`, going round (`up`: −1 under, 1 on top; `side`: 1 on the right). */
export function loft(ribs: Rib[], paint: (x: number, up: number, side: number) => number, sides = 20): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [], c = new THREE.Color(), color: number[] = [];
  const pow = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
  for (const r of ribs) for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2, k = r.flat ?? 1;
    pos.push(r.x, (r.y ?? 0) + pow(Math.sin(a), k) * r.h, pow(Math.cos(a), k) * r.w);
  }
  for (let j = 0; j + 1 < ribs.length; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + ((i + 1) % sides); index.push(a, a + sides, b, b, a + sides, b + sides); }
  const cap = (j: number, front: boolean) => { const n = pos.length / 3, r = ribs[j]; pos.push(r.x, r.y ?? 0, 0); for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + ((i + 1) % sides); index.push(...(front ? [n, b, a] : [n, a, b])); } };
  cap(0, false); cap(ribs.length - 1, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  const flat = g.toNonIndexed();
  // Each panel (two triangles between two ribs) in one colour, so that stripes run straight along the body.
  const panel = (x: number, i: number) => { const a = ((i + 0.5) / sides) * Math.PI * 2; c.set(paint(x, Math.sin(a), Math.cos(a))); };
  for (let j = 0; j + 1 < ribs.length; j++) for (let i = 0; i < sides; i++) { panel((ribs[j].x + ribs[j + 1].x) / 2, i); for (let k = 0; k < 6; k++) color.push(c.r, c.g, c.b); }
  for (const r of [ribs[0], ribs[ribs.length - 1]]) for (let i = 0; i < sides; i++) { panel(r.x, i); for (let k = 0; k < 3; k++) color.push(c.r, c.g, c.b); }
  flat.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return flat;
}

/** One end of a wing: its front and back edge (x), how far out (z), how high (y) and how thick. */
export type Chord = { le: number; te: number; z: number; y?: number; t: number };
/** A wing (or a fin, turned up) between two chords: sharp edges front and back, thickest a third of the way back. */
export function wing(c: number, a: Chord, b: Chord, edge?: number): THREE.BufferGeometry {
  const at = (k: Chord) => { const y = k.y ?? 0, m = k.le + (k.te - k.le) * 0.35; return [[k.le, y, k.z], [m, y + k.t / 2, k.z], [k.te, y, k.z], [m, y - k.t / 2, k.z]] as const; };
  const A = at(a), B = at(b), out = b.z > a.z, pos: number[] = [], col: number[] = [], C = new THREE.Color(c), E = new THREE.Color(edge ?? c);
  const quad = (p: readonly number[], q: readonly number[], r: readonly number[], s: readonly number[], k: THREE.Color) => { const f = out ? [p, q, r, p, r, s] : [p, r, q, p, s, r]; for (const v of f) { pos.push(...v); col.push(k.r, k.g, k.b); } };
  quad(A[0], A[1], B[1], B[0], E); quad(A[1], A[2], B[2], B[1], C); quad(A[2], A[3], B[3], B[2], C); quad(A[3], A[0], B[0], B[3], E); quad(B[0], B[1], B[2], B[3], E); quad(A[3], A[2], A[1], A[0], C);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Something turned on a lathe: `line` from the bottom up as [out, height], a colour for each step of it. */
export function turned(line: [number, number][], colors: number[], sides = 32): THREE.BufferGeometry {
  return melt(line.slice(1).map((b, i) => tint(new THREE.LatheGeometry([line[i], b].map(([r, y]) => new THREE.Vector2(r, y)), sides), colors[i])), true);
}
