import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyKind } from '../../game/enemies';
import type { CityStyle } from './cityStyle';

/**
 * The 3D Survival models: a few plain shapes each, melted into one mesh per moving part so a whole enemy is one or two
 * draws. Everything faces +x and stands on y = 0 (what flies is centred on it). Metres.
 */
export const PAINT = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 70, specular: 0x4a5058 });
/** Machines that don't fly stand on a tower this tall, so roofs don't hide them. */
export const TOWER_M = 13;

type At = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number };
const tint = (g: THREE.BufferGeometry, color: number, p: At = {}): THREE.BufferGeometry => {
  let geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  geo = geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
};
const box = (c: number, x: number, y: number, z: number, p?: At) => tint(new THREE.BoxGeometry(x, y, z), c, p);
const rod = (c: number, r0: number, r1: number, h: number, p?: At, n = 10) => tint(new THREE.CylinderGeometry(r0, r1, h, n), c, p);
const ball = (c: number, r: number, p?: At) => tint(new THREE.IcosahedronGeometry(r, 1), c, p);
/** A flat plate from its outline (x forward, z right). */
const plate = (c: number, pts: [number, number][], thick: number, p: At = {}) => {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  return tint(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2), c, p);
};
const melt = (parts: THREE.BufferGeometry[]) => { const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g; };
const LIE = Math.PI / 2;

export type Model = { root: THREE.Group; /** Turns to its target. */ gun?: THREE.Object3D; /** Spins (a rotor, a radar). */ spin?: THREE.Object3D };
type Parts = { body: THREE.BufferGeometry; gun?: [THREE.BufferGeometry, number]; spin?: [THREE.BufferGeometry, number] };

const STEEL = 0x546e7a, DARK = 0x37474f, RED = 0xe53935, ORANGE = 0xff7043, YELLOW = 0xffca28, ICE = 0x4dd0e1, VIOLET = 0x7e57c2, GREEN = 0x7cb342;

const tower = (c: number) => {
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => rod(DARK, 0.28, 0.4, TOWER_M, { x: x * 2.2, y: TOWER_M / 2, z: z * 2.2 }, 5));
  return [...legs, ...[3, 7.5].map(y => box(STEEL, 5, 0.35, 5, { y })), rod(c, 4, 3.4, 1, { y: TOWER_M }, 8)];
};
const T = TOWER_M;
const PARTS: Partial<Record<EnemyKind, () => Parts>> = {
  turret: () => ({ body: melt(tower(RED)), gun: [melt([ball(RED, 2.4), rod(DARK, 0.45, 0.55, 5.5, { x: 3.4, z: -0.9, rz: LIE }), rod(DARK, 0.45, 0.55, 5.5, { x: 3.4, z: 0.9, rz: LIE })]), T + 2] }),
  catapult: () => ({ body: melt(tower(GREEN)), gun: [melt([rod(GREEN, 2.4, 2.6, 2, {}, 8), rod(DARK, 1.3, 1, 5, { x: 1.6, y: 2, rz: -0.7 })]), T + 1.5] }),
  spinner: () => ({ body: melt(tower(ICE)), spin: [melt([ball(ICE, 2.1), ...Array.from({ length: 8 }, (_, i) => rod(DARK, 0.3, 0.45, 3, { x: Math.cos((i * Math.PI) / 4) * 2.8, z: Math.sin((i * Math.PI) / 4) * 2.8, rz: LIE, ry: 0 }, 5))]), T + 2.2] }),
  sniper: () => ({ body: melt(tower(VIOLET)), gun: [melt([box(VIOLET, 3.4, 2, 2.4), rod(DARK, 0.3, 0.4, 9, { x: 5.5, rz: LIE }), rod(YELLOW, 0.5, 0.5, 1.8, { y: 1.5, rz: LIE })]), T + 2] }),
  zapper: () => ({ body: melt([...tower(YELLOW), rod(STEEL, 0.6, 1.2, 5, { y: T + 3 }), ...[1.5, 3, 4.5].map(y => tint(new THREE.TorusGeometry(1.7 - y * 0.2, 0.28, 5, 10), YELLOW, { y: T + y, rx: LIE })), ball(ICE, 1.2, { y: T + 6 })]) }),
  rocketTruck: () => ({ body: melt(tower(ORANGE)), gun: [melt([box(DARK, 4.5, 2.6, 4), ...[-1, 1].flatMap(z => [-0.6, 0.6].map(y => rod(ORANGE, 0.5, 0.5, 5.2, { x: 0.4, y, z, rz: LIE })))]), T + 2.6] }),
  shieldTower: () => ({ body: melt([...tower(0x42a5f5), rod(STEEL, 0.8, 1.4, 4, { y: T + 2 })]), spin: [melt([tint(new THREE.TorusGeometry(2.4, 0.4, 6, 12), 0x42a5f5, {}), ball(0xe3f2fd, 1.2)]), T + 6] }),
  // Up in the air with you: a rocket sled.
  rammer: () => ({ body: melt([box(RED, 6, 2.4, 3.4), tint(new THREE.ConeGeometry(2, 3.5, 4), YELLOW, { x: 4.6, rz: -LIE }), rod(DARK, 1, 1.3, 2, { x: -3.6, rz: LIE }), plate(DARK, [[0, -5], [2, 0], [0, 5], [-2, 0]], 0.3, {})]) }),
  helicopter: () => ({ body: melt([ball(0x5d4037, 2.4), ball(ICE, 1.5, { x: 1.5, y: 0.3 }), rod(0x5d4037, 0.35, 0.8, 7, { x: -4.5, y: 0.4, rz: LIE }), box(RED, 0.3, 2.4, 1.2, { x: -7.6, y: 1.2 }), rod(DARK, 0.3, 0.3, 4.5, { y: -2.6, z: -1.4, rz: LIE }), rod(DARK, 0.3, 0.3, 4.5, { y: -2.6, z: 1.4, rz: LIE })]), spin: [melt([box(DARK, 15, 0.15, 0.7), box(DARK, 0.7, 0.15, 15)]), 2.7] }),
  airship: () => ({ body: melt([tint(new THREE.SphereGeometry(1, 16, 10).scale(15, 5.6, 5.6), 0x8e2430), tint(new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 1.2, 0.75).scale(15.2, 5.8, 5.8), 0xffb300), box(DARK, 9, 2.2, 3, { x: 1, y: -6.4 }), ...[-1, 1].flatMap(s => [plate(0xffb300, [[-15.5, 0], [-9, 0], [-14, s * 7]], 0.4), box(0xffb300, 4.5, 5.5, 0.4, { x: -13, y: s * 4 })])]) }),
};
const shapes = new Map<EnemyKind, Parts>();
export function machine(kind: EnemyKind): Model {
  let p = shapes.get(kind);
  if (!p) shapes.set(kind, (p = (PARTS[kind] ?? PARTS.turret!)()));
  const root = new THREE.Group(); root.add(new THREE.Mesh(p.body, PAINT)); root.traverse(o => { o.castShadow = true; });
  const add = (x?: [THREE.BufferGeometry, number]) => { if (!x) return undefined; const m = new THREE.Mesh(x[0], PAINT); m.position.y = x[1]; m.rotation.order = 'YZX'; m.castShadow = true; root.add(m); return m; };
  return { root, gun: add(p.gun), spin: add(p.spin) };
}
/** Where its shots come from (m up). */
export const muzzleY = (k: EnemyKind, fly: number) => (k === 'airship' || k === 'helicopter' || k === 'rammer' ? fly : TOWER_M + 2);

/** A tree, about 1 m to the middle of its crown: leafy, a palm or a pine. */
export function treeShape(kind: CityStyle['tree']): THREE.BufferGeometry {
  const TRUNK = 0x6d4c33;
  if (kind === 'palm') return melt([rod(0x8d7355, 0.08, 0.13, 2.1, { y: 1.05 }, 5), ...Array.from({ length: 7 }, (_, i) => { const a = (i * Math.PI * 2) / 7; return tint(new THREE.ConeGeometry(0.17, 1.15, 3).rotateZ(-LIE - 0.42).translate(0.52, -0.16, 0).rotateY(a), i % 2 ? 0x4f9a48 : 0x68b04f, { y: 2.15 }); }), ball(0x7a5a35, 0.13, { y: 2.05 })]);
  if (kind === 'pine') return melt([rod(TRUNK, 0.1, 0.15, 0.7, { y: 0.3 }, 5), ...[[0.8, 1.1, 0.95], [0.62, 1, 1.5], [0.4, 0.95, 2.05]].map(([r, h, y], i) => tint(new THREE.ConeGeometry(r, h, 7), [0x3a6b45, 0x447a4e, 0x4f8757][i], { y }))]);
  return melt([rod(TRUNK, 0.12, 0.17, 1, { y: 0.4 }, 5), ball(0x5fa045, 0.75, { y: 1.15 }), ball(0x74b553, 0.5, { x: 0.35, y: 1.6, z: 0.2 })]);
}
/** A motorbike and its rider; the bike is painted. */
export const bikeShape = () => melt([box(0xffffff, 1.5, 0.45, 0.4, { y: 0.75 }), box(0xffffff, 0.25, 0.9, 0.45, { x: 0.65, y: 0.95, rz: 0.25 }), ...[-0.72, 0.72].map(x => rod(0x212121, 0.36, 0.36, 0.18, { x, y: 0.36, rx: LIE }, 8)), box(0x3f5d8a, 0.45, 0.85, 0.55, { x: -0.15, y: 1.4 }), ball(0xffcc80, 0.24, { x: -0.1, y: 2 }), tint(new THREE.SphereGeometry(0.29, 6, 4, 0, Math.PI * 2, 0, 1.6), 0xe53935, { x: -0.1, y: 2.03 })]);
/** A car, a white one: each is painted its own colour. */
export const carShape = () => melt([box(0xffffff, 4.3, 0.9, 1.9, { y: 0.75 }), box(0x455a64, 2.2, 0.75, 1.7, { x: -0.2, y: 1.5 }), box(0xffffff, 1.8, 0.12, 1.6, { x: -0.2, y: 1.92 }), ...[-1.3, 1.3].flatMap(x => [-0.9, 0.9].map(z => rod(0x212121, 0.42, 0.42, 0.3, { x, y: 0.42, z, rx: LIE }, 8)))]);

/** Your Starfighter. */
export function starfighter(): THREE.Group {
  const g = new THREE.Group(), W = 0xeceff1, B = 0x1e88e5;
  g.add(new THREE.Mesh(melt([
    rod(W, 0.9, 1.1, 6, { x: -0.6, rz: LIE }), rod(0x455a64, 0.95, 0.6, 0.8, { x: -3.8, rz: LIE }), tint(new THREE.ConeGeometry(0.9, 3.4, 10), B, { x: 4.1, rz: -LIE }), ball(0x263238, 0.85, { x: 1.4, y: 0.75 }),
    ...[-1, 1].flatMap(s => [
      plate(W, [[1.6, 0], [-2.2, s * 6], [-3.6, s * 6], [-3.2, 0]], 0.25, { y: -0.2 }), plate(B, [[-1.6, s * 5], [-2.2, s * 6], [-3.6, s * 6], [-3.5, s * 5]], 0.3, { y: -0.2 }),
      rod(0x455a64, 0.6, 0.7, 3.6, { x: -2.6, z: s * 1.6, rz: LIE }), rod(0x455a64, 0.16, 0.16, 3, { x: 0.4, y: -0.3, z: s * 2.5, rz: LIE }, 6),
      tint(new THREE.BoxGeometry(2, 2.2, 0.2), B, { x: -3.2, y: 1.3, z: s * 1.6, rx: s * 0.35 }),
    ]),
  ]), PAINT));
  g.children[0].castShadow = true;
  for (const s of [-1, 1]) {
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3, 8).rotateZ(Math.PI / 2).translate(-1.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0x80e5ff, transparent: true, opacity: 0.85 }));
    fire.position.set(-4.4, 0, s * 1.6); fire.name = 'fire'; g.add(fire);
  }
  return g;
}
