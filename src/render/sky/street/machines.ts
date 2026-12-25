import * as THREE from 'three';
import type { EnemyKind } from '../../../game/enemies';
import { machine } from '../models';
import { LIE, box, loft, melt, rod, tint, wing } from '../shapes';
import { SHOOTERS, isStreetShooter } from './shooters';

/** Every war machine of the battles, standing in the street. They face +x, their feet are at y = 0. Metres, as big as what can be hit. */
export type MachineShape = {
  body: THREE.BufferGeometry; /** Turns to what it aims at, or spins; `y`: how high it sits. */ top?: THREE.BufferGeometry; y?: number; spins?: number;
  /** Where its shots come from: ahead and up. */ muzzle: [number, number];
  /** How high it flies (its middle); it leans and turns with its way. */ air?: number;
  /** The whole of it points the way it goes (or the way its boss looks). */ heads?: true;
  /** What moves apart: a hatch's two doors, the yard a carrier leaves behind. */ extra?: THREE.BufferGeometry[];
  /** How tall it is, for what hangs over it. */ tall: number;
};
const STEEL = 0x8a959b, DARK = 0x2f363b, RED = 0xd8352f, SAND = 0xb9a77c, CONCRETE = 0xb4b2a8, YELLOW = 0xf2b92c, BLUE = 0x3aa0e8;
const orb = (c: number, r: number, p = {}, s: [number, number, number] = [1, 1, 1], n = 20) => tint(new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).scale(...s), c, p), ring = (c: number, r: number, t: number, p = {}, n = 36) => tint(new THREE.TorusGeometry(r, t, 8, n), c, p), cone = (c: number, r: number, h: number, p = {}, n = 16) => tint(new THREE.ConeGeometry(r, h, n), c, p);
const round = <T>(n: number, f: (a: number, i: number) => T | T[], from = 0): T[] => Array.from({ length: n }, (_, i) => f(from + (i / n) * Math.PI * 2, i)).flat() as T[];
const at = (a: number, r: number, y = 0, more = {}) => ({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, ...more }), both = <T>(f: (s: 1 | -1) => T[]) => ([1, -1] as const).flatMap(f);
const wheels = (xs: number[], z: number, r: number, w = 0.5) => both(s => xs.flatMap(x => [rod(0x17191b, r, r, w, { x, y: r, z: s * z, rx: LIE }, 22), rod(STEEL, r * 0.55, r * 0.55, w + 0.06, { x, y: r, z: s * z, rx: LIE }, 16)]));
const tracks = (l: number, z: number, h: number, w: number) => both(s => [box(0x24282b, l, h, w, { y: h / 2, z: s * z }), rod(0x24282b, h / 2, h / 2, w, { x: l / 2, y: h / 2, z: s * z, rx: LIE }, 20), rod(0x24282b, h / 2, h / 2, w, { x: -l / 2, y: h / 2, z: s * z, rx: LIE }, 20), ...Array.from({ length: Math.round(l / 1.1) + 1 }, (_, i) => rod(STEEL, h * 0.34, h * 0.34, w + 0.12, { x: -l / 2 + (i * l) / Math.round(l / 1.1), y: h / 2, z: s * z, rx: LIE }, 14)), ...Array.from({ length: Math.round(l / 0.6) }, (_, i) => box(0x0f1112, 0.2, 0.12, w + 0.06, { x: -l / 2 + 0.3 + i * 0.6, y: h + 0.02, z: s * z }))]);
/** Black and yellow teeth round a pad. */
const pad = (r: number, c = CONCRETE) => [rod(c, r, r + 0.5, 0.4, { y: 0.2 }, 40), ...round(20, (a, i) => box(i % 2 ? YELLOW : DARK, 1.0, 0.08, r * 0.3, { ...at(a, r - 0.6, 0.42), ry: -a }))];
const sandbags = (r: number, n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / (n - 1); return [0, 1].map(k => orb(k ? 0xc7b68c : SAND, 0.62, { ...at(a + k * 0.04, r, 0.55 + k * 0.5), ry: -a }, [0.62, 0.5, 1.05], 10)); }).flat();
const gunPair = (y: number, l: number, r: number, gap: number, c = DARK) => both(s => [rod(c, r, r * 1.2, l, { x: l / 2 + 0.6, y, z: s * gap, rz: LIE }, 14), rod(STEEL, r * 1.4, r * 1.4, l * 0.12, { x: l + 0.5, y, z: s * gap, rz: LIE }, 14)]);
/** The road shooters are drawn this many times bigger in a battle: as big as what your shots hit. */
export const BATTLE_K = 1.9;
const fromSky = (k: EnemyKind, air: number, tall: number, s = 1): MachineShape => { const m = machine(k), body = (m.root.children[0] as THREE.Mesh).geometry.clone().scale(s, s, s), spin = m.spin as THREE.Mesh | undefined; return { body, ...(spin ? { top: spin.geometry.clone().scale(s, s, s), y: spin.position.y * s, spins: 26 } : {}), muzzle: [0, 0], air, heads: true, tall }; };

const KIND: Partial<Record<EnemyKind, () => MachineShape>> = {
  rammer: () => ({ heads: true, muzzle: [3, 1.4], tall: 3.4, body: melt([
    ...wheels([2, -2], 1.75, 0.95, 0.8), box(0x7f1d1a, 5.2, 0.9, 2.5, { x: -0.2, y: 1.45 }), box(RED, 2.4, 1.1, 2.3, { x: -1.2, y: 2.35 }), box(0x16222b, 0.1, 0.5, 1.8, { x: 0.02, y: 2.5 }), box(RED, 2.4, 0.5, 2.1, { x: 1.2, y: 2.05 }), ...both(s => [rod(STEEL, 0.13, 0.13, 1.8, { x: -1.6, y: 3.1, z: s * 1.2, rz: 0.2 }, 10), orb(0xffeb3b, 0.2, { x: 2.5, y: 2.15, z: s * 0.75 }, [0.6, 1, 1.3])]),
    // Its ram: a blade with teeth.
    box(STEEL, 0.4, 1.5, 4.2, { x: 3.2, y: 1.1, rz: 0.22 }), ...[-1.7, -0.85, 0, 0.85, 1.7].map(z => cone(0xe6ebee, 0.34, 1.3, { x: 3.95, y: 1.0, z, rz: -LIE }, 10)), ...both(s => [box(YELLOW, 0.42, 0.3, 0.6, { x: 3.2, y: 1.75, z: s * 1.5, rz: 0.22 })]),
  ], true) }),
  rocketTruck: () => ({ muzzle: [2.6, 3.8], tall: 5, y: 2.5, body: melt([...wheels([2.6, 0.2, -1.4, -2.9], 1.35, 0.75, 0.6), box(0x55602f, 7.6, 0.6, 2.7, { y: 1.35 }), box(0x6d7a3d, 1.9, 1.7, 2.7, { x: 2.75, y: 2.3 }), box(0x16222b, 0.08, 0.75, 2.2, { x: 3.72, y: 2.6 }), ...both(s => [box(0x16222b, 1, 0.65, 0.06, { x: 2.8, y: 2.6, z: s * 1.36 }), orb(0xfff3c4, 0.17, { x: 3.75, y: 1.6, z: s * 1 }, [0.5, 1, 1])]), rod(DARK, 1.15, 1.3, 0.6, { x: -0.4, y: 1.95 }, 22)], true),
    top: melt([box(0x55602f, 1.2, 1, 1.3, { y: 0.3 }), box(0x6d7a3d, 4.2, 1.7, 2.7, { x: 0, y: 1.3, rz: 0.22 }), ...[-0.85, 0, 0.85].flatMap(z => [0.95, 1.75].map(y => [rod(0x15191b, 0.34, 0.34, 0.12, { x: 2.02 + (1.3 - y) * 0.2, y: y + 0.42, z, rz: LIE + 0.22 }, 16), cone(0xff5a3c, 0.27, 0.6, { x: 2.3 + (1.3 - y) * 0.2, y: y + 0.48, z, rz: -LIE + 0.22 }, 14)])).flat()], true) }),
  shieldTower: () => ({ muzzle: [0, 6], tall: 7.5, y: 6.1, spins: 1.6, body: melt([rod(DARK, 2.8, 3.2, 0.5, { y: 0.25 }, 32), rod(STEEL, 1.8, 2.5, 1, { y: 1 }, 32), rod(BLUE, 1.9, 1.9, 0.25, { y: 1.55 }, 32), rod(STEEL, 0.55, 1, 3.6, { y: 3.2 }, 20), ...round(3, a => box(DARK, 2.2, 0.35, 0.35, { ...at(a, 1.3, 2.2), ry: -a, rz: -0.6 })), ...[2.6, 3.5, 4.4].map(y => ring(0xb3e5fc, 0.95 - (y - 2.6) * 0.12, 0.1, { y, rx: LIE }))], true), top: melt([ring(BLUE, 1.7, 0.2, {}), ring(0xe3f2fd, 1.25, 0.13, { ry: LIE }), orb(0xd6f1ff, 0.75)], true) }),
  minelayer: () => ({ heads: true, muzzle: [-3.4, 1.4], tall: 3.6, body: melt([...wheels([2.3, 0, -2.3], 1.55, 0.8, 0.65), box(0x4b5a63, 6.8, 0.8, 2.6, { y: 1.45 }), box(YELLOW, 1.8, 1.4, 2.5, { x: 2.3, y: 2.4 }), box(0x16222b, 0.08, 0.6, 2, { x: 3.22, y: 2.6 }), box(0x5e6f79, 3.4, 1.3, 2.5, { x: -0.8, y: 2.4 }), ...[-1.8, -0.8, 0.2].flatMap(x => both(s => [orb(DARK, 0.42, { x, y: 3.1, z: s * 0.6 }), orb(0xff3b30, 0.12, { x, y: 3.5, z: s * 0.6 })])), box(DARK, 1.6, 0.2, 1.4, { x: -3.6, y: 1.1, rz: 0.45 }), ...[-0.9, 0, 0.9].map(z => box(YELLOW, 0.06, 0.3, 0.3, { x: -3.42, y: 1.6, z }))], true) }),
  helicopter: () => fromSky('helicopter', 11, 4),
  airship: () => fromSky('airship', 14.5, 7, 0.85), mothership: () => fromSky('mothership', 14.5, 6, 0.9),
  walker: () => { const m = fromSky('walker', 0, 17); m.body.scale(0.95, 0.62, 0.95); m.body.computeVertexNormals(); return { ...m, air: undefined, muzzle: [11, 13] }; },
  outpost: () => ({ muzzle: [0, 9], tall: 13.5, y: 10.4, spins: 0.8, body: melt([
    ...pad(7.6), ...sandbags(7, 12, 0.4, 2.7), ...sandbags(7, 12, 3.5, 5.9), rod(0x7a4b3a, 2.6, 3.1, 4.2, { y: 2.5 }, 8), rod(0xff8f00, 2.75, 2.75, 0.4, { y: 4.4 }, 8), rod(DARK, 0.35, 0.55, 5.5, { y: 7.3 }, 12), ...round(3, a => rod(STEEL, 0.09, 0.09, 6.6, { ...at(a, 1.35, 7), rz: Math.cos(a) * 0.36, rx: -Math.sin(a) * 0.36 }, 6)),
    ...round(4, a => [box(0x16222b, 0.1, 0.9, 1.1, { ...at(a, 2.75, 2.8), ry: -a }), box(0x6d7a3d, 2, 1.5, 2, { ...at(a + 0.78, 5.1, 1.1), ry: -a }), rod(0xb84a32, 0.42, 0.42, 1.2, { ...at(a + 0.4, 5.6, 1) }, 14)]), orb(RED, 0.3, { y: 10.2 }),
  ], true), top: melt([rod(DARK, 0.5, 0.6, 0.7, {}, 14), tint(new THREE.SphereGeometry(2.9, 28, 10, 0, Math.PI * 2, 0, 0.95).rotateZ(LIE), 0xdfe6ea, { x: 2.6, y: 1.2, rz: Math.PI + 0.35 }), rod(RED, 0.08, 0.08, 2.4, { x: 1.1, y: 1.6, rz: LIE - 0.35 }, 8), orb(RED, 0.24, { x: 2.2, y: 2.0 })], true) }),
  eggSac: () => ({ muzzle: [0, 3], tall: 5.4, body: melt([rod(0x4b6b22, 4, 5, 0.5, { y: 0.25 }, 26), ...round(7, (a, i) => { const h = 1.5 + (i % 3) * 0.35; return [orb(0xb6d94c, h * 0.75, at(a, 2.4, h * 0.9), [0.85, 1.25, 0.85]), orb(0x6f8f1f, 0.22, at(a, 2.4 + h * 0.52, h * 1.2))]; }), orb(0xd2ee6a, 1.9, { y: 2.5 }, [0.9, 1.3, 0.9]), ...round(6, a => tint(new THREE.TorusGeometry(2.4, 0.22, 8, 16, 1.9), 0x3f5c1c, { ...at(a + 0.4, 2.2, 0.2), ry: -a }))], true) }),
  siloHatch: () => ({ muzzle: [0, 1], tall: 4, body: melt([ring(CONCRETE, 4.2, 0.9, { y: 0.35, rx: LIE }), ...round(16, (a, i) => box(i % 2 ? YELLOW : DARK, 0.9, 0.1, 1, { ...at(a, 4.4, 1.2), ry: -a })), rod(0x0a0d0f, 3.4, 3.4, 0.1, { y: 0.15 }, 30), ...round(4, a => [rod(STEEL, 0.25, 0.35, 1.3, at(a + 0.78, 5, 0.65), 12), orb(RED, 0.26, at(a + 0.78, 5, 1.45))])], true),
    // Two doors, and the missile that waits under them.
    extra: [...([1, -1] as const).map(s => melt([tint(new THREE.CylinderGeometry(3.45, 3.45, 0.4, 24, 1, false, s > 0 ? -LIE : LIE, Math.PI), 0x707a80), ...[-1.6, 0, 1.6].map(x => box(YELLOW, 0.5, 0.06, 1.6, { x, y: 0.23, z: s * 1.4 }))].map(g => g), true)), melt([rod(0xeceff1, 1.15, 1.15, 3.2, { y: 0 }, 24), cone(RED, 1.15, 1.8, { y: 2.5 }, 24), ring(RED, 1.17, 0.1, { y: 1.2, rx: LIE })], true)] }),
  hq: () => ({ muzzle: [0, 13], tall: 19, y: 14.2, spins: 0.5, body: melt([
    ...pad(16.5, 0x8f9499), ...round(28, a => box(0x59636a, 1.2, 3.4, 3.3, { ...at(a, 15.6, 1.9), ry: -a })), ...round(14, a => box(0x39424a, 1.7, 0.7, 2, { ...at(a, 15.6, 3.8), ry: -a })), rod(0x39424a, 7, 8.4, 4.4, { y: 2.4 }, 10), rod(RED, 7.15, 7.15, 0.45, { y: 4.4 }, 10), rod(0x59636a, 5, 6.4, 5, { y: 7 }, 10), rod(0x39424a, 4.4, 4.9, 3.2, { y: 11 }, 10), rod(RED, 5, 5, 0.4, { y: 12.6 }, 10),
    ...round(10, a => [box(0xff6d00, 0.12, 0.8, 1.3, { ...at(a + 0.31, 5.5, 7.4), ry: -a - 0.31 }), box(0xffc107, 0.12, 0.5, 0.9, { ...at(a + 0.31, 4.55, 11), ry: -a - 0.31 })]), ...round(4, a => [box(0x39424a, 3.4, 2.2, 2.4, { ...at(a + 0.78, 9, 1.5), ry: -a - 0.78 }), rod(DARK, 0.3, 0.4, 7, at(a + 0.78, 8, 5), 10), orb(RED, 0.36, at(a + 0.78, 8, 8.7))]),
  ], true), top: melt([rod(DARK, 1.6, 1.9, 1, {}, 18), tint(new THREE.SphereGeometry(3.3, 28, 10, 0, Math.PI * 2, 0, 0.95).rotateZ(LIE), 0xcfd8dc, { x: 3.2, y: 2.2, rz: Math.PI + 0.3 }), rod(DARK, 0.18, 0.25, 4.4, { x: -0.8, y: 2.6 }, 10), orb(RED, 0.35, { x: -0.8, y: 4.9 })], true) }),
  hive: () => ({ muzzle: [0, 12], tall: 17, body: melt([
    rod(0x5b7a2a, 15.5, 17, 0.6, { y: 0.3 }, 36), ...([[8.4, 0], [7.4, 3], [5.9, 6], [4.3, 8.8], [2.7, 11.2]] as const).map(([r, y], i) => orb(i % 2 ? 0x8a6a2c : 0xa27c34, r, { y: y + 1.6 }, [1, 0.5, 1], 26)), orb(0xc6ff3d, 1.5, { y: 14.3 }), ...round(9, (a, i) => { const y = 3 + (i % 3) * 3.4, r = 8.2 - (i % 3) * 1.6; return [ring(0x4e3a14, 1.15, 0.35, { ...at(a, r, y), ry: LIE - a }, 18), orb(0xaeea00, 0.95, at(a, r - 0.1, y), [1, 1, 1], 12)]; }),
    ...round(9, a => tint(new THREE.TorusGeometry(5.5, 0.55, 8, 18, 1.7), 0x47611e, { ...at(a + 0.3, 10.4, -1), ry: -a })), ...round(12, (a, i) => cone(0x6b4a1c, 0.55, 2.6 + (i % 2), { ...at(a, 14.8, 1.4), rz: -Math.cos(a) * 0.35, rx: Math.sin(a) * 0.35 }, 8)),
  ], true) }),
  silo: () => ({ muzzle: [0, 14], tall: 21, body: melt([
    ...pad(16.5, 0x9b9a92), ...round(24, a => box(0x6e6f68, 1.1, 2.8, 3.7, { ...at(a, 15.6, 1.6), ry: -a })), orb(0x8d8e86, 8.6, { y: 0.6 }, [1, 0.62, 1], 30), ring(YELLOW, 6.2, 0.35, { y: 4.4, rx: LIE }), rod(0x5a5c57, 3.4, 4, 2.2, { y: 6 }, 24), rod(0xf1f3f4, 2, 2.1, 10, { y: 11.4 }, 28), cone(RED, 2, 3.6, { y: 18.2 }, 28), ring(RED, 2.08, 0.24, { y: 14.6, rx: LIE }), ring(DARK, 2.1, 0.16, { y: 9.2, rx: LIE }), ...round(4, a => box(RED, 2.4, 2.4, 0.2, { ...at(a, 2.7, 8), ry: -a })),
    ...round(4, a => [rod(0x6e6f68, 1.3, 1.5, 3.4, at(a + 0.78, 10.4, 1.9), 18), orb(RED, 0.4, at(a + 0.78, 10.4, 3.9)), box(0x16222b, 1.4, 1.2, 0.2, { ...at(a, 7.8, 2.6), ry: -a + LIE })]), rod(DARK, 0.25, 0.3, 12, { x: 3.8, y: 11, z: 1.6 }, 8), ...[8, 11, 14].map(y => box(DARK, 2.4, 0.2, 0.3, { x: 2.9, y, z: 1.2 })),
  ], true) }),
  carrier: () => ({ muzzle: [0, 8], tall: 13, heads: true, extra: [melt([...pad(17.5, 0x6f777d), ring(YELLOW, 10, 0.3, { y: 0.45, rx: LIE }, 48), ...round(8, a => [box(0x59636a, 1.4, 1.2, 3, { ...at(a, 16.6, 0.9), ry: -a }), orb(0xff6d00, 0.4, at(a, 16.6, 1.8))])], true)], body: melt([
    loft([{ x: -14, y: 5, w: 3, h: 1.1, flat: 0.6 }, { x: -10, y: 5, w: 6.6, h: 2.3, flat: 0.6 }, { x: 0, y: 5, w: 8, h: 2.7, flat: 0.6 }, { x: 9, y: 5, w: 6, h: 2.2, flat: 0.6 }, { x: 15.5, y: 5, w: 1.6, h: 0.8, flat: 0.7 }], (x, up) => (up > 0.75 ? 0x3c464d : up < -0.4 ? 0x2c3439 : Math.abs(x + 3) < 1 ? RED : 0x5b6870), 28), box(0x4b565d, 24, 0.3, 9.6, { x: -0.5, y: 7.6 }), ...[-9, -4.5, 0, 4.5, 9].map(x => box(0xf4f6f6, 2.4, 0.05, 0.4, { x, y: 7.78 })),
    box(0x59636a, 5, 2.6, 2.4, { x: -4, y: 9, z: 3.2 }), box(0x16222b, 5.05, 0.7, 2.2, { x: -3.9, y: 9.5, z: 3.2 }), rod(DARK, 0.2, 0.25, 3, { x: -5, y: 11.6, z: 3.2 }, 10), orb(RED, 0.3, { x: -5, y: 13.2, z: 3.2 }), ...both(s => [...[-8.5, 7].flatMap(x => [rod(0x39424a, 3, 3, 1.3, { x, y: 4.6, z: s * 9.6 }, 28), rod(0x7df9ff, 2.3, 2.3, 1.4, { x, y: 4.6, z: s * 9.6 }, 24), ring(YELLOW, 3, 0.18, { x, y: 5.3, z: s * 9.6, rx: LIE }), box(0x39424a, 2, 0.8, 3.6, { x, y: 5, z: s * 7.4 })]), wing(RED, { le: -9, te: -14, z: s * 2, y: 7, t: 0.5 }, { le: -13, te: -15.5, z: s * 4.6, y: 10.6, t: 0.2 })]),
  ], true) }),
  fortress: () => ({ muzzle: [0, 8], tall: 14, y: 9.2, body: melt([
    ...tracks(17, 8.4, 3.4, 3.2), box(0x5c6670, 19, 3.2, 13.6, { y: 4 }), box(0x39424a, 19.6, 0.7, 14.2, { y: 5.7 }), box(0x6b7680, 11.5, 3, 9.6, { x: -0.8, y: 7.2 }), ...[-6, -2, 2, 6].flatMap(z => [box(YELLOW, 0.12, 1.3, 1.6, { x: 9.55, y: 4, z }), box(DARK, 0.14, 1.3, 0.8, { x: 9.56, y: 4, z: z + 1.2 })]), ...both(s => [...[-7, 7].flatMap(x => [rod(0x39424a, 1.9, 2.2, 1.6, { x, y: 6.8, z: s * 5.2 }, 20), orb(RED, 1.45, { x, y: 7.8, z: s * 5.2 }, [1, 0.7, 1]), rod(DARK, 0.3, 0.34, 3.6, { x: x + (x > 0 ? 2.2 : -2.2), y: 8, z: s * 5.2, rz: LIE }, 12)]), rod(DARK, 0.6, 0.7, 4, { x: -8, y: 7.6, z: s * 2.4 }, 14), box(0xff6d00, 6, 0.5, 0.12, { x: 0, y: 7.4, z: s * 4.86 })]),
  ], true), top: melt([rod(0x39424a, 3.4, 3.9, 1.3, {}, 26), orb(0x8b1f1b, 2.9, { y: 1 }, [1.1, 0.75, 1]), ...gunPair(1.3, 7, 0.5, 1.15), orb(0xffc107, 0.7, { x: 2.7, y: 1.6 }, [0.6, 1, 1.6]), rod(DARK, 0.1, 0.14, 4, { x: -1.8, y: 3.6 }, 8), orb(RED, 0.28, { x: -1.8, y: 5.7 })], true) }),
  driller: () => ({ heads: true, muzzle: [6, 4], tall: 8.5, extra: [melt([cone(0xcfd8dc, 3.2, 6.4, { x: 3, rz: -LIE }, 24), ...Array.from({ length: 26 }, (_, i) => { const k = i / 26, r = 3.25 * (1 - k); return orb(YELLOW, 0.34, { x: 0.1 + k * 6.1, y: Math.cos(i * 0.95) * r, z: Math.sin(i * 0.95) * r }, [1, 1, 1], 8); })], true)], body: melt([
    ...tracks(9.5, 3.6, 2.2, 1.7), loft([{ x: -7, y: 3.6, w: 1.6, h: 1.4 }, { x: -6, y: 3.7, w: 3, h: 2.8, flat: 0.8 }, { x: 3.6, y: 3.7, w: 3.3, h: 3, flat: 0.8 }, { x: 4.6, y: 3.7, w: 2.8, h: 2.7 }], (x, up) => (up < -0.5 ? DARK : Math.abs(x) < 0.7 || x > 3.4 ? DARK : 0xe08a1e), 22), box(0x16222b, 1.9, 0.9, 2.6, { x: 2.4, y: 6.5 }), box(0xe08a1e, 2.4, 0.35, 3, { x: 2.3, y: 7.1 }), ...both(s => [rod(DARK, 0.4, 0.5, 2.6, { x: -4.6, y: 7, z: s * 1.4 }, 12), orb(0xffeb3b, 0.34, { x: 3.9, y: 6.4, z: s * 1.6 })]),
  ], true) }),
};
const scaled = (g: THREE.BufferGeometry, k: number) => g.clone().scale(k, k, k);
const made = new Map<EnemyKind, MachineShape>();
/** Every kind has one; made when it is first met. */
export function machineShape(k: EnemyKind): MachineShape {
  let m = made.get(k); if (m) return m;
  if (isStreetShooter(k)) { const s = SHOOTERS[k](), K = BATTLE_K; m = { body: scaled(s.body, K), top: scaled(s.top, K), y: s.y * K, muzzle: [s.muzzle[0] * K, s.muzzle[1] * K], tall: 4.2 * K, ...(s.spins ? { spins: 1.1 } : {}) }; s.body.dispose(); s.top.dispose(); }
  else m = KIND[k]!();
  made.set(k, m); return m;
}
/** What stands where houses would be: they make way this far round it (m). */
export const ROOM_M: Partial<Record<EnemyKind, number>> = { outpost: 9, hq: 18, hive: 18, silo: 18, carrier: 19, eggSac: 5, siloHatch: 5.5 };
