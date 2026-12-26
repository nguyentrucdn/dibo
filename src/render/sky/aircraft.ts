import * as THREE from 'three';
import type { SkyLook } from '../../game/arsenal';
import { picture } from './bits';
import { LIE, ball, box, loft, melt, rod, tint, turned, wing, type Chord } from './shapes';

/**
 * The aircraft you fly in Flight Survival, from the helicopter to the two spaceships. Each is a few parts, some of which
 * move with how you fly. They face +x and are drawn at SIZE of the measures here (metres).
 */
export const SIZE = 0.66;
const WHITE = 0xd3dbe3, BELLY = 0x9fabb7, BLUE = 0x1668d8, NAVY = 0x0d3b8c, METAL = 0x59636d, DARK = 0x20262c, ORANGE = 0xff7a1a, CYAN = 0x35e0ff, VIOLET = 0x7a4dff, LIME = 0x9cff57;

export type Pose = { /** How far it leans (rad), and is turning. */ bank: number; /** 0.7 idling to about 3 in a dash. */ push: number; missiles: number; t: number; /** The Saucer's beam has hold of something. */ grab?: boolean };
type Mat = 'paint' | 'glass' | 'flame' | 'mark' | 'blur' | { glow: number };
type Part = { g: THREE.BufferGeometry; m?: Mat; at?: [number, number, number]; turn?: [number, number, number]; move?: (o: THREE.Mesh, p: Pose) => void };
type Art = { parts: Part[]; /** Where its flames come out, for the light round them. */ engines: [number, number, number][]; /** The ends of its wings, for the streaks off them. */ tip: [number, number]; light?: number };
const SIDES = [-1, 1];
const lean = (p: Pose) => Math.max(-1, Math.min(1, p.bank));

/** One flame, 1 m long: narrow at the nozzle, a little fuller, then a point. */
const FLAME = () => new THREE.LatheGeometry([[0.38, 0], [0.5, 0.12], [0.46, 0.35], [0.3, 0.68], [0.02, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 16).rotateZ(LIE);
const flame = (at: [number, number, number], wide = 1, long = 1): Part => ({ g: FLAME(), m: 'flame', at, move: (o, p) => { const w = (0.9 + p.push * 0.12) * wide; o.scale.set((1.5 + p.push * 1.5) * long * (0.9 + Math.sin(p.t * 47 + at[2] * 2) * 0.1), w, w); } });
/** Missiles hang under the wings while you have any. */
const missiles = (x: number, y: number, z: number): Part[] => SIDES.map((s, i) => ({ at: [x, y, z * s], move: (o, p) => { o.visible = p.missiles > i; }, g: melt([rod(WHITE, 0.15, 0.15, 2.2, { rz: LIE }, 10), tint(new THREE.ConeGeometry(0.15, 0.5, 10), 0xe53935, { x: 1.35, rz: -LIE }), ...[0, 1].map(k => tint(new THREE.BoxGeometry(0.4, 0.62, 0.04), METAL, { x: -0.9, rx: k * LIE + 0.785 }))], true) }));
/** Red on the left, green on the right, blinking. */
const lamps = (x: number, y: number, z: number): Part[] => SIDES.map(s => ({ g: new THREE.SphereGeometry(0.13, 8, 6), m: { glow: s < 0 ? 0xff1744 : 0x00e676 }, at: [x, y, z * s], move: (o, p) => { o.scale.setScalar(Math.sin(p.t * 5) > 0.2 ? 1.5 : 0.7); } }));
const marks = (x: number, y: number, z: number, w = 1.5, tilt = 0.03): Part[] => SIDES.map(s => ({ g: new THREE.PlaneGeometry(w, w).rotateX(-LIE).rotateY(-LIE), m: 'mark', at: [x, y, z * s], turn: [-s * tilt, 0, 0] }));
const pilot = (x: number, y: number): THREE.BufferGeometry[] => [tint(new THREE.SphereGeometry(0.27, 12, 10), ORANGE, { x, y }), tint(new THREE.SphereGeometry(0.22, 10, 8), DARK, { x: x + 0.13, y }), tint(new THREE.BoxGeometry(0.4, 0.9, 0.6), DARK, { x: x - 0.4, y: y - 0.26, rz: 0.2 })];

/** The helicopter you start in. */
function heli(): Art {
  const body = melt([
    loft([{ x: -7.2, y: 0.85, w: 0.12, h: 0.2 }, { x: -6, y: 0.75, w: 0.2, h: 0.28 }, { x: -5.6, y: 0.72, w: 0.23, h: 0.3 }, { x: -3.2, y: 0.5, w: 0.36, h: 0.46 }, { x: -1.9, y: 0.2, w: 0.95, h: 1 }, { x: -0.4, y: 0, w: 1.2, h: 1.25, flat: 0.85 }, { x: 1.3, y: -0.1, w: 1.15, h: 1.15, flat: 0.88 }, { x: 2.6, y: -0.3, w: 0.8, h: 0.75 }, { x: 3.4, y: -0.5, w: 0.25, h: 0.25 }], (x, up) => (x < -6 ? ORANGE : x < -5.6 ? WHITE : up < -0.35 ? BELLY : up < 0.25 ? BLUE : WHITE), 24),
    rod(METAL, 0.45, 0.75, 0.75, { x: -0.6, y: 1.45 }, 12), rod(METAL, 0.13, 0.13, 0.9, { x: -0.6, y: 1.95 }, 8), loft([{ x: -2.4, y: 1.05, w: 0.3, h: 0.2 }, { x: -1, y: 1.2, w: 0.55, h: 0.35 }, { x: 0.5, y: 1.1, w: 0.35, h: 0.2 }], () => WHITE, 12),
    tint(wing(BLUE, { le: 0.9, te: -0.6, z: 0, t: 0.16 }, { le: -0.2, te: -0.9, z: 1.7, t: 0.07 }, NAVY), BLUE, { x: -6.6, y: 0.8, rx: -LIE }), ...SIDES.map(s => wing(BLUE, { le: -5, te: -6, z: s * 0.2, y: 0.8, t: 0.12 }, { le: -5.3, te: -6, z: s * 1.5, y: 0.8, t: 0.06 }, NAVY)),
    ...SIDES.flatMap(s => [rod(METAL, 0.09, 0.09, 4.6, { x: 0, y: -2, z: s * 1.15, rz: LIE }, 8), ...[-1, 1.1].map(x => rod(METAL, 0.06, 0.06, 1.1, { x, y: -1.5, z: s * 1, rx: -s * 0.3 }, 6)), wing(WHITE, { le: 0.4, te: -0.6, z: s * 1.05, y: -0.3, t: 0.18 }, { le: 0.2, te: -0.5, z: s * 2.3, y: -0.4, t: 0.1 }, BLUE)]),
    rod(DARK, 0.09, 0.09, 1.3, { x: 3.1, y: -0.95, rz: LIE }, 8), ...pilot(1.7, 0.5),
  ], true);
  return {
    engines: [[-2.6, 1.05, 0]], tip: [0, 2.4], parts: [{ g: body },
      { g: loft([{ x: 0.35, y: 0.55, w: 0.7, h: 0.45 }, { x: 1.4, y: 0.4, w: 0.98, h: 0.78 }, { x: 2.4, y: 0.05, w: 0.78, h: 0.68 }, { x: 3.1, y: -0.25, w: 0.2, h: 0.2 }], () => 0xffffff, 20), m: 'glass' },
      { g: melt([rod(DARK, 0.28, 0.28, 0.25, {}, 10), ...[0, 1, 2, 3].map(k => { const a = k * LIE; return box(DARK, 5.2, 0.07, 0.36, { x: Math.cos(a) * 2.7, z: -Math.sin(a) * 2.7, ry: a, rx: 0.1 }); }), ...[0, 1, 2, 3].map(k => { const a = k * LIE; return box(ORANGE, 0.5, 0.08, 0.37, { x: Math.cos(a) * 5, z: -Math.sin(a) * 5, ry: a, rx: 0.1 }); })]), at: [-0.6, 2.35, 0], move: (o, p) => { o.rotation.y = p.t * 23; } },
      { g: new THREE.CircleGeometry(5.3, 40).rotateX(-LIE), m: 'blur', at: [-0.6, 2.38, 0] },
      { g: melt([box(DARK, 1.7, 0.16, 0.05), box(DARK, 0.16, 1.7, 0.05)]), at: [-6.9, 1.05, 0.32], move: (o, p) => { o.rotation.z = p.t * 31; } },
      ...missiles(0.1, -0.7, 2.1), ...lamps(-0.2, -0.35, 2.4)],
  };
}
/** A nimble propeller plane, painted for air races. */
function racer(): Art {
  const RED = 0xe23b2e, CREAM = 0xf0e6d0;
  const body = melt([
    loft([{ x: -5.2, y: 0.25, w: 0.12, h: 0.2 }, { x: -3.6, y: 0.15, w: 0.4, h: 0.5 }, { x: -1.5, y: 0.05, w: 0.72, h: 0.82 }, { x: 0.6, y: 0, w: 0.86, h: 0.92 }, { x: 2.1, y: 0, w: 0.95, h: 0.95 }, { x: 2.5, y: 0, w: 0.98, h: 0.98 }, { x: 3.5, y: 0, w: 0.95, h: 0.95 }, { x: 3.7, y: 0, w: 0.72, h: 0.72 }], (x, up, z) => (x > 2.1 && x < 2.5 ? CREAM : x > 3.5 ? DARK : up < -0.45 ? CREAM : up > 0.85 && Math.abs(z) < 0.4 ? CREAM : RED), 24),
    ...Array.from({ length: 9 }, (_, i) => { const a = (i * Math.PI * 2) / 9; return rod(METAL, 0.13, 0.13, 0.4, { x: 3.72, y: Math.cos(a) * 0.5, z: Math.sin(a) * 0.5, rx: a }, 6); }),
    ...SIDES.flatMap(s => { const a: Chord = { le: 1.5, te: -0.9, z: s * 0.6, y: -0.4, t: 0.42 }, b: Chord = { le: 1.25, te: -0.6, z: s * 3.7, y: -0.15, t: 0.26 }, c: Chord = { le: 0.7, te: -0.3, z: s * 5, y: 0, t: 0.08 }; return [wing(RED, a, b, CREAM), wing(CREAM, b, c, RED), wing(RED, { le: -3.9, te: -4.9, z: s * 0.15, y: 0.3, t: 0.14 }, { le: -4.2, te: -4.9, z: s * 1.9, y: 0.35, t: 0.06 }, CREAM), rod(DARK, 0.07, 0.07, 1.6, { x: 1.7, y: -0.28, z: s * 2.4, rz: LIE }, 8), ...[-0.4, 0.4].map(z => rod(METAL, 0.09, 0.12, 0.9, { x: 2.7, y: -0.55, z: s * (0.75 + z * 0.3), rz: 1.2 }, 6))]; }),
    tint(wing(RED, { le: 1.1, te: -0.7, z: 0, t: 0.16 }, { le: -0.1, te: -0.8, z: 1.7, t: 0.06 }, CREAM), RED, { x: -4.5, y: 0.35, rx: -LIE }), ...pilot(0.1, 1.05),
  ], true);
  return {
    engines: [[2.6, -0.7, 0]], tip: [0.2, 5], parts: [{ g: body },
      { g: loft([{ x: -1.3, y: 0.8, w: 0.2, h: 0.12 }, { x: -0.6, y: 0.85, w: 0.48, h: 0.5 }, { x: 0.3, y: 0.85, w: 0.5, h: 0.58 }, { x: 1.1, y: 0.78, w: 0.3, h: 0.25 }], () => 0xffffff, 18), m: 'glass' },
      { g: melt([tint(new THREE.ConeGeometry(0.34, 0.9, 14), CREAM, { x: 0.35, rz: -LIE }), ...[0, 1, 2].map(k => { const a = (k * Math.PI * 2) / 3; return box(DARK, 0.09, 1.7, 0.26, { y: Math.cos(a) * 1, z: Math.sin(a) * 1, rx: a }); })]), at: [3.85, 0, 0], move: (o, p) => { o.rotation.x = p.t * 30; } },
      { g: new THREE.CircleGeometry(1.85, 32).rotateY(LIE), m: 'blur', at: [3.9, 0, 0] },
      ...marks(0.25, 0.02, 3, 1.4, 0.08), ...missiles(0.2, -0.75, 3.1), ...lamps(0.1, 0, 5.05)],
  };
}
/** A light jet: one engine, a delta wing and little wings at the nose. */
function jet(): Art {
  const G = 0x1fa37a, D = 0x0f5c48;
  const body = melt([
    loft([{ x: -4.2, w: 0.72, h: 0.7 }, { x: -2.6, w: 0.95, h: 0.85 }, { x: 0, y: 0.05, w: 1, h: 0.85, flat: 0.85 }, { x: 1.6, y: 0.08, w: 0.82, h: 0.75 }, { x: 3.2, y: 0, w: 0.56, h: 0.54 }, { x: 4.2, y: -0.05, w: 0.4, h: 0.38 }, { x: 5.6, y: -0.12, w: 0.03, h: 0.03 }], (x, up, z) => (x > 4.2 ? DARK : up < -0.35 ? BELLY : up > 0.88 && Math.abs(z) < 0.4 ? G : up > -0.05 && up < 0.35 && x < 2.2 ? G : WHITE), 24),
    loft([{ x: -1.8, y: -0.6, w: 0.6, h: 0.3 }, { x: 0.8, y: -0.72, w: 0.66, h: 0.42, flat: 0.5 }, { x: 1.7, y: -0.7, w: 0.66, h: 0.42, flat: 0.5 }, { x: 1.9, y: -0.66, w: 0.62, h: 0.36, flat: 0.5 }], x => (x > 1.7 ? DARK : BELLY), 16),
    rod(METAL, 0.68, 0.55, 0.7, { x: -4.5, rz: -LIE }, 16),
    ...SIDES.flatMap(s => { const a: Chord = { le: 0.9, te: -3.4, z: s * 0.8, y: -0.1, t: 0.36 }, b: Chord = { le: -1.5, te: -3.5, z: s * 3.2, y: -0.08, t: 0.2 }, c: Chord = { le: -2.7, te: -3.6, z: s * 4.5, y: -0.05, t: 0.07 }; return [wing(WHITE, a, b, G), wing(G, b, c, D), wing(G, { le: 2.6, te: 1.7, z: s * 0.55, y: 0.25, t: 0.12 }, { le: 1.8, te: 1.3, z: s * 2, y: 0.32, t: 0.05 }, D)]; }),
    tint(wing(WHITE, { le: 1.7, te: -1.1, z: 0, t: 0.18 }, { le: -0.6, te: -1.6, z: 2.3, t: 0.06 }, G), WHITE, { x: -3, y: 0.6, rx: -LIE }), rod(DARK, 0.09, 0.09, 1.6, { x: 2.6, y: -0.5, z: 0.45, rz: LIE }, 8), ...pilot(1.7, 0.85),
  ], true);
  return {
    engines: [[-4.9, 0, 0]], tip: [-3.1, 4.5], parts: [{ g: body },
      { g: loft([{ x: 0.3, y: 0.62, w: 0.12, h: 0.08 }, { x: 0.8, y: 0.66, w: 0.4, h: 0.36 }, { x: 1.6, y: 0.62, w: 0.48, h: 0.56 }, { x: 2.4, y: 0.52, w: 0.4, h: 0.42 }, { x: 3, y: 0.4, w: 0.08, h: 0.08 }], () => 0xffffff, 18), m: 'glass' },
      flame([-4.75, 0, 0], 1.15), ...marks(-2.2, 0.14, 2.5, 1.3), ...missiles(-1.6, -0.5, 2.4), ...lamps(-3.1, 0, 4.55)],
  };
}
/** The Starfighter's engines, this far to each side; its wing's inner and outer end, and the line between: `k` from 0 at the body to 1 at the tip. */
const EZ = 1.12;
const ROOT: Chord = { le: 1.5, te: -3.3, z: 1.2, y: -0.12, t: 0.42 }, TIP: Chord = { le: -2.35, te: -3.75, z: 5.9, y: 0.12, t: 0.1 };
const along = (k: number): Chord => ({ le: ROOT.le + (TIP.le - ROOT.le) * k, te: ROOT.te + (TIP.te - ROOT.te) * k, z: ROOT.z + (TIP.z - ROOT.z) * k, y: ROOT.y! + (TIP.y! - ROOT.y!) * k, t: ROOT.t + (TIP.t - ROOT.t) * k });
const side = (c: Chord, s: number, more: Partial<Chord> = {}): Chord => ({ ...c, z: c.z * s, ...more });
const FLAP = 0.85;

/** The Starfighter: twin engines and guns, twin tails, flaps that work. */
function star(): Art {
  const hull = loft([
    { x: -4.3, y: 0.02, w: 1.0, h: 0.42, flat: 0.75 }, { x: -3.2, y: 0.05, w: 1.45, h: 0.6, flat: 0.7 }, { x: -1.6, y: 0.08, w: 1.5, h: 0.72, flat: 0.72 }, { x: 0, y: 0.1, w: 1.35, h: 0.78, flat: 0.78 }, { x: 1.2, y: 0.12, w: 1.05, h: 0.8, flat: 0.85 },
    { x: 2.2, y: 0.12, w: 0.8, h: 0.74 }, { x: 3.4, y: 0.08, w: 0.66, h: 0.62 }, { x: 4.55, y: 0, w: 0.49, h: 0.47 }, { x: 4.8, y: -0.01, w: 0.45, h: 0.43 }, { x: 5.9, y: -0.06, w: 0.23, h: 0.22 }, { x: 6.7, y: -0.1, w: 0.03, h: 0.03 },
  ], (x, up, z) => (x > 4.8 ? DARK : x > 4.55 ? ORANGE : up < -0.3 ? BELLY : up > 0.9 && Math.abs(z) < 0.3 && x < 0.6 ? BLUE : up > -0.05 && up < 0.3 && x > -2.4 ? BLUE : WHITE), 28);
  const parts = [hull];
  for (const s of [-1, 1]) {
    // Air intakes beside the cockpit, running back into the engines.
    parts.push(loft([{ x: -4.5, y: -0.05, w: 0.64, h: 0.62 }, { x: -3, y: -0.08, w: 0.72, h: 0.66, flat: 0.85 }, { x: -0.5, y: -0.12, w: 0.66, h: 0.62, flat: 0.6 }, { x: 1.55, y: -0.14, w: 0.5, h: 0.56, flat: 0.45 }, { x: 1.95, y: -0.02, w: 0.5, h: 0.44, flat: 0.45 }], (x, up) => (x > 1.7 ? DARK : up < -0.4 ? BELLY : x < -3.9 ? METAL : WHITE), 18).translate(0, 0, s * EZ));
    // Nozzles: rings of metal petals, dark inside.
    parts.push(rod(METAL, 0.63, 0.5, 0.75, { x: -4.8, z: s * EZ, y: -0.05, rz: -LIE }, 16), rod(DARK, 0.64, 0.64, 0.12, { x: -4.45, z: s * EZ, y: -0.05, rz: LIE }, 16));
    // Wing, cut short along its inner back edge where the flap goes, and a strake up to the nose.
    parts.push(wing(WHITE, side({ ...ROOT, te: ROOT.te + FLAP }, s), side({ ...along(0.5), te: along(0.5).te + FLAP * 0.8 }, s), BLUE), wing(WHITE, side(along(0.5), s), side(along(0.8), s), BLUE), wing(BLUE, side(along(0.8), s), side(TIP, s), NAVY));
    parts.push(wing(WHITE, { le: 3.7, te: 0.6, z: s * 0.55, y: 0.02, t: 0.14 }, { le: 1.6, te: 0.6, z: s * 1.65, y: -0.08, t: 0.08 }, BLUE));
    // Tail planes, wing-tip rails, guns, and what the missiles hang from.
    parts.push(wing(WHITE, { le: -3.1, te: -4.7, z: s * 1.45, y: 0, t: 0.2 }, { le: -4.5, te: -5.5, z: s * 3.35, y: -0.05, t: 0.07 }, BLUE));
    parts.push(rod(METAL, 0.09, 0.09, 2.7, { x: -2.9, y: 0.12, z: s * 5.95, rz: LIE }, 8), rod(DARK, 0.13, 0.13, 1.5, { x: 0.9, y: -0.2, z: s * 2.5, rz: LIE }, 8), rod(METAL, 0.07, 0.07, 1.1, { x: 2, y: -0.2, z: s * 2.5, rz: LIE }, 8));
    parts.push(tint(new THREE.BoxGeometry(1.2, 0.3, 0.12), METAL, { x: -1.6, y: -0.35, z: s * 3.6 }));
  }
  // The pilot, under the glass.
  parts.push(tint(new THREE.SphereGeometry(0.27, 12, 10), ORANGE, { x: 2.35, y: 0.98 }), tint(new THREE.SphereGeometry(0.22, 10, 8), DARK, { x: 2.48, y: 0.98 }), tint(new THREE.BoxGeometry(0.4, 0.9, 0.6), DARK, { x: 1.95, y: 0.72, rz: 0.2 }), tint(new THREE.BoxGeometry(2.9, 0.06, 0.12), DARK, { x: 2.3, y: 0.83, rz: -0.06 }));
  // Hinged parts are drawn from their hinge, so that turning them swings the back edge.
  const flaps = [-1, 1].map(s => wing(BLUE, { le: 0, te: -FLAP, z: 0, t: 0.13 }, { le: along(0.5).te + FLAP * 0.8 - (ROOT.te + FLAP), te: along(0.5).te - (ROOT.te + FLAP), z: s * (along(0.5).z - ROOT.z), y: along(0.5).y! - ROOT.y!, t: 0.08 }, NAVY));
  const tails = [-1, 1].map(s => melt([wing(WHITE, { le: 1.35, te: -1.15, z: 0, t: 0.18 }, { le: -0.35, te: -1.55, z: s * 1.75, t: 0.09 }, BLUE), wing(BLUE, { le: -0.35, te: -1.55, z: s * 1.75, t: 0.09 }, { le: -0.95, te: -1.75, z: s * 2.35, t: 0.05 }, NAVY)], true));
  const glass = loft([{ x: 0.75, y: 0.72, w: 0.12, h: 0.08 }, { x: 1.2, y: 0.76, w: 0.42, h: 0.38 }, { x: 1.9, y: 0.74, w: 0.52, h: 0.62 }, { x: 2.6, y: 0.68, w: 0.5, h: 0.6 }, { x: 3.3, y: 0.58, w: 0.38, h: 0.38 }, { x: 3.9, y: 0.5, w: 0.08, h: 0.06 }], () => 0xffffff, 20);
  return {
    engines: SIDES.map(s => [-5.15, -0.05, s * EZ]), tip: [-2.9, 5.9], parts: [{ g: melt(parts, true) },
      ...flaps.map((g, i): Part => ({ g, at: [ROOT.te + FLAP - 0.04, ROOT.y!, (i ? 1 : -1) * ROOT.z], move: (o, p) => { o.rotation.z = (i ? -1 : 1) * lean(p) * 0.5; } })),
      // Twin tails, leaning out: made as wings, stood up.
      ...tails.map((g, i): Part => ({ g, at: [-3.1, 0.42, (i ? 1 : -1) * 1.3], turn: [-(i ? 1 : -1) * 1.2, 0, 0], move: (o, p) => { o.rotation.y = -lean(p) * 0.22; } })),
      ...SIDES.map(s => flame([-5.05, -0.05, s * EZ])), ...marks(-1.75, 0.2, 3.35), ...missiles(-1.55, -0.62, 3.6), ...lamps(-2.4, 0.14, 5.98), { g: glass, m: 'glass' }],
  };
}
/** The Stealth wing: one dark blade, orange along its edges. */
function stealth(): Art {
  const SOOT = 0x2b3138, COAL = 0x1c2126;
  const body = melt([
    loft([{ x: -2.6, y: 0.05, w: 1.4, h: 0.12, flat: 0.6 }, { x: -1.4, y: 0.12, w: 1.5, h: 0.42, flat: 0.8 }, { x: 0.4, y: 0.16, w: 1.25, h: 0.58, flat: 0.85 }, { x: 2, y: 0.1, w: 0.75, h: 0.42 }, { x: 3.9, y: 0, w: 0.04, h: 0.04 }], (_x, up) => (up < 0 ? COAL : SOOT), 24),
    ...SIDES.flatMap(s => { const a: Chord = { le: 3.7, te: -2.3, z: s * 0.05, t: 0.5 }, b: Chord = { le: 0.9, te: -1.5, z: s * 2.6, y: 0.02, t: 0.34 }, c: Chord = { le: -2, te: -3.4, z: s * 5.6, y: 0.1, t: 0.12 }, d: Chord = { le: -2.8, te: -3.1, z: s * 6.4, y: 0.14, t: 0.04 }; return [wing(SOOT, a, b, ORANGE), wing(SOOT, b, c, ORANGE), wing(COAL, c, d, ORANGE), loft([{ x: -2.1, y: 0.25, w: 0.42, h: 0.1, flat: 0.5 }, { x: -0.6, y: 0.4, w: 0.45, h: 0.3, flat: 0.6 }, { x: 0.8, y: 0.36, w: 0.4, h: 0.2, flat: 0.5 }], x => (x > 0.4 ? DARK : SOOT), 14).translate(0, 0, s * 1.35), tint(wing(COAL, { le: 0.7, te: -0.7, z: 0, t: 0.1 }, { le: -0.4, te: -0.9, z: s * 1.2, t: 0.04 }, ORANGE), COAL, { x: -2.2, y: 0.2, z: s * 2.4, rx: -s * 0.8 })]; }),
  ], true);
  return {
    engines: SIDES.map(s => [-2.3, 0.28, s * 1.35]), tip: [-3, 6.4], light: ORANGE, parts: [{ g: body },
      { g: loft([{ x: 0.2, y: 0.6, w: 0.3, h: 0.1 }, { x: 1, y: 0.55, w: 0.48, h: 0.26 }, { x: 2.1, y: 0.35, w: 0.3, h: 0.18 }, { x: 2.6, y: 0.24, w: 0.05, h: 0.04 }], () => 0xffffff, 16), m: 'glass' },
      ...SIDES.map((s): Part => ({ g: tint(new THREE.BoxGeometry(0.12, 0.13, 0.75), 0xffffff), m: { glow: 0xffa24a }, at: [-2.15, 0.26, s * 1.35], move: (o, p) => { o.scale.y = 0.8 + p.push * 0.35; } })),
      ...SIDES.map(s => flame([-2.2, 0.26, s * 1.35], 0.55, 0.75)), ...marks(-1.2, 0.27, 3.4, 1.2), ...missiles(-0.9, -0.42, 2.6), ...lamps(-3, 0.14, 6.4)],
  };
}
/** The Nova: a white needle in a ring of light, with four blades that float beside it. */
function nova(): Art {
  const PEARL = 0xdfe3f5, INK = 0x2a2350;
  const body = melt([
    loft([{ x: -4.4, w: 0.5, h: 0.5 }, { x: -3.6, w: 0.85, h: 0.8 }, { x: -1.6, w: 0.95, h: 0.8, flat: 0.85 }, { x: 0.6, w: 0.85, h: 0.72 }, { x: 2.6, w: 0.55, h: 0.48 }, { x: 4.6, y: -0.05, w: 0.24, h: 0.22 }, { x: 6.8, y: -0.1, w: 0.02, h: 0.02 }], (x, up) => (x > 4.6 ? VIOLET : up < -0.4 ? INK : up > 0.1 && up < 0.4 ? VIOLET : PEARL), 24),
    ...SIDES.flatMap(s => [wing(PEARL, { le: -0.4, te: -2.9, z: s * 0.8, t: 0.34 }, { le: -1.2, te: -2.6, z: s * 2.3, y: 0.1, t: 0.2 }, VIOLET), tint(wing(PEARL, { le: 1.1, te: -1, z: 0, t: 0.16 }, { le: -0.7, te: -1.6, z: s * 1.9, t: 0.05 }, VIOLET), PEARL, { x: -2.9, y: 0.5, z: s * 0.5, rx: -s * 1 })]),
  ], true);
  // The blades, swept forward: they ride in and out, and spread as it speeds up.
  const blade = (s: number, up: number): Part[] => {
    const at: [number, number, number] = [-1.6, 0.12 + up * 0.55, s * 2.7], turn: [number, number, number] = [-s * up * 0.32, 0, 0], a: Chord = { le: 0.8, te: -1.1, z: 0, t: 0.22 }, b: Chord = { le: 2.9, te: 1.9, z: s * 3.4, t: 0.06 };
    const move = (o: THREE.Mesh, p: Pose) => { o.position.z = at[2] + s * (0.12 * Math.sin(p.t * 3 + up) + Math.min(0.7, p.push * 0.18)); o.position.y = at[1] + Math.sin(p.t * 2.2 + s) * 0.07; o.rotation.y = -lean(p) * 0.12; };
    return [{ g: wing(PEARL, a, b, VIOLET), at, turn, move }, { g: wing(0xffffff, { le: 0.86, te: 0.68, z: 0, t: 0.27 }, { le: 2.98, te: 2.84, z: s * 3.4, t: 0.12 }), m: { glow: CYAN }, at, turn, move }];
  };
  return {
    engines: [[-4.9, 0, 0]], tip: [0.6, 6], light: CYAN, parts: [{ g: body }, ...SIDES.flatMap(s => [...blade(s, 1), ...blade(s, -1)]),
      { g: melt([tint(new THREE.TorusGeometry(1.45, 0.17, 10, 36).rotateY(LIE), INK), ...Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return box(PEARL, 0.55, 0.32, 0.5, { y: Math.cos(a) * 1.45, z: Math.sin(a) * 1.45, rx: a }); })], true), at: [-3.6, 0, 0], move: (o, p) => { o.rotation.x = p.t * (1 + p.push * 1.6); } },
      { g: new THREE.TorusGeometry(1.22, 0.07, 8, 40).rotateY(LIE), m: { glow: CYAN }, at: [-3.6, 0, 0], move: (o, p) => { o.scale.setScalar(1 + Math.sin(p.t * 9) * 0.03); } },
      { g: loft([{ x: 0.2, y: 0.45, w: 0.2, h: 0.1 }, { x: 1.1, y: 0.42, w: 0.46, h: 0.4 }, { x: 2.3, y: 0.28, w: 0.36, h: 0.32 }, { x: 3.4, y: 0.14, w: 0.05, h: 0.05 }], () => 0xffffff, 18), m: 'glass' },
      flame([-4.3, 0, 0], 1.3, 1.25), ...SIDES.map(s => flame([-2.8, 0.1, s * 1.7], 0.5, 0.7)), ...missiles(-1.7, -0.45, 1.9)],
  };
}
/** The Saucer: a silver dish with a glass dome, lights running round its rim, and a beam below. */
function saucer(): Art {
  const TEAL = 0x1d8f8a, SILVER = 0xc3ced6;
  const body = melt([
    turned([[0.02, -0.75], [1.5, -0.72], [2.5, -0.5], [3.9, -0.16], [4.3, 0], [3.9, 0.2], [2.7, 0.5], [1.75, 0.78], [1.5, 0.82]], [DARK, METAL, SILVER, TEAL, TEAL, SILVER, SILVER, METAL], 40),
    ...Array.from({ length: 3 }, (_, i) => { const a = (i * Math.PI * 2) / 3 + 0.5; return ball(METAL, 0.5, { x: Math.cos(a) * 1.9, y: -0.62, z: Math.sin(a) * 1.9 }); }), ...pilot(0.35, 1.15),
    // A visor-blue stripe in front, so that you can see which way it points.
    ...[-0.5, 0, 0.5].map(a => box(ORANGE, 0.9, 0.08, 0.22, { x: Math.cos(a) * 3.05, y: 0.43, z: Math.sin(a) * 3.05, ry: -a, rz: -0.25 })), tint(wing(TEAL, { le: 0.9, te: -0.9, z: 0, t: 0.2 }, { le: -0.6, te: -1.2, z: 1.7, t: 0.06 }, SILVER), TEAL, { x: -2.6, y: 0.4, rx: -LIE }),
  ], true);
  return {
    engines: [[0, -1, 0]], tip: [0, 4.3], light: LIME, parts: [{ g: body }, { g: new THREE.SphereGeometry(1.5, 24, 12, 0, Math.PI * 2, 0, LIE).scale(1, 0.95, 1).translate(0, 0.8, 0), m: 'glass' },
      ...Array.from({ length: 12 }, (_, i): Part => { const a = (i * Math.PI) / 6; return { g: new THREE.SphereGeometry(0.17, 8, 6), m: { glow: i % 2 ? LIME : CYAN }, at: [Math.cos(a) * 4.15, 0.05, Math.sin(a) * 4.15], move: (o, p) => { o.scale.setScalar(0.6 + 0.9 * Math.max(0, Math.sin(p.t * 7 - i * 1.05))); } }; }),
      { g: new THREE.TorusGeometry(1.15, 0.12, 8, 32).rotateX(LIE), m: { glow: LIME }, at: [0, -0.76, 0], move: (o, p) => { o.scale.setScalar(1 + Math.sin(p.t * (p.grab ? 22 : 5)) * 0.08 + (p.grab ? 0.3 : 0)); } }, ...missiles(-0.2, -0.95, 1.3)],
  };
}

const ART: Record<SkyLook, () => Art> = { heli, racer, jet, star, stealth, nova, saucer };
const made = new Map<SkyLook, Art>();
/** The parts of one, made the first time it's needed. */
export function artOf(look: SkyLook): Art { let art = made.get(look); if (!art) made.set(look, (art = ART[look]())); return art; }
/** Frees what the graphics card holds of them. */
export function freeAircraft(): void { for (const a of made.values()) for (const p of a.parts) p.g.dispose(); made.clear(); }

/** Flames with bright rings in them, drawn as light. */
const flameMat = (t: { value: number }, push: { value: number }) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t, push },
  vertexShader: 'varying float k; varying float edge; void main(){ k = clamp(-position.x, 0.0, 1.0); vec3 n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); edge = abs(dot(n, normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform float t; uniform float push; varying float k; varying float edge; void main(){ float rings = 0.65 + 0.35 * sin(k * 26.0 - t * 40.0); vec3 hot = mix(vec3(0.85, 0.97, 1.0), vec3(0.12, 0.45, 1.0), smoothstep(0.0, 0.5, k)); hot = mix(hot, vec3(1.0, 0.45, 0.12), clamp(push - 1.2, 0.0, 1.0) * smoothstep(0.35, 0.9, k)); gl_FragColor = vec4(hot * rings, pow(1.0 - k, 1.3) * (0.35 + edge * 0.65)); }',
});

/** One of them on screen; `show` changes which. */
export class Aircraft {
  readonly root = new THREE.Group();
  /** Paint and glass, so that they can mirror the sky. */
  readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.38 });
  readonly glass = new THREE.MeshStandardMaterial({ color: 0x3a78a8, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.55, depthWrite: false });
  private t = { value: 0 }; private push = { value: 1 };
  private flames = flameMat(this.t, this.push);
  private blur = new THREE.MeshBasicMaterial({ color: 0x20262c, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  private glows = new Map<number, THREE.MeshBasicMaterial>();
  private moving: { o: THREE.Mesh; move: (o: THREE.Mesh, p: Pose) => void }[] = [];
  look: SkyLook | null = null;
  /** In metres as drawn. */
  engines: [number, number, number][] = []; tip: [number, number] = [0, 0]; light = 0x40c4ff;

  constructor() { this.root.rotation.order = 'YZX'; }
  private mat(m: Mat): THREE.Material {
    if (typeof m === 'string') return { paint: this.paint, glass: this.glass, flame: this.flames, blur: this.blur, mark: m === 'mark' ? MARK() : this.paint }[m];
    let g = this.glows.get(m.glow); if (!g) this.glows.set(m.glow, (g = new THREE.MeshBasicMaterial({ color: m.glow }))); return g;
  }
  show(look: SkyLook): void {
    if (look === this.look) return;
    this.look = look;
    const art = artOf(look);
    this.root.clear(); this.moving = [];
    const inner = new THREE.Group(); inner.scale.setScalar(SIZE); this.root.add(inner);
    for (const { g, m = 'paint', at, turn, move } of art.parts) {
      const o = new THREE.Mesh(g, this.mat(m)); o.castShadow = m === 'paint'; o.renderOrder = m === 'glass' ? 2 : m === 'mark' ? 1 : 0;
      if (at) o.position.set(...at);
      if (turn) o.rotation.set(...turn);
      if (move) this.moving.push({ o, move });
      inner.add(o);
    }
    this.engines = art.engines.map(e => [e[0] * SIZE, e[1] * SIZE, e[2] * SIZE]); this.tip = [art.tip[0] * SIZE, art.tip[1] * SIZE]; this.light = art.light ?? 0x40c4ff;
  }
  /** The sky it mirrors. */
  mirror(sky: THREE.Texture): this { for (const m of [this.paint, this.glass]) { m.envMap = sky; m.envMapIntensity = 0.75; } return this; }
  pose(p: Pose): void { this.t.value = p.t; this.push.value = p.push; for (const { o, move } of this.moving) move(o, p); }
  dispose(): void { for (const m of [this.paint, this.glass, this.flames, this.blur, ...this.glows.values()]) m.dispose(); }
}

/** The mark on each wing: an H, for Havoc. */
let mark: THREE.MeshBasicMaterial | null = null;
const MARK = () => (mark ??= new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: picture(128, 128, c => {
  c.fillStyle = '#ff7a1a'; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill(); c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.beginPath(); c.arc(64, 64, 52, 0, 7); c.stroke();
  c.fillStyle = '#ffffff'; c.font = 'bold 74px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 64, 69);
}) }));
