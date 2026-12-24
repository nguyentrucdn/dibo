import * as THREE from 'three';
import type { EnemyKind } from '../../game/enemies';
import type { CityStyle } from './cityStyle';
import { LIE, ball, box, loft, melt, rod, tint, wing } from './shapes';

/**
 * The 3D Survival models: a few plain shapes each, melted into one mesh per moving part so a whole enemy is one or two
 * draws. Everything faces +x and stands on y = 0 (what flies is centred on it). Metres.
 */
export const PAINT = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 70, specular: 0x4a5058 });
/** What flies has rounded bodies, so it is lit smoothly. */
const SLEEK = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x6a7078 });
/** Machines that don't fly stand on a tower this tall, so roofs don't hide them. */
export const TOWER_M = 13;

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
  // Up in the air with you: a red interceptor with swept-forward wings, built to ram.
  rammer: () => ({ body: melt([
    loft([{ x: -3.6, w: 0.75, h: 0.7 }, { x: -2, w: 1.15, h: 0.95, flat: 0.8 }, { x: 0.5, w: 1.1, h: 0.9 }, { x: 2.4, w: 0.8, h: 0.7 }, { x: 4, w: 0.55, h: 0.5 }, { x: 6, w: 0.04, h: 0.04 }], (x, up, z) => (x > 3.6 ? YELLOW : up < -0.4 ? DARK : Math.abs(z) < 0.22 ? DARK : RED), 18),
    loft([{ x: 0.4, y: 0.7, w: 0.1, h: 0.05 }, { x: 1.2, y: 0.7, w: 0.42, h: 0.42 }, { x: 2.6, y: 0.5, w: 0.1, h: 0.08 }], () => 0x212121, 12),
    ...[-1, 1].flatMap(s => [wing(RED, { le: -0.6, te: -2.9, z: s * 0.9, t: 0.35 }, { le: 1.6, te: 0.5, z: s * 4.8, y: 0.2, t: 0.08 }, YELLOW), wing(RED, { le: 2.6, te: 1.6, z: s * 0.6, y: 0.1, t: 0.15 }, { le: 1.9, te: 1.4, z: s * 2, y: 0.15, t: 0.05 }, YELLOW), tint(wing(RED, { le: 0.9, te: -0.9, z: 0, t: 0.14 }, { le: -0.6, te: -1.4, z: s * 1.9, t: 0.05 }, DARK), RED, { x: -2.7, y: 0.6, z: s * 0.7, rx: -s * 1.15 }), rod(0xff9100, 0.35, 0.2, 0.9, { x: -3.9, z: s * 0.42, rz: -LIE }, 10)]),
    rod(DARK, 0.62, 0.7, 0.6, { x: -3.7, rz: LIE }, 14),
  ], true) }),
  helicopter: () => ({ body: melt([
    loft([{ x: -8, y: 1, w: 0.14, h: 0.2 }, { x: -4, y: 0.7, w: 0.32, h: 0.42 }, { x: -2.2, y: 0.35, w: 1.05, h: 1.15 }, { x: -0.5, y: 0.1, w: 1.45, h: 1.6, flat: 0.85 }, { x: 1.4, y: -0.05, w: 1.35, h: 1.45, flat: 0.85 }, { x: 2.8, y: -0.35, w: 0.95, h: 0.95 }, { x: 3.7, y: -0.6, w: 0.35, h: 0.35 }], (x, up) => (x > -6.4 && x < -5.8 ? YELLOW : up < -0.45 ? 0x3e2f27 : 0x6b5344), 20),
    loft([{ x: 0.5, y: 0.75, w: 0.9, h: 0.6 }, { x: 1.7, y: 0.5, w: 1.05, h: 0.8 }, { x: 2.8, y: 0.05, w: 0.7, h: 0.6 }, { x: 3.3, y: -0.2, w: 0.2, h: 0.2 }], () => 0x263f4d, 14),
    rod(DARK, 0.5, 0.8, 1, { x: -0.6, y: 1.9 }, 10), tint(new THREE.TorusGeometry(0.85, 0.16, 6, 14), RED, { x: -8.1, y: 1.5 }), box(DARK, 0.12, 1.5, 0.2, { x: -8.1, y: 1.5, rx: 0.4 }),
    ...[-1, 1].flatMap(s => [wing(0x5d4637, { le: 0.5, te: -0.7, z: s * 1.2, y: -0.2, t: 0.25 }, { le: 0.2, te: -0.6, z: s * 3.3, y: -0.35, t: 0.12 }, DARK), rod(DARK, 0.42, 0.42, 1.9, { x: -0.1, y: -0.75, z: s * 2.8, rz: LIE }, 12), rod(RED, 0.3, 0.3, 0.12, { x: 0.88, y: -0.75, z: s * 2.8, rz: LIE }, 10), rod(DARK, 0.13, 0.13, 5, { x: 0.2, y: -2.45, z: s * 1.35, rz: LIE }, 6), ...[-1, 1.4].map(x => rod(DARK, 0.09, 0.09, 1.4, { x, y: -1.8, z: s * 1.15, rx: -s * 0.35 }, 5))]),
    rod(DARK, 0.12, 0.12, 1.6, { x: 3.4, y: -1.2, rz: LIE }, 6),
  ], true), spin: [melt([rod(DARK, 0.35, 0.35, 0.35, {}, 8), ...[0, 1, 2, 3].map(k => { const a = k * LIE; return box(k ? 0x37474f : 0xffb300, 7.6, 0.1, 0.55, { x: Math.cos(a) * 3.9, z: -Math.sin(a) * 3.9, ry: a, rx: 0.12 }); })]), 2.6] }),
  airship: () => ({ body: melt([
    loft([{ x: -15, w: 0.4, h: 0.4 }, { x: -13, w: 2.3, h: 2.3 }, { x: -9, w: 4.4, h: 4.4 }, { x: -3, w: 5.7, h: 5.7 }, { x: 3, w: 5.8, h: 5.8 }, { x: 9, w: 4.7, h: 4.7 }, { x: 13, w: 2.6, h: 2.6 }, { x: 14.6, w: 1.1, h: 1.1 }, { x: 15.2, w: 0.2, h: 0.2 }], (x, up, z) => (x > 12.5 ? 0xffb300 : Math.abs(up) < 0.16 ? 0xffb300 : Math.round(Math.atan2(up, z) * 6) % 2 ? 0x8e2430 : 0xa22c3a), 36),
    // Its cabin with a row of lit windows, and an engine on each side.
    loft([{ x: -4, y: -6.4, w: 1, h: 0.7 }, { x: -3, y: -6.5, w: 1.6, h: 1.3, flat: 0.6 }, { x: 4, y: -6.5, w: 1.6, h: 1.3, flat: 0.6 }, { x: 6, y: -6.2, w: 0.5, h: 0.5 }], (_x, up) => (up < -0.3 ? DARK : 0x4e342e), 16),
    ...[-1, 1].flatMap(s => [...[-2, -0.6, 0.8, 2.2, 3.6].map(x => box(0xffe082, 0.8, 0.6, 0.1, { x, y: -6.4, z: s * 1.6 })), rod(DARK, 0.8, 0.6, 3, { x: -4, y: -4, z: s * 5.6, rz: LIE }, 12), rod(0xffb300, 0.3, 0.8, 0.7, { x: -2.2, y: -4, z: s * 5.6, rz: -LIE }, 12), box(DARK, 0.15, 3.4, 0.35, { x: -5.6, y: -4, z: s * 5.6, rx: 0.6 }), box(DARK, 0.5, 0.35, 2.2, { x: -4, y: -4, z: s * 4.5 }), wing(0xffb300, { le: -8.5, te: -13.5, z: s * 2.5, t: 0.8 }, { le: -12, te: -15.5, z: s * 8, t: 0.3 }, 0x8e2430), tint(wing(0xffb300, { le: 2.5, te: -2.5, z: 0, t: 0.8 }, { le: -1, te: -4.5, z: s * 5.5, t: 0.3 }, 0x8e2430), 0xffb300, { x: -11, y: s * 2.4, rx: -LIE })]),
  ], true) }),
};
const shapes = new Map<EnemyKind, Parts>();
export function machine(kind: EnemyKind): Model {
  let p = shapes.get(kind);
  if (!p) shapes.set(kind, (p = (PARTS[kind] ?? PARTS.turret!)()));
  const root = new THREE.Group(); root.add(new THREE.Mesh(p.body, muzzleY(kind, 1) === 1 ? SLEEK : PAINT)); root.traverse(o => { o.castShadow = true; });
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
