import * as THREE from 'three';
import { SHOTS_AT } from '../../../game/battle/battle';
import { SCIFI_TIERS, TIERS, type Arsenal } from '../../../game/arsenal';
import type { VehicleId } from '../../../game/vehicles';
import { LIE, box, loft, melt, rod, tint } from '../shapes';
import { CARS, GLOSS, carOf, hull } from './folk';

/** What you fight in, at street level. Everything faces +x and stands on the ground. Metres, about as long as what can be hit. */
export type Ride = VehicleId | 'ifv' | 'mbt' | 'hoverbike' | 'mech' | 'hovertank';
export const RIDES: Ride[] = ['scooter', 'sports', 'taxi', 'ambulance', 'icecream', 'truck', 'tank', 'ifv', 'mbt', 'hoverbike', 'mech', 'hovertank'];
/** Your scooter in a battle, times life size. */
export const BATTLE_SCOOTER_K = 1.75;
const SCIFI: Partial<Record<string, Ride>> = { car: 'hoverbike', ifv: 'mech', mbt: 'hovertank' };
/** The ride on Survival's ladder (under a Gunship: what it would come down as). */
export function rideOf(a: Pick<Arsenal, 'tier' | 'scifi'>): Ride { const id = TIERS[a.tier]; if (id === 'gunship') return 'mbt'; if (a.scifi[a.tier] && SCIFI_TIERS[id]) return SCIFI[id]!; return id === 'car' ? 'sports' : id; }

type G = THREE.BufferGeometry;
type Def = {
  body: () => G; wheels?: { r: number; w: number; at: [number, number][] };
  /** Turns by itself: a turret, with its middle at [ahead, up]. */ top?: { g: () => G; at: [number, number] };
  /** One gun: how long and thick, where its foot is (ahead, up), and how far apart several stand. */ gun: { len: number; r: number; at: [number, number]; gap: number };
  /** Lights that glow: [ahead, up, side, size, colour]; blinking ones by turns. */ lamps?: [number, number, number, number, number][]; blink?: true;
  /** The mech's legs: hip [up, side], thigh and shin. */ legs?: { hip: [number, number]; thigh: number; shin: number };
  floats?: number;
};
const DARK = 0x23282c, STEEL = 0x8b959b, GLASS = 0x16222b, WHITE = 0xf4f6f6, RED = 0xd32f2f;
const orb = (c: number, r: number, p = {}, s: [number, number, number] = [1, 1, 1]) => tint(new THREE.SphereGeometry(r, 20, 14).scale(...s), c, p), ring = (c: number, r: number, t: number, p = {}) => tint(new THREE.TorusGeometry(r, t, 10, 28), c, p);
const both = (f: (s: 1 | -1) => G[]) => ([1, -1] as const).flatMap(f);
type P = [number, number];
/** A box on wheels with rounded edges: a side view `pts`, `w` wide. */
const shell = (pts: P[], w: number, c: number, bevel = 0.12, z = 0) => hull(pts, w, c, { bevel, z });
const lights = (x: number, y: number, z: number, back: number, r = 0.16) => both(s => [orb(0xfff3c4, r, { x, y, z: s * z }, [0.5, 1, 1.2]), orb(RED, r * 0.9, { x: back, y, z: s * z }, [0.5, 1, 1.2])]);
/** A foot for the gun on an everyday vehicle's roof. */
const mount = (x: number, y: number) => [rod(DARK, 0.5, 0.62, 0.22, { x, y: y + 0.05 }, 20), rod(0xff7a1a, 0.47, 0.47, 0.1, { x, y: y + 0.18 }, 20)], turretOf = (c: number, k = 1) => melt([orb(c, 0.46 * k, {}, [1.15, 0.75, 1]), box(DARK, 0.5 * k, 0.3 * k, 0.75 * k, { x: -0.34 * k, y: 0.02 }), orb(0x9fe8ff, 0.09 * k, { x: 0.28 * k, y: 0.27 * k, z: 0.16 * k })], true);
/** Caterpillar tracks: `l` long, their middles `z` out, `h` high. */
const tracks = (l: number, z: number, h: number, w: number, c = 0x2b2e30) => both(s => [shell([[-l / 2 + h * 0.4, 0], [l / 2 - h * 0.5, 0], [l / 2, h * 0.55], [l / 2 - h * 0.25, h], [-l / 2 + h * 0.2, h], [-l / 2, h * 0.5]], w, c, 0.08, s * z), ...Array.from({ length: Math.round(l / 0.42) }, (_, i) => box(0x101213, 0.13, 0.08, w + 0.05, { x: -l / 2 + 0.35 + i * 0.42 * ((l - 0.7) / l), y: h, z: s * z })), ...Array.from({ length: Math.round(l / 0.95) }, (_, i) => rod(i % 2 ? 0x596268 : 0x6d777d, h * 0.33, h * 0.33, w + 0.1, { x: -l / 2 + h * 0.6 + i * ((l - h * 1.2) / (Math.round(l / 0.95) - 1)), y: h * 0.42, z: s * z, rx: LIE }, 16))]);
/** The same car as in the traffic, painted. */
const painted = (g: G, c: number) => { const out = g.clone(), a = out.attributes.color, k = new THREE.Color(c); for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * k.r, a.getY(i) * k.g, a.getZ(i) * k.b); return out; };
const plain = (g: G) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
/** A van with a box behind its cab. */
const van = (c: number, stripe: number) => [
  shell([[-2.95, 0.55], [2.75, 0.55], [2.95, 0.95], [2.8, 1.45], [2.25, 1.6], [1.55, 2.6], [-2.95, 2.6]], 2.5, c, 0.14), box(stripe, 5.4, 0.28, 2.54, { x: -0.25, y: 1.2 }), box(DARK, 5.9, 0.22, 2.4, { x: 0, y: 0.52 }),
  tint(new THREE.BoxGeometry(1.15, 0.06, 2.1), GLASS, { x: 1.94, y: 2.1, rz: -0.96 }), ...both(s => [box(GLASS, 0.75, 0.62, 0.04, { x: 1.2, y: 2.05, z: s * 1.26 }), box(DARK, 0.18, 0.26, 0.2, { x: 1.95, y: 1.75, z: s * 1.42 })]), ...lights(2.88, 1.12, 0.92, -2.97),
];
const OLIVE = 0x6f7f45, SAND = 0xc2a568, TEAL = 0x18b5c9;
const tankHull = (c: number, dark: number, l = 6.4) => [
  ...tracks(l, 1.32, 1.05, 0.72), shell([[-l / 2 + 0.35, 0.55], [l / 2 - 0.7, 0.55], [l / 2 - 0.1, 1.0], [l / 2 - 1.2, 1.42], [-l / 2 + 0.3, 1.42], [-l / 2 + 0.15, 1.0]], 2.05, c, 0.1), ...both(s => [box(dark, l - 0.9, 0.1, 0.86, { x: -0.05, y: 1.14, z: s * 1.34 }), box(c, l * 0.6, 0.42, 0.08, { x: -0.1, y: 0.95, z: s * 1.72 })]),
  ...[-0.35, 0, 0.35].map(z => box(DARK, 0.9, 0.06, 0.2, { x: -l / 2 + 0.95, y: 1.45, z })), box(0x8d6e63, 0.9, 0.28, 0.4, { x: -0.7, y: 1.36, z: 1.3 }), ...lights(l / 2 - 0.35, 1.12, 0.85, -l / 2 + 0.1, 0.13),
];
const tankTop = (c: number, dark: number) => melt([shell([[-1.35, -0.32], [1.05, -0.32], [1.25, 0], [0.7, 0.42], [-1.1, 0.42], [-1.45, 0.05]], 1.9, c, 0.16), rod(dark, 0.4, 0.44, 0.18, { x: -0.35, y: 0.5, z: 0.35 }, 18), rod(DARK, 0.03, 0.03, 1.7, { x: -1.05, y: 1.2, z: -0.6 }, 6), orb(0xff7a1a, 0.1, { x: -1.05, y: 2.05, z: -0.6 }), box(dark, 0.75, 0.5, 1.7, { x: -1.6, y: 0.02 }), box(DARK, 0.45, 0.42, 0.8, { x: 1.15, y: 0.02 }), orb(0xffd600, 0.17, { x: 0.35, y: 0.42, z: -0.45 }, [1, 0.3, 1])], true);
const cars = (i: number, c: number, k: number, extra: G[]): Def['body'] => () => { const d = carOf(CARS[i]); return melt([plain(painted(d.paint, c)).scale(k, k, k), plain(d.trim.clone()).scale(k, k, k), ...extra.map(plain)], true); };

export const DEF: Record<Ride, Def> = {
  // (The scooter and who rides it are drawn with everybody else's; these are its guns.)
  scooter: { body: () => melt([box(DARK, 0.7, 0.12, 0.7, { x: 0.75, y: 1.25 }), ...both(s => [rod(0xff7a1a, 0.13, 0.13, 0.5, { x: 0.8, y: 1.25, z: s * 0.42, rz: LIE }, 14)])], true), gun: { len: 0.95, r: 0.075, at: [0.95, 1.25], gap: 0.3 } },
  sports: { body: () => melt([
    shell([[-2.95, 0.42], [2.9, 0.36], [3.05, 0.6], [2.5, 0.86], [0.95, 1.05], [-2.2, 1.12], [-3.02, 0.95]], 2.45, RED, 0.16), shell([[-1.9, 1.05], [-1.25, 1.5], [-0.2, 1.56], [1.05, 1.02]], 1.8, GLASS, 0.14), box(RED, 0.95, 0.07, 1.5, { x: -0.72, y: 1.62 }),
    ...both(s => [box(DARK, 0.1, 0.42, 0.12, { x: -2.65, y: 1.3, z: s * 0.85 }), orb(0xfff3c4, 0.16, { x: 2.72, y: 0.75, z: s * 0.88 }, [1.2, 0.6, 1.3]), box(0xff5252, 0.06, 0.13, 0.6, { x: -3.02, y: 0.88, z: s * 0.75 }), rod(STEEL, 0.11, 0.11, 0.3, { x: -3.0, y: 0.48, z: s * 0.4, rz: LIE }, 12), box(0x14181b, 0.8, 0.22, 0.05, { x: -1.2, y: 0.82, z: s * 1.24 })]),
    box(DARK, 0.6, 0.08, 2.3, { x: -2.75, y: 1.52 }), box(WHITE, 5.2, 0.025, 0.34, { x: -0.1, y: 1.11, rz: -0.03 }), ...mount(-0.72, 1.62)], true), wheels: { r: 0.46, w: 0.36, at: [[1.85, 1.08], [1.85, -1.08], [-1.85, 1.08], [-1.85, -1.08]] }, top: { g: () => turretOf(0xa31f1f), at: [-0.72, 1.98] }, gun: { len: 1.5, r: 0.1, at: [0.3, 2.0], gap: 0.34 } },
  taxi: { body: cars(1, 0xf2b82e, 1.32, mount(0.35, 1.95)), wheels: { r: 0.42, w: 0.28, at: [[1.8, 1.04], [1.8, -1.04], [-1.8, 1.04], [-1.8, -1.04]] }, top: { g: () => turretOf(0x3a3f43), at: [0.35, 2.32] }, gun: { len: 1.45, r: 0.1, at: [0.5, 2.34], gap: 0.34 } },
  ambulance: { body: () => melt([...van(WHITE, RED), ...both(s => [box(RED, 1.1, 0.34, 0.03, { x: -1.1, y: 1.95, z: s * 1.27 }), box(RED, 0.34, 1.1, 0.03, { x: -1.1, y: 1.95, z: s * 1.27 })]), box(0x263238, 0.5, 0.14, 1.9, { x: 0.95, y: 2.7 }), ...mount(-0.6, 2.65)], true), wheels: { r: 0.5, w: 0.36, at: [[1.85, 1.08], [1.85, -1.08], [-1.8, 1.08], [-1.8, -1.08]] }, top: { g: () => turretOf(0xb71c1c), at: [-0.6, 3.0] }, gun: { len: 1.45, r: 0.1, at: [-0.4, 3.02], gap: 0.34 }, lamps: [[0.95, 2.88, 0.6, 0.26, 0x2979ff], [0.95, 2.88, -0.6, 0.26, 0xff1744]], blink: true },
  icecream: { body: () => melt([...van(0xfff3e0, 0xff80ab), ...both(s => [box(GLASS, 1.7, 0.75, 0.04, { x: -0.9, y: 1.95, z: s * 1.26 }), ...Array.from({ length: 6 }, (_, i) => box(i % 2 ? WHITE : 0xff80ab, 0.31, 0.06, 0.55, { x: -1.7 + i * 0.32, y: 2.42, z: s * 1.5, rx: s * 0.35 }))]),
    tint(new THREE.ConeGeometry(0.42, 1.0, 16), 0xd99a4e, { x: -2.1, y: 3.05, rz: Math.PI }), orb(0xff9ec4, 0.46, { x: -2.1, y: 3.65 }), orb(0xfff8e1, 0.36, { x: -2.1, y: 4.05 }), orb(RED, 0.11, { x: -2.1, y: 4.44 }), ...mount(-0.2, 2.65)], true), wheels: { r: 0.5, w: 0.36, at: [[1.85, 1.08], [1.85, -1.08], [-1.8, 1.08], [-1.8, -1.08]] }, top: { g: () => turretOf(0x4fc3f7), at: [-0.2, 3.0] }, gun: { len: 1.45, r: 0.11, at: [0, 3.02], gap: 0.34 } },
  truck: { body: () => melt([
    shell([[-2.8, 1.75], [2.85, 1.75], [2.95, 2.25], [2.75, 2.55], [1.1, 2.7], [0.55, 3.35], [-1.05, 3.4], [-1.25, 2.6], [-2.85, 2.6]], 2.2, 0x2962ff, 0.14), box(GLASS, 1.05, 0.5, 2.26, { x: -0.3, y: 2.98 }), tint(new THREE.BoxGeometry(0.8, 0.05, 1.8), GLASS, { x: 0.86, y: 3.02, rz: -0.87 }), box(DARK, 1.3, 0.5, 1.85, { x: -2.05, y: 2.5 }), box(STEEL, 4.6, 0.24, 1.2, { x: 0, y: 1.5 }), ...both(s => [...[-1.95, 1.95].map(x => rod(STEEL, 0.13, 0.13, 1.1, { x, y: 1.35, z: s * 0.75, rx: s * 0.5 }, 10)), rod(STEEL, 0.1, 0.1, 1.7, { x: -1.35, y: 3.3, z: s * 0.8 }, 12), orb(0xffc400, 0.5, { x: 0.8, y: 2.2, z: s * 1.13 }, [2.2, 0.5, 0.08]), orb(0xff6d00, 0.3, { x: 1.4, y: 2.2, z: s * 1.16 }, [2, 0.45, 0.08])]), ...lights(2.95, 2.2, 0.8, -2.85, 0.18), ...mount(-0.4, 3.42)], true),
    wheels: { r: 1.08, w: 0.9, at: [[1.95, 1.4], [1.95, -1.4], [-1.95, 1.4], [-1.95, -1.4]] }, top: { g: () => turretOf(0x1a3fae), at: [-0.4, 3.78] }, gun: { len: 1.5, r: 0.11, at: [-0.2, 3.8], gap: 0.36 } },
  tank: { body: () => melt(tankHull(0x62a64f, 0x3d7631), true), top: { g: () => tankTop(0x72b85d, 0x3d7631), at: [-0.25, 1.78] }, gun: { len: 3.1, r: 0.16, at: [0.95, 1.82], gap: 0.5 } },
  mbt: { body: () => melt([...tankHull(SAND, 0x8a7241, 6.8), ...[-0.7, 0, 0.7].map(z => box(0x8a7241, 0.55, 0.3, 0.6, { x: 2.35, y: 1.28, z, rz: -0.45 }))], true), top: { g: () => melt([plain(tankTop(SAND, 0x8a7241)), ...both(s => [box(0x8a7241, 1.4, 0.36, 0.22, { x: 0, y: 0, z: s * 1.08 })])], true), at: [-0.25, 1.8] }, gun: { len: 3.6, r: 0.18, at: [0.95, 1.84], gap: 0.52 } },
  ifv: { body: () => melt([
    shell([[-3.05, 0.85], [2.3, 0.75], [3.15, 1.4], [1.75, 2.0], [-3.05, 2.05]], 2.5, OLIVE, 0.12), box(0x4d5930, 5.3, 0.14, 2.62, { x: -0.3, y: 1.3 }), ...both(s => [...[-2.0, -1.0, 0].map(x => rod(DARK, 0.13, 0.13, 0.03, { x, y: 1.7, z: s * 1.27, rx: LIE }, 12)), box(DARK, 1.1, 0.26, 0.28, { x: -2.35, y: 2.2, z: s * 0.85 }), box(GLASS, 0.34, 0.2, 0.42, { x: 1.55, y: 2.04, z: s * 0.6, rz: -0.35 })]), ...lights(2.72, 1.5, 0.95, -3.08, 0.14), box(0x39431f, 0.08, 0.9, 1.3, { x: -3.12, y: 1.4 })], true),
    wheels: { r: 0.58, w: 0.42, at: [2.2, 0.8, -0.75, -2.2].flatMap(x => [[x, 1.16], [x, -1.16]] as [number, number][]) }, top: { g: () => melt([shell([[-0.95, -0.3], [0.8, -0.3], [0.95, 0], [0.5, 0.36], [-0.8, 0.36]], 1.35, 0x5d6b39, 0.1), ...both(s => [box(DARK, 0.9, 0.34, 0.3, { x: -0.1, y: 0.2, z: s * 0.88 }), rod(RED, 0.1, 0.1, 0.06, { x: 0.37, y: 0.2, z: s * 0.88, rz: LIE }, 10)]), rod(DARK, 0.03, 0.03, 1.3, { x: -0.7, y: 0.9 }, 6)], true), at: [-0.1, 2.38] }, gun: { len: 2.3, r: 0.12, at: [0.7, 2.42], gap: 0.4 } },
  hoverbike: { floats: 0.75, body: () => melt([
    loft([{ x: -2.6, y: 0.7, w: 0.16, h: 0.14 }, { x: -1.8, y: 0.75, w: 0.45, h: 0.4 }, { x: -0.4, y: 0.7, w: 0.42, h: 0.38 }, { x: 0.8, y: 0.8, w: 0.5, h: 0.5 }, { x: 2.0, y: 0.72, w: 0.3, h: 0.28 }, { x: 2.9, y: 0.6, w: 0.05, h: 0.05 }], (x, up) => (up < -0.4 ? DARK : x > -0.9 && x < 0.3 && up > 0.4 ? 0x1b1f22 : Math.abs(x - 1.4) < 0.2 ? 0xffffff : TEAL), 20),
    ...both(s => [rod(DARK, 0.3, 0.3, 1.5, { x: -1.7, y: 0.6, z: s * 0.72, rz: LIE }, 18), ring(0x7df9ff, 0.26, 0.05, { x: -2.46, y: 0.6, z: s * 0.72, ry: LIE }), rod(DARK, 0.24, 0.24, 1.1, { x: 1.6, y: 0.45, z: s * 0.6, rz: LIE }, 18), box(TEAL, 1.1, 0.08, 0.5, { x: -1.6, y: 0.95, z: s * 0.5, rx: s * 0.35 }), rod(STEEL, 0.05, 0.05, 0.5, { x: 0.78, y: 1.42, z: s * 0.3, rx: LIE }, 8)]),
    tint(new THREE.BoxGeometry(0.5, 0.04, 0.6), 0x8fe9ff, { x: 1.18, y: 1.42, rz: -0.8 }),
    // Who rides it, leaning forward.
    orb(0x9ccc2e, 0.36, { x: -0.1, y: 1.62, rz: -0.55 }, [0.8, 1.45, 1]), orb(0xf2b92c, 0.29, { x: 0.36, y: 2.3 }), orb(0x10171c, 0.2, { x: 0.5, y: 2.28 }, [1, 0.6, 1.1]), ...both(s => [rod(0x9ccc2e, 0.1, 0.12, 0.85, { x: 0.4, y: 1.62, z: s * 0.34, rz: LIE + 0.5 }, 10), rod(0x263238, 0.15, 0.18, 0.95, { x: 0.05, y: 1.08, z: s * 0.36, rz: LIE - 0.35 }, 10)])], true), gun: { len: 1.2, r: 0.08, at: [1.7, 0.95], gap: 0.36 }, lamps: [[-2.55, 0.6, 0.72, 0.3, 0x18ffff], [-2.55, 0.6, -0.72, 0.3, 0x18ffff]] },
  mech: { body: () => melt([
    shell([[-1.2, 3.2], [0.9, 3.0], [1.55, 3.6], [1.2, 4.5], [0.2, 4.95], [-1.15, 4.75]], 2.2, 0x607d8b, 0.2), orb(0xff8f00, 0.62, { x: 1.05, y: 4.05 }, [0.75, 0.62, 1.15]), box(0x37474f, 1.2, 0.5, 1.4, { x: 0, y: 2.9 }), rod(DARK, 0.4, 0.5, 0.5, { y: 2.65 }, 16), ...both(s => [orb(0x455a64, 0.55, { x: 0.05, y: 4.1, z: s * 1.4 }), shell([[-0.9, 4.35], [0.55, 4.35], [0.7, 4.7], [0.4, 5.0], [-0.9, 5.0]], 0.62, 0xff8f00, 0.08, s * 1.45), box(0x37474f, 1.7, 0.6, 0.6, { x: 0.75, y: 3.45, z: s * 1.55 }), rod(DARK, 0.24, 0.24, 0.9, { x: 1.8, y: 3.45, z: s * 1.55, rz: LIE }, 16), rod(STEEL, 0.16, 0.16, 0.9, { x: -1.3, y: 4.9, z: s * 0.5, rz: 0.35 }, 12)]), box(0xffc107, 0.05, 0.16, 1.8, { x: 1.62, y: 3.35 })], true),
    legs: { hip: [2.55, 0.72], thigh: 1.25, shin: 1.35 }, gun: { len: 1.6, r: 0.12, at: [1.9, 3.45], gap: 3.1 } },
  hovertank: { floats: 0.85, body: () => melt([
    shell([[-3.1, 0.35], [2.6, 0.35], [3.3, 0.75], [2.2, 1.15], [-2.7, 1.25], [-3.25, 0.85]], 3.1, 0x5e35b1, 0.2), box(0x311b92, 4.8, 0.3, 3.34, { x: -0.2, y: 0.62 }), ...both(s => [...[-1.7, 1.5].map(x => rod(DARK, 0.62, 0.75, 0.42, { x, y: 0.2, z: s * 1.25 }, 22)), box(0xb388ff, 3.6, 0.08, 0.1, { x: -0.2, y: 0.86, z: s * 1.67 })]), ...lights(3.0, 0.82, 1.1, -3.2, 0.13)], true),
    top: { g: () => melt([orb(0x7e57c2, 1.05, {}, [1.2, 0.55, 1]), ring(0xd500f9, 0.72, 0.09, { x: 0.85, y: 0.12, ry: LIE }), box(0x311b92, 0.8, 0.4, 1.2, { x: -1.05, y: 0 })], true), at: [-0.2, 1.5] }, gun: { len: 1.9, r: 0.26, at: [0.6, 1.62], gap: 0.62 }, lamps: [[1.5, 0, 1.25, 0.9, 0x18ffff], [1.5, 0, -1.25, 0.9, 0x18ffff], [-1.7, 0, 1.25, 0.9, 0x18ffff], [-1.7, 0, -1.25, 0.9, 0x18ffff]] },
};
/** Several barrels side by side for a gun that fires several at once. */
export const barrels = (level: number, gap: number): number[] => { const n = SHOTS_AT[Math.max(1, Math.min(4, Math.round(level)))] ?? 1; return n === 1 ? [gap > 2 ? gap / 2 : 0] : n === 2 ? [-gap / 2, gap / 2] : [-gap / (gap > 2 ? 2 : 1), 0, gap / (gap > 2 ? 2 : 1)]; };
/** Where shots leave a ride: ahead and up (m). */
export const muzzleOf = (r: Ride): [number, number] => { const d = DEF[r], k = r === 'scooter' ? BATTLE_SCOOTER_K : 1; return [(d.gun.at[0] + d.gun.len) * k, (d.gun.at[1] + (d.floats ?? 0)) * k]; };

type Made = { body: G; top?: G; wheel?: G; barrel: G };
const made = new Map<Ride, Made>();
const wheelOf = (r: number, w: number): G => melt([rod(0x17191b, r, r, w, { rx: LIE }, 26), rod(0x9aa4aa, r * 0.58, r * 0.58, w + 0.04, { rx: LIE }, 20), rod(0x4b545a, r * 0.2, r * 0.2, w + 0.09, { rx: LIE }, 12), ...[0, 1, 2, 3, 4].map(i => box(0x2b3034, r * 0.42, r * 0.12, w + 0.06, { x: Math.cos(i * 1.257) * r * 0.36, y: Math.sin(i * 1.257) * r * 0.36, rz: i * 1.257 })), ...Array.from({ length: 14 }, (_, i) => box(0x0d0e0f, r * 0.1, r * 0.2, w + 0.01, { x: Math.cos(i * 0.4488) * r * 0.97, y: Math.sin(i * 0.4488) * r * 0.97, rz: i * 0.4488 }))], true);
const shapeOf = (k: Ride): Made => { let m = made.get(k); if (!m) { const d = DEF[k], { len, r } = d.gun; made.set(k, (m = { body: d.body(), top: d.top?.g(), wheel: d.wheels && wheelOf(d.wheels.r, d.wheels.w), barrel: melt([rod(0x3a4247, r, r * 1.15, len, { x: len / 2, rz: LIE }, 16), rod(STEEL, r * 1.45, r * 1.45, len * 0.14, { x: len * 0.93, rz: LIE }, 16), rod(DARK, r * 0.8, r * 0.8, 0.02, { x: len + 0.01, rz: LIE }, 14)], true) })); } return m; };
const THIGH = () => melt([rod(0x455a64, 0.3, 0.24, 1.25, { y: -0.62 }, 14), orb(0x37474f, 0.36), box(0xff8f00, 0.3, 0.7, 0.5, { x: 0.18, y: -0.55 })], true), SHIN = () => melt([orb(0x37474f, 0.3), rod(0x607d8b, 0.22, 0.32, 1.15, { y: -0.6 }, 14), box(0x37474f, 1.35, 0.26, 0.85, { x: 0.18, y: -1.22 }), box(0xff8f00, 0.4, 0.18, 0.87, { x: 0.65, y: -1.18 })], true);

export type RidePose = { t: number; /** Metres driven. */ rolled: number; gun: number; /** 1 just after a shot, going to 0. */ kick: number; roll?: number; /** Seen through (hit just now, or a decoy). */ faint?: number };
/** One of them on screen; `show` changes which. */
export class Ride3D {
  readonly root = new THREE.Group();
  kind: Ride | null = null;
  private inner = new THREE.Group(); private wheels: THREE.Mesh[] = []; private guns: THREE.Mesh[] = []; private top: THREE.Mesh | null = null; private lamps: { o: THREE.Mesh; m: THREE.MeshBasicMaterial }[] = []; private legs: { thigh: THREE.Mesh; shin: THREE.Mesh }[] = [];
  private paint = GLOSS.clone(); private own: G[] = [];
  constructor() { this.paint.vertexColors = true; this.root.rotation.order = 'YZX'; this.root.add(this.inner); }
  show(k: Ride): void {
    if (k === this.kind) return; this.kind = k; this.inner.clear(); this.wheels = []; this.guns = []; this.legs = []; this.top = null; for (const l of this.lamps) l.m.dispose(); this.lamps = []; for (const g of this.own) g.dispose(); this.own = [];
    const d = DEF[k], m = shapeOf(k), add = (g: G, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, this.paint); o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); this.inner.add(o); return o; };
    add(m.body); if (d.wheels) for (const [x, z] of d.wheels.at) this.wheels.push(add(m.wheel!, x, d.wheels.r, z)); if (d.top) this.top = add(m.top!, d.top.at[0], d.top.at[1]); for (let i = 0; i < 3; i++) this.guns.push(add(m.barrel, d.gun.at[0], d.gun.at[1]));
    if (d.legs) for (const s of [1, -1]) { const a = THIGH(), b = SHIN(); this.own.push(a, b); this.legs.push({ thigh: add(a, 0, d.legs.hip[0], s * d.legs.hip[1]), shin: add(b, 0, 0, s * d.legs.hip[1]) }); }
    for (const [x, y, z, r, c] of d.lamps ?? []) { const flat = y === 0, g = flat ? new THREE.CircleGeometry(r, 24).rotateX(LIE) : new THREE.SphereGeometry(r, 12, 8), mat = new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true }), o = new THREE.Mesh(g, mat); this.own.push(g); o.position.set(x, flat ? -0.05 : y, z); this.inner.add(o); this.lamps.push({ o, m: mat }); }
    this.inner.scale.setScalar(k === 'scooter' ? BATTLE_SCOOTER_K : 1);
  }
  mirror(sky: THREE.Texture | null, k = 0.8): this { this.paint.envMap = sky; this.paint.envMapIntensity = k; return this; }
  pose(p: RidePose): void {
    const k = this.kind; if (!k) return; const d = DEF[k]; this.inner.position.y = d.floats ? d.floats + Math.sin(p.t * 3.1) * 0.08 : 0; this.inner.rotation.x = p.roll ?? 0;
    if (d.wheels) for (const w of this.wheels) w.rotation.z = -p.rolled / d.wheels.r;
    const at = barrels(p.gun, d.gun.gap); this.guns.forEach((g, i) => { g.visible = i < at.length; g.position.set(d.gun.at[0] - p.kick * 0.4, d.gun.at[1], at[i] ?? 0); }); if (this.top) this.top.position.x = d.top!.at[0] - p.kick * 0.08;
    this.lamps.forEach((l, i) => { l.m.opacity = d.blink ? (Math.floor(p.t * 5) % 2 === i % 2 ? 1 : 0.2) : 0.75 + 0.25 * Math.sin(p.t * 14 + i); });
    if (d.legs) {
      // Its feet stay in step with the way it has come.
      let low = 0; this.legs.forEach((l, i) => { const w = p.rolled * 0.9 + i * Math.PI, a = Math.sin(w) * 0.55, b = -Math.max(0, Math.cos(w)) * 0.75; l.thigh.rotation.z = a; l.shin.position.set(Math.sin(a) * d.legs!.thigh, d.legs!.hip[0] - Math.cos(a) * d.legs!.thigh, l.shin.position.z); l.shin.rotation.z = a * 0.25 + b * 0.6; low = Math.min(low, l.shin.position.y - Math.cos(l.shin.rotation.z) * d.legs!.shin); });
      this.inner.position.y -= low;
    }
    const f = p.faint ?? 1; this.paint.transparent = f < 1; this.paint.opacity = f; this.paint.depthWrite = f > 0.5;
  }
  dispose(): void { this.paint.dispose(); for (const l of this.lamps) l.m.dispose(); for (const g of this.own) g.dispose(); }
}
