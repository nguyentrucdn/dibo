import * as THREE from 'three';
import type { Skin } from '../../game/looks';
import type { MonsterKind } from '../../game/quests/types';
import type { Vec2 } from '../../map/types';
import { turnOf } from '../monsterArt';
import { LIE, loft, melt, rod, tint, turned, wing } from './shapes';

/**
 * Flight Survival's monsters: each a few parts, some of which move with what it is doing. They face +x, about 1 unit from
 * the middle to the skin, and are made bigger to fit what can be hit. Kinds match the 2D pictures' colours and faces.
 */
export type MonsterPose = {
  t: number; /** 0 to 1 while it is about to do its trick. */ wind: number; /** Shut tight: stone, or an egg. */ shut: boolean; frozen: boolean; /** Seconds since it was last hurt. */ hurt: number;
  /** A Boom bug's fuse is lit; a witch is brewing; it is diving. */ busy: boolean;
  /** A Serpent's body behind its head, from the head on. */ trail?: Vec2[];
};
type Mat = 'skin' | 'jelly' | 'glow';
type Part = { g: THREE.BufferGeometry; m?: Mat; at?: [number, number, number]; turn?: [number, number, number]; move?: (o: THREE.Mesh, p: MonsterPose) => void };
const SIDES = [-1, 1], TAU = Math.PI * 2;
const WHITE = 0xffffff, BLACK = 0x1a1a22, PINK = 0xff7f9f, BONE = 0xfff0c8;
type P = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number };

/** A smooth ball, stretched by `s`. */
const orb = (c: number, r: number, p: P = {}, s: [number, number, number] = [1, 1, 1], n = 18) => tint(new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).scale(...s), c, p);
/** A horn, claw or tooth: `len` long from (x, y, z), pointing up before it is turned. */
const spike = (c: number, r: number, len: number, p: P, n = 8) => tint(new THREE.ConeGeometry(r, len, n).translate(0, len / 2, 0), c, p);
/** A bent tube through these points. */
const tube = (c: number, pts: [number, number, number][], r: number, n = 12) => tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, 7), c);
/** Darker underneath, lighter on top. */
function shade(g: THREE.BufferGeometry): THREE.BufferGeometry { const c = g.attributes.color, n = g.attributes.normal; for (let i = 0; i < c.count; i++) { const k = 0.96 + n.getY(i) * 0.22; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g; }
const body = (...parts: THREE.BufferGeometry[]) => shade(melt(parts, true));
/** Two big eyes looking ahead: apart by 2 `z`, at (x, y); they blink. */
const eyes = (x: number, y: number, z: number, r: number, mean = 0): Part[] => [
  { g: melt(SIDES.flatMap(s => [orb(WHITE, r, { x, y: 0, z: s * z }), orb(BLACK, r * 0.62, { x: x + r * 0.5, y: 0, z: s * z * 0.94 }), orb(WHITE, r * 0.2, { x: x + r * 0.98, y: r * 0.3, z: s * z * 0.94 - r * 0.2 }, [1, 1, 1], 8)]), true), at: [0, y, 0], move: (o, p) => { const k = (p.t * 0.37) % 1; o.scale.y = p.frozen || k > 0.965 ? 0.12 : 1; } },
  ...(mean ? [{ g: melt(SIDES.map(s => tint(new THREE.CapsuleGeometry(r * 0.2, r * 1.5, 3, 6).rotateX(LIE), BLACK, { x: x + r * 0.55, y: y + r * 1.02, z: s * z, rx: s * mean })), true) }] : []),
];
/** A smile (or `down`, a scowl) across the front. */
const mouth = (x: number, y: number, w: number, c = BLACK, down = false) => tube(c, [[x - w * 0.25, y + (down ? -0.08 : 0.08), -w], [x, y, -w * 0.5], [x + 0.03, y - (down ? -0.05 : 0.05), 0], [x, y, w * 0.5], [x - w * 0.25, y + (down ? -0.08 : 0.08), w]], 0.035, 10);
/** A pair of wings, beating about their roots. */
const wings = (make: (s: number) => THREE.BufferGeometry, at: [number, number, number], rate: number, swing: number, lift = 0.15, m: Mat = 'skin'): Part[] => SIDES.map(s => ({ g: make(s), m, at: [at[0], at[1], at[2] * s], move: (o, p) => { const a = p.shut ? 1.25 : p.frozen ? 0 : Math.sin(p.t * rate * (p.busy ? 1.5 : 1)) * swing + lift; o.rotation.x = -s * a; if (p.shut) o.rotation.y = s * 0.9; else o.rotation.y = 0; } }));
/** A bat's or dragon's wing: skin between fingers. */
const skinWing = (c: number, bone: number, w: number, deep: number) => (s: number) => {
  const pos: number[] = [], tips: [number, number][] = [[0.3 * deep, 0], [0.55 * deep, 0.42 * w], [0.35 * deep, w], [-0.35 * deep, 0.86 * w], [-0.2 * deep, 0.62 * w], [-0.75 * deep, 0.52 * w], [-0.4 * deep, 0.3 * w], [-0.8 * deep, 0.1 * w]], puff = (x: number, z: number) => Math.sin((z / w) * 2.6) * 0.16 * w;
  for (let i = 0; i + 1 < tips.length; i++) for (const [x, z] of s > 0 ? [[0, 0], tips[i + 1], tips[i]] : [[0, 0], tips[i], tips[i + 1]]) pos.push(x, puff(x, z), z * s);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const under = g.clone(), a = under.attributes.position.array as Float32Array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const v = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = v; } under.computeVertexNormals();
  const at = ([x, z]: [number, number]): [number, number, number] => [x, puff(x, z) + 0.01, z * s];
  return melt([tint(g, c), tint(under.translate(0, -0.012, 0), c), ...[2, 3, 5].map(i => tube(bone, [[0, 0, 0], [tips[i][0] * 0.5 + 0.12 * deep, puff(tips[i][0], tips[i][1] * 0.5) + 0.04, tips[i][1] * 0.5 * s], at(tips[i])], 0.045 * Math.sqrt(w), 6))], true);
};
/** Feathers, long ones at the tip. */
const featherWing = (c: number, edge: number, w: number, n = 6) => (s: number) => melt(Array.from({ length: n }, (_, i) => { const k = i / (n - 1), z = w * (0.12 + k * 0.5); return tint(wing(i % 2 ? c : edge, { le: 0.28, te: -0.22, z: 0, t: 0.1 }, { le: -0.02 - k * 0.1, te: -0.24 - k * 0.1, z: s * w * (0.42 + k * 0.42), t: 0.02 }, edge), i % 2 ? c : edge, { x: 0.15 - (1 - k) * 0.5, y: k * 0.05, z: s * z * 0.45, ry: -s * (1 - k) * 0.95 }); }), true);
/** Street monsters fly on little white wings: they are up here with you. */
const cherub: Part[] = wings(featherWing(0xffffff, 0xdfe8f5, 1.25), [-0.25, 0.45, 0.72], 11, 0.55, 0.35);
const swing = (rate: number, much: number, phase = 0, axis: 'x' | 'y' | 'z' = 'z') => (o: THREE.Mesh, p: MonsterPose) => { o.rotation[axis] = p.frozen ? 0 : Math.sin(p.t * rate + phase) * much; };
const wobble = (rate = 6, much = 0.09) => (o: THREE.Mesh, p: MonsterPose) => { const w = p.frozen ? 0 : Math.sin(p.t * rate) * much; o.scale.set(1 + w, 1 - w, 1 + w); };

/** A jelly blob with a face: something darker inside, bubbles, drips along its foot. */
function goo(c: number, deep: number, extra: Part[] = []): Part[] {
  const blob = new THREE.SphereGeometry(1, 26, 18), p = blob.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = y < 0 ? 1 + 0.16 * -y + Math.sin(a * 6) * 0.06 * -y : 1; p.setXYZ(i, p.getX(i) * k, y < 0 ? y * 0.72 : y * 1.02, p.getZ(i) * k); } blob.computeVertexNormals();
  return [
    { g: melt([orb(deep, 0.5, { y: -0.12 }, [1, 0.8, 1]), ...[[0.2, 0.4, 0.45], [-0.4, 0.2, -0.4], [-0.1, 0.55, -0.2], [0.35, -0.3, -0.5]].map(([x, y, z], i) => orb(0xffffff, 0.06 + (i % 2) * 0.04, { x, y, z }, [1, 1, 1], 8))], true), move: (o, q) => { o.position.y = Math.sin(q.t * 2.1) * 0.06; } },
    { g: shade(tint(blob, c)), m: 'jelly', move: wobble() }, ...eyes(0.82, 0.18, 0.36, 0.24), { g: body(mouth(0.97, -0.22, 0.24, deep), ...SIDES.map(s => orb(PINK, 0.1, { x: 0.82, y: -0.12, z: s * 0.58 }, [0.4, 0.6, 1], 10))) }, ...extra,
  ];
}
const legs = (c: number, n: number, reach: number, y: number, thick: number, rate: number): Part[] => [0, 1].map(k => ({ g: body(...Array.from({ length: n }, (_, i) => SIDES.filter(s => (i + (s > 0 ? 1 : 0)) % 2 === k).map(s => { const x = 0.5 - (i / (n - 1)) * 1.05, f = x * 0.9; return tube(c, [[x * 0.6, y, s * 0.4], [x + f * 0.3, y + 0.42, s * (0.4 + reach * 0.45)], [x + f * 0.7, y - 0.55, s * (0.4 + reach)]], thick, 8); })).flat()), move: (o, p) => { const w = p.frozen ? 0 : Math.sin(p.t * rate + k * Math.PI); o.rotation.y = w * 0.13; o.position.y = Math.max(0, w) * 0.1; } }));

const KIND: Record<MonsterKind, () => Part[]> = {
  slime: () => [...goo(0x74dd4c, 0x2c8a1c), ...cherub],
  king: () => goo(0x4fc3f7, 0x0b5f94, [
    // A crown with jewels, and a moustache.
    { g: body(tint(new THREE.CylinderGeometry(0.62, 0.56, 0.26, 20, 1, true), 0xffca28, { y: 0.98 }), tint(new THREE.CylinderGeometry(0.55, 0.5, 0.26, 20, 1, true).scale(-1, 1, 1), 0xb87d00, { y: 0.98 }), tint(new THREE.TorusGeometry(0.58, 0.06, 8, 24).rotateX(LIE), 0xffe082, { y: 0.87 }), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU, x = Math.cos(a) * 0.6, z = Math.sin(a) * 0.6; return [spike(0xffca28, 0.17, 0.42, { x, y: 1.06, z }, 6), orb(0xfff3b0, 0.075, { x, y: 1.5, z }, [1, 1, 1], 8), orb([0xe53935, 0x43a047, 0x1e88e5][i % 3], 0.08, { x: x * 1.02, y: 0.99, z: z * 1.02 }, [1, 1, 1], 8)]; }).flat()), move: (o, p) => { o.position.y = Math.sin(p.t * 6) * -0.08; } },
    { g: body(...SIDES.flatMap(s => [tube(0x5d3a1a, [[0.98, -0.1, 0], [1, -0.18, s * 0.2], [0.9, -0.1, s * 0.45], [0.82, 0.04, s * 0.55]], 0.085, 10)])) }, ...wings(featherWing(0xfff3c4, 0xffca28, 1.3), [-0.3, 0.45, 0.75], 8, 0.5, 0.35)]),
  mini: () => [...goo(0x35d3b2, 0x0f7f69), ...cherub],
  splitter: () => [
    // Three of them in one skin.
    { g: body(...[[0.5, -0.2, 0], [-0.35, -0.2, 0.52], [-0.35, -0.2, -0.52]].map(([x, y, z]) => orb(0x0f7f69, 0.34, { x, y, z }))), move: (o, p) => { o.rotation.y = p.t * 0.9; } },
    { g: shade(melt([orb(0x35d3b2, 0.72, { x: 0.35, y: 0 }), orb(0x35d3b2, 0.72, { x: -0.3, z: 0.5 }), orb(0x35d3b2, 0.72, { x: -0.3, z: -0.5 }), orb(0x5ce6c8, 0.62, { y: 0.52 })], true)), m: 'jelly', move: wobble(7.3, 0.08) }, ...eyes(0.92, 0.2, 0.3, 0.22), { g: body(mouth(1.03, -0.18, 0.2, 0x0f5c4c)) }, ...cherub],
  ghost: () => {
    const robe = new THREE.LatheGeometry([[0.02, 1.05], [0.42, 0.95], [0.7, 0.62], [0.8, 0.15], [0.82, -0.4], [0.95, -1.05]].map(([r, y]) => new THREE.Vector2(r, y)), 30), p = robe.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.max(0, -p.getY(i)), a = Math.atan2(p.getZ(i), p.getX(i)); p.setXYZ(i, p.getX(i) * (1 + Math.sin(a * 7) * 0.13 * k) - k * k * 0.35, p.getY(i) + Math.sin(a * 7) * 0.12 * k, p.getZ(i) * (1 + Math.sin(a * 7) * 0.13 * k)); } robe.computeVertexNormals();
    return [{ g: shade(tint(robe, 0xf3f6ff)), move: (o, q) => { o.rotation.z = Math.sin(q.t * 2) * 0.08; o.rotation.y = Math.sin(q.t * 1.3) * 0.12; } }, { g: melt([...SIDES.flatMap(s => [orb(0x2b2140, 0.17, { x: 0.68, y: 0.38, z: s * 0.27 }, [0.5, 1.35, 1]), orb(WHITE, 0.05, { x: 0.79, y: 0.48, z: s * 0.27 }, [1, 1, 1], 8), orb(PINK, 0.1, { x: 0.68, y: 0.12, z: s * 0.46 }, [0.4, 0.6, 1], 8)]), orb(0x4b3b6b, 0.14, { x: 0.8, y: 0.02 }, [0.5, 1.3, 1])], true) },
      ...SIDES.map((s): Part => ({ g: shade(melt([orb(0xf3f6ff, 0.22, { x: 0.35, z: s * 0.18 }, [1.9, 0.8, 0.8])], true)), at: [0.25, 0.05, s * 0.78], move: swing(3, 0.35, s) }))];
  },
  zombie: () => [
    { g: body(loft([{ x: -1, w: 0.5, h: 0.34 }, { x: -0.6, w: 0.56, h: 0.4 }, { x: 0, w: 0.5, h: 0.36 }, { x: 0.15, w: 0.2, h: 0.2 }], x => (x < -0.8 ? 0x4a3280 : 0x8a63cf), 14).rotateZ(LIE).translate(0, -0.05, 0), ...SIDES.map(s => orb(0x3b4a6b, 0.2, { y: -1.12, z: s * 0.24 }, [1, 1.3, 0.9]))) },
    { g: body(orb(0x9ccf8a, 0.68, { y: 0.6 }, [0.95, 1, 1]), ...SIDES.map(s => orb(0x86bb74, 0.16, { y: 0.6, z: s * 0.68 }, [0.6, 1.2, 0.6])), ...[-0.3, -0.1, 0.12, 0.3].map((z, i) => spike(0x3b2a1a, 0.1, 0.36, { x: 0.02, y: 1.16, z, rx: z * 1.4, rz: i % 2 ? 0.4 : -0.3 }, 5)), tube(0x2f4d29, [[0.55, 1, -0.35], [0.62, 0.98, -0.1], [0.62, 0.92, 0.12]], 0.03), ...[-0.28, -0.14, 0].map(z => tube(0x2f4d29, [[0.55, 1.07, z], [0.64, 0.98, z + 0.01], [0.66, 0.88, z]], 0.022, 4)), mouth(0.64, 0.3, 0.26, 0x2f4d29, true), tint(new THREE.BoxGeometry(0.08, 0.12, 0.1), WHITE, { x: 0.68, y: 0.3, z: 0.06 })), move: (o, p) => { o.rotation.x = Math.sin(p.t * 3) * 0.12; } },
    { g: melt([...[[0.23, 0.2], [-0.25, 0.14]].flatMap(([z, r]) => [orb(WHITE, r, { x: 0.52, y: 0.68, z }), orb(BLACK, r * 0.5, { x: 0.52 + r * 0.7, y: 0.66, z })])], true), move: (o, p) => { o.rotation.x = Math.sin(p.t * 3) * 0.12; } },
    ...SIDES.map((s): Part => ({ g: body(rod(0x8a63cf, 0.17, 0.2, 0.42, { x: 0.2, rz: -LIE }, 10), rod(0x9ccf8a, 0.13, 0.15, 0.5, { x: 0.62, rz: -LIE }, 10), orb(0x9ccf8a, 0.19, { x: 0.95 }), ...[-0.1, 0, 0.1].map(z => orb(0x9ccf8a, 0.07, { x: 1.12, z }, [1.6, 1, 1], 8))), at: [0.05, 0.02, s * 0.5], move: swing(3, 0.22, s * 1.2) })), ...cherub],
  brute: () => [
    { g: body(orb(0x9c6ade, 1, {}, [0.95, 1, 1.05], 24), orb(0xc7a7f5, 0.7, { x: 0.38, y: -0.25 }, [0.95, 0.9, 1]), ...Array.from({ length: 46 }, (_, i) => { const y = 0.95 - (i / 45) * 1.7, a = i * 2.4, r = Math.sqrt(Math.max(0.02, 1 - y * y)), x = Math.cos(a) * r; return x > 0.55 ? null : spike(i % 2 ? 0x8a58cf : 0x7a48bb, 0.13, 0.34, { x: x * 0.9, y: y * 0.95, z: Math.sin(a) * r, rz: -Math.acos(Math.max(-1, Math.min(1, y))) * Math.cos(a) - 0.25, rx: Math.acos(Math.max(-1, Math.min(1, y))) * Math.sin(a) }, 5); }).filter(x => x !== null)), move: wobble(5, 0.03) },
    { g: body(...SIDES.map(s => tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.05, 0.75, s * 0.5], [0.1, 1.15, s * 0.95], [0.2, 1.6, s * 0.85]].map(p => new THREE.Vector3(...(p as [number, number, number])))), 10, 0.13, 8), BONE)), ...SIDES.map(s => spike(BONE, 0.13, 0.34, { x: 0.2, y: 1.56, z: s * 0.86, rx: s * 0.5 })), tint(new THREE.CapsuleGeometry(0.1, 0.75, 4, 8).rotateX(LIE), 0x3b1a5e, { x: 0.88, y: 0.52 }), orb(0x3b1a5e, 0.36, { x: 0.8, y: -0.28 }, [0.6, 0.6, 1.1]), ...SIDES.map(s => spike(WHITE, 0.09, 0.26, { x: 1, y: -0.36, z: s * 0.2 }, 6))) },
    ...eyes(0.82, 0.24, 0.3, 0.2), ...SIDES.map((s): Part => ({ g: body(orb(0x8c5ad0, 0.2, { y: -0.2 }, [1, 1.7, 1]), orb(0x9c6ade, 0.33, { x: 0.12, y: -0.6 }), ...[-0.14, 0.02, 0.18].map(z => orb(0xb48ae8, 0.11, { x: 0.36, y: -0.62, z }, [1, 1, 1], 8))), at: [0.2, 0, s * 1.05], move: swing(4, 0.5, s * 1.5) })), ...wings(skinWing(0x6b3fae, 0x3b1a5e, 1.5, 1.1), [-0.4, 0.4, 0.7], 7, 0.5, 0.3)],
  bat: () => [
    { g: body(orb(0x8e5cc9, 0.72, {}, [0.9, 1, 0.95]), orb(0xc9a6f0, 0.5, { x: 0.3, y: -0.2 }, [0.9, 1, 1]), ...SIDES.flatMap(s => [spike(0x7a48b8, 0.26, 0.75, { y: 0.5, z: s * 0.36, rx: s * 0.28 }, 10), spike(0xff9ccf, 0.15, 0.5, { x: 0.12, y: 0.55, z: s * 0.37, rx: s * 0.28 }, 8), spike(WHITE, 0.06, 0.2, { x: 0.68, y: -0.14, z: s * 0.13, rx: Math.PI }, 6), tube(0x3e1f6b, [[-0.1, -0.65, s * 0.2], [0, -0.85, s * 0.2], [0.1, -0.95, s * 0.22]], 0.05)]), mouth(0.68, -0.12, 0.24, 0x2a1150)), move: (o, p) => { o.position.y = Math.sin(p.t * 9) * 0.08; } },
    ...eyes(0.58, 0.18, 0.26, 0.2), ...wings(skinWing(0x6a3aa8, 0x3e1f6b, 1.9, 1.35), [-0.05, 0.12, 0.5], 15, 0.75)],
  frog: () => [
    { g: body(orb(0x8bd448, 0.95, { y: -0.12 }, [1.05, 0.72, 1.05], 22), orb(0xf6f0bc, 0.75, { x: 0.28, y: -0.3 }, [1, 0.7, 1]), ...SIDES.map(s => orb(0x8bd448, 0.32, { x: 0.38, y: 0.5, z: s * 0.42 })), ...[[-0.3, 0.45, 0.3], [-0.5, 0.3, -0.3], [0, 0.52, -0.1]].map(([x, y, z]) => orb(0x4f9a22, 0.14, { x, y, z }, [1, 0.4, 1], 10)), tube(0x24520c, [[0.72, -0.05, -0.7], [1.02, -0.18, -0.35], [1.08, -0.22, 0], [1.02, -0.18, 0.35], [0.72, -0.05, 0.7]], 0.04)), move: wobble(2.5, 0.04) },
    ...eyes(0.55, 0.58, 0.42, 0.23), ...SIDES.map((s): Part => ({ g: body(orb(0x6cbf33, 0.42, { x: -0.2 }, [1.2, 0.7, 0.6]), tube(0x6cbf33, [[-0.5, 0, 0], [-0.75, -0.35, s * 0.15], [-0.25, -0.6, s * 0.25]], 0.12), ...[-0.18, 0, 0.18].map(z => orb(0x8bd448, 0.1, { x: 0.02, y: -0.62, z: z + s * 0.25 }, [2, 0.6, 1], 8))), at: [-0.35, -0.3, s * 0.8], move: swing(5, 0.4, s) })), { g: body(...SIDES.map(s => tube(0x6cbf33, [[0.5, -0.4, s * 0.6], [0.75, -0.7, s * 0.75], [0.95, -0.85, s * 0.72]], 0.1))) }, ...cherub],
  spider: () => [
    { g: body(orb(0xe5533d, 0.72, { x: -0.55, y: 0.12 }, [1.1, 0.95, 1], 20), orb(0xf07a60, 0.48, { x: 0.45, y: 0.05 }), ...[0, 1, 2].map(i => orb(0xffd54f, 0.17 - i * 0.03, { x: -0.35 - i * 0.32, y: 0.78 - i * i * 0.07 }, [1, 0.4, 1.3], 10)), ...SIDES.flatMap(s => [spike(0x3a0d07, 0.09, 0.3, { x: 0.85, y: -0.12, z: s * 0.13, rz: -2.7 }, 6), orb(BLACK, 0.07, { x: 0.75, y: 0.4, z: s * 0.12 }, [1, 1, 1], 8), orb(BLACK, 0.06, { x: 0.62, y: 0.46, z: s * 0.26 }, [1, 1, 1], 8)])) },
    ...eyes(0.78, 0.14, 0.2, 0.17, 0.35), ...legs(0xb8321f, 4, 1.15, 0, 0.065, 13), ...wings(featherWing(0xffffff, 0xffe0d8, 1.2), [-0.4, 0.55, 0.5], 11, 0.5, 0.4)],
  boomBug: () => [
    { g: body(orb(0xe53935, 0.85, {}, [1.05, 0.9, 1], 22), ...[[-0.1, 0.72, 0.3], [-0.5, 0.45, -0.4], [0.1, 0.6, -0.42], [-0.55, 0.4, 0.45]].map(([x, y, z]) => orb(0x7f0000, 0.17, { x, y, z }, [1, 0.5, 1], 10)), orb(0x2b2b33, 0.46, { x: 0.68, y: -0.05 }), rod(0x2b2b33, 0.16, 0.2, 0.22, { x: -0.2, y: 0.88 }, 12), ...SIDES.map(s => tube(0x2b2b33, [[0.85, 0.25, s * 0.18], [1.05, 0.6, s * 0.3], [1.2, 0.62, s * 0.35]], 0.035))), move: (o, p) => { const w = p.busy ? 0.08 * Math.max(0, Math.sin(p.t * 22)) : 0; o.scale.setScalar(1 + w); } },
    { g: body(tube(0xc9b48f, [[-0.2, 0.95, 0], [-0.25, 1.2, 0.05], [-0.42, 1.35, 0]], 0.045)) }, { g: melt([orb(0xffe082, 0.13, {}, [1, 1, 1], 10), ...[0, 1, 2, 3, 4].map(i => spike(0xffab00, 0.06, 0.3, { rx: i * 1.25, rz: i }, 4))], true), m: 'glow', at: [-0.42, 1.38, 0], move: (o, p) => { o.visible = p.busy; o.scale.setScalar(0.9 + Math.random() * 0.8); } },
    ...eyes(0.98, 0.05, 0.2, 0.16, 0.45), ...legs(0x2b2b33, 3, 0.75, -0.25, 0.06, 16), ...wings(featherWing(0xffd0c8, 0xffffff, 1.2), [-0.35, 0.5, 0.55], 14, 0.5, 0.4)],
  beetle: () => [
    { g: body(...SIDES.map(s => orb(0x3f6fd8, 0.92, { x: -0.18, y: 0.02, z: s * 0.06 }, [1.05, 0.82, 0.98], 22)), tube(0x1b2f6b, [[-1.12, 0, 0], [-0.8, 0.62, 0], [-0.15, 0.8, 0], [0.5, 0.55, 0]], 0.045), orb(0x2b4aa0, 0.6, { x: 0.62, y: 0 }, [0.8, 0.9, 1.15]),
      // Steel plates in front.
      ...[-0.42, 0, 0.42].map(z => orb(0xaebfd6, 0.38, { x: 0.86, y: 0.02, z }, [0.55, 1.1, 0.62], 12)), tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.95, 0.35, 0], [1.4, 0.55, 0], [1.6, 1.05, 0]].map(p => new THREE.Vector3(...(p as [number, number, number])))), 10, 0.12, 8), 0xd6e8ff), spike(0xd6e8ff, 0.12, 0.3, { x: 1.58, y: 1.02, rz: -0.25 })) },
    ...eyes(0.92, 0.52, 0.26, 0.17, 0.5), ...legs(0x1b2f6b, 3, 0.8, -0.3, 0.075, 9), ...wings(featherWing(0xcfe0ff, 0xffffff, 1.3), [-0.45, 0.55, 0.5], 12, 0.5, 0.45)],
  mole: () => [
    { g: body(orb(0x8d6e63, 0.88, { y: -0.08 }, [1, 1.05, 1], 22), orb(0xd7b49e, 0.6, { x: 0.36, y: -0.32 }), orb(0xa1887f, 0.36, { x: 0.78, y: 0.16 }, [1.2, 0.8, 0.9]), orb(PINK, 0.16, { x: 1.2, y: 0.2 }), tint(new THREE.SphereGeometry(0.66, 18, 8, 0, TAU, 0, LIE * 0.95), 0xffc107, { y: 0.52 }), tint(new THREE.CylinderGeometry(0.74, 0.78, 0.09, 20), 0xffa000, { x: 0.05, y: 0.52 }), rod(0x9e9e9e, 0.15, 0.17, 0.16, { x: 0.62, y: 0.78, rz: -LIE + 0.3 }, 12), ...SIDES.flatMap(s => [spike(WHITE, 0.05, 0.18, { x: 0.98, y: -0.02, z: s * 0.07, rx: Math.PI }, 5), orb(0xa1887f, 0.13, { x: 0.05, y: 0.4, z: s * 0.86 }, [0.6, 1, 0.6], 8)])) },
    { g: melt([orb(0xfff8d0, 0.14, { x: 0.72, y: 0.81 }, [0.5, 1, 1], 10)], true), m: 'glow' }, ...eyes(0.72, 0.4, 0.27, 0.13),
    ...SIDES.map((s): Part => ({ g: body(orb(0x8d6e63, 0.24, { x: 0.1 }, [1.5, 0.9, 0.9]), ...[-0.14, 0, 0.14].map(z => spike(BONE, 0.06, 0.34, { x: 0.4, z, rz: -LIE }, 5))), at: [0.35, -0.25, s * 0.78], move: swing(7, 0.6, s * 1.5) })), ...cherub],
  witch: () => [
    { g: body(turned([[0.02, -1.05], [0.78, -1.02], [0.62, -0.5], [0.4, 0.05], [0.2, 0.25]], [0x2b1b4d, 0x4a2f86, 0x5e3ea8, 0x4a2f86], 20), orb(0x8fcf6a, 0.4, { y: 0.45 }), spike(0x7dbd58, 0.1, 0.4, { x: 0.34, y: 0.44, rz: -LIE - 0.25 }), ...Array.from({ length: 7 }, (_, i) => tube(0xe07b2a, [[-0.1, 0.62, (i - 3) * 0.1], [-0.38, 0.3, (i - 3) * 0.14], [-0.42, -0.15, (i - 3) * 0.17]], 0.07, 6)), mouth(0.37, 0.27, 0.14, 0x2f4d29),
      // The hat, bent at the tip; a buckle.
      tint(new THREE.CylinderGeometry(0.72, 0.74, 0.07, 22), 0x35215f, { y: 0.74 }), tube(0x35215f, [[0, 0.75, 0], [-0.05, 1.05, 0]], 0.36), spike(0x35215f, 0.34, 0.75, { x: -0.04, y: 0.95, rz: 0.35 }, 14), tint(new THREE.TorusGeometry(0.4, 0.06, 6, 22).rotateX(LIE), 0xffb300, { y: 0.82 })) },
    ...eyes(0.32, 0.52, 0.15, 0.11), { g: body(rod(0x8a5a35, 0.055, 0.055, 2.7, { x: 0.1, y: -0.75, rz: LIE }, 8), ...Array.from({ length: 9 }, (_, i) => spike(0xd9a441, 0.07, 0.75, { x: -1.15, y: -0.75, rz: LIE + 0.2 * Math.cos(i * 0.7), rx: 0, ry: 0.22 * Math.sin(i * 0.7) }, 5))) },
    ...SIDES.map((s): Part => ({ g: body(tube(0x5e3ea8, [[0, 0, 0], [0.25, -0.25, s * 0.15], [0.5, -0.3, s * -0.05]], 0.11), orb(0x8fcf6a, 0.12, { x: 0.58, y: -0.3, z: s * -0.05 })), at: [0.05, -0.05, s * 0.32], move: (o, p) => { o.rotation.z = p.busy ? 0.9 + Math.sin(p.t * 12) * 0.3 : 0; } })), { g: melt([orb(0x9cff57, 0.26, {}, [1, 1, 1], 12)], true), m: 'glow', at: [0.75, 0.35, 0], move: (o, p) => { o.visible = p.busy; o.scale.setScalar(1 + Math.sin(p.t * 14) * 0.25); } }],
  // ── The sky's own ──
  wasp: () => [
    { g: body(loft([{ x: -1.5, y: -0.35, w: 0.03, h: 0.03 }, { x: -1.25, y: -0.28, w: 0.24, h: 0.24 }, { x: -0.95, y: -0.18, w: 0.42, h: 0.44 }, { x: -0.65, y: -0.08, w: 0.5, h: 0.52 }, { x: -0.38, y: 0, w: 0.42, h: 0.44 }, { x: -0.18, y: 0.05, w: 0.16, h: 0.16 }], x => (Math.round(x * 3.6) % 2 ? 0xffc928 : 0x24222a), 18), orb(0xe0a312, 0.42, { x: 0.12, y: 0.08 }), orb(0xffc928, 0.4, { x: 0.68, y: 0.05 }), spike(0x24222a, 0.07, 0.5, { x: -1.42, y: -0.33, rz: LIE + 0.15 }, 6), ...SIDES.flatMap(s => [tube(0x24222a, [[0.92, 0.3, s * 0.12], [1.15, 0.62, s * 0.24], [1.35, 0.58, s * 0.3]], 0.035), spike(0x24222a, 0.07, 0.24, { x: 0.98, y: -0.16, z: s * 0.1, rz: -2.2 }, 5)])), move: (o, p) => { o.rotation.z = Math.sin(p.t * 7) * 0.08; } },
    ...eyes(0.84, 0.15, 0.25, 0.2, 0.55), ...legs(0x24222a, 3, 0.5, -0.2, 0.035, 9), ...wings(s => melt([tint(new THREE.CircleGeometry(0.62, 18).rotateX(-LIE).scale(0.5, 1, 1.35), 0xdff4ff, { x: 0.12, z: s * 0.8, ry: -s * 0.25 }), tint(new THREE.CircleGeometry(0.42, 16).rotateX(-LIE).scale(0.5, 1, 1.35), 0xdff4ff, { x: -0.28, z: s * 0.6, ry: s * 0.35 })], true), [0.05, 0.42, 0.12], 46, 0.55, 0.3, 'jelly')],
  jelly: () => [
    { g: shade(turned([[0.86, -0.18], [0.98, 0], [0.9, 0.38], [0.6, 0.72], [0.02, 0.88]], [0xff9ee6, 0xff7ad9, 0xe85fd0, 0xff7ad9], 28)), m: 'jelly', move: (o, p) => { const w = Math.sin(p.t * 3.2); o.scale.set(1 + w * 0.09, 1 - w * 0.13, 1 + w * 0.09); } },
    { g: melt([orb(0xfff0a8, 0.34, { y: 0.32 }, [1, 0.8, 1]), ...[0, 1, 2, 3, 4, 5].map(i => orb(0xffe0f8, 0.1, { x: Math.cos(i * 1.05) * 0.62, y: 0.3, z: Math.sin(i * 1.05) * 0.62 }, [1, 1, 1], 8))], true), m: 'glow', move: (o, p) => { o.scale.setScalar(1 + p.wind * 0.7 + Math.sin(p.t * (4 + p.wind * 40)) * 0.07); } },
    ...eyes(0.84, 0.12, 0.3, 0.18), ...Array.from({ length: 8 }, (_, i): Part => { const a = (i / 8) * TAU + 0.2, long = i % 2 ? 1.9 : 1.35; return { g: melt([tube(i % 2 ? 0xffb8ee : 0xb58cff, [[0, 0, 0], [0.14, -long * 0.3, 0.1], [-0.1, -long * 0.65, -0.1], [0.08, -long, 0.06]], i % 2 ? 0.05 : 0.085, 14)], true), m: 'jelly', at: [Math.cos(a) * 0.55, -0.12, Math.sin(a) * 0.55], move: (o, p) => { const w = p.frozen ? 0 : Math.sin(p.t * 3.2 - 0.9 + i) * 0.22; o.rotation.set(w, p.t * 0.4, Math.cos(p.t * 2.6 + i * 2) * 0.2); } }; })],
  eye: () => [
    { g: body(orb(0xfbf6ee, 0.95, {}, [1, 1, 1], 26), ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU; const at = (b: number, k: number): [number, number, number] => [Math.cos(b) * 0.955, Math.sin(b) * Math.cos(a + k) * 0.955, Math.sin(b) * Math.sin(a + k) * 0.955]; return tube(0xe0525a, [at(2.5, 0), at(2, 0.12), at(1.6, -0.08), at(1.15, 0.1)], 0.022, 8); }), ...Array.from({ length: 5 }, (_, i) => tube(0xc7434f, [[-0.8, 0, 0], [-1.25, Math.sin(i * 1.3) * 0.2, Math.cos(i * 1.3) * 0.2], [-1.75, Math.sin(i * 1.3 + 0.5) * 0.36 - 0.1, Math.cos(i * 1.3 + 0.5) * 0.36]], 0.085, 8))) },
    { g: melt([orb(0x2fa8d8, 0.5, { x: 0.62 }, [0.72, 1, 1], 22), orb(0x0f5f8a, 0.42, { x: 0.71 }, [0.72, 1, 1], 20)], true) }, { g: melt([orb(BLACK, 0.27, { x: 0.86 }, [0.62, 1, 1])], true), move: (o, p) => { o.scale.set(1, 1 - p.wind * 0.45, 1 - p.wind * 0.45); } }, { g: melt([orb(WHITE, 0.1, { x: 0.99, y: 0.2, z: -0.16 }, [0.5, 1, 1], 8)], true) },
    { g: melt([orb(0xff2a4d, 0.3, { x: 0.9 }, [0.6, 1, 1])], true), m: 'glow', move: (o, p) => { o.visible = p.wind > 0; o.scale.setScalar(0.6 + p.wind * 0.75); } },
    // Heavy lids, that narrow as it takes aim.
    ...[1, -1].map((s): Part => ({ g: body(tint(new THREE.SphereGeometry(1.02, 24, 10, 0, TAU, 0, LIE), 0x7a4b9c).rotateZ(0), tint(new THREE.TorusGeometry(1.01, 0.06, 6, 28).rotateX(LIE), 0x5a3378)), turn: [s > 0 ? 0 : Math.PI, 0, 0], move: (o, p) => { const k = (p.t * 0.31) % 1, open = p.frozen ? 0.15 : k > 0.96 ? 0 : p.wind ? 0.42 : 0.8; o.rotation.z = open; } })),
    ...wings(skinWing(0x9a6bc4, 0x5a3378, 1.6, 1.2), [-0.35, 0.3, 0.85], 9, 0.6, 0.2)],
  gargoyle: () => [
    { g: body(loft([{ x: -0.95, w: 0.42, h: 0.36 }, { x: -0.5, w: 0.55, h: 0.46 }, { x: 0.05, w: 0.72, h: 0.5 }, { x: 0.32, w: 0.4, h: 0.34 }], () => 0x8a93a0, 12).rotateZ(LIE - 0.35).translate(-0.15, 0, 0), orb(0x9aa3b0, 0.48, { x: 0.42, y: 0.6 }, [1.05, 0.95, 0.95]), orb(0x7d8693, 0.28, { x: 0.8, y: 0.45 }, [1, 0.7, 1]), ...SIDES.flatMap(s => [tube(0x5d6673, [[0.3, 0.95, s * 0.25], [0.15, 1.35, s * 0.42], [0.42, 1.65, s * 0.4]], 0.09), spike(0x8a93a0, 0.13, 0.5, { x: 0.25, y: 0.65, z: s * 0.42, rx: s * 1.15 }, 6), spike(0x5d6673, 0.09, 0.32, { x: 0.41, y: 1.62, z: s * 0.4, rz: -0.5 }, 7), spike(BONE, 0.05, 0.18, { x: 1, y: 0.38, z: s * 0.12 }, 5), tube(0x8a93a0, [[0.1, 0.1, s * 0.6], [0.4, -0.25, s * 0.82], [0.8, -0.2, s * 0.6]], 0.14), ...[-0.1, 0.02, 0.14].map(z => spike(0x3f4650, 0.05, 0.22, { x: 0.88, y: -0.2, z: s * 0.6 + z, rz: -LIE - 0.4 }, 5)), tube(0x8a93a0, [[-0.45, -0.75, s * 0.3], [-0.2, -1.05, s * 0.45], [-0.5, -1.3, s * 0.42]], 0.15)]), tube(0x7d8693, [[-0.6, -0.8, 0], [-1.15, -0.95, 0.1], [-1.5, -0.6, 0]], 0.08), spike(0x5d6673, 0.16, 0.34, { x: -1.5, y: -0.62, rz: 0.5 }, 4), tint(new THREE.CapsuleGeometry(0.07, 0.5, 3, 6).rotateX(LIE), 0x5d6673, { x: 0.8, y: 0.86 })) },
    // Fire in its eyes and cracks, out while it is stone.
    { g: melt([...SIDES.map(s => orb(0xffa726, 0.1, { x: 0.85, y: 0.7, z: s * 0.19 }, [0.7, 0.8, 1.2], 10)), tube(0xff7043, [[0.42, 0.15, 0.1], [0.5, -0.05, -0.05], [0.4, -0.3, 0.08], [0.32, -0.5, -0.04]], 0.035)], true), m: 'glow', move: (o, p) => { o.visible = !p.shut; } },
    ...wings(skinWing(0x6f7886, 0x4b535e, 1.9, 1.5), [-0.25, 0.3, 0.45], 7, 0.65, 0.2)],
  phoenix: () => [
    { g: body(loft([{ x: -1.1, y: -0.05, w: 0.14, h: 0.12 }, { x: -0.6, y: 0, w: 0.4, h: 0.36 }, { x: 0, y: 0, w: 0.5, h: 0.48 }, { x: 0.45, y: 0.14, w: 0.36, h: 0.38 }, { x: 0.85, y: 0.45, w: 0.22, h: 0.24 }], (x, up) => (up < -0.2 ? 0xffd54f : x < -0.4 ? 0xe5391f : 0xff7a1f), 18), orb(0xff8f2e, 0.32, { x: 1, y: 0.62 }), spike(0xffca28, 0.13, 0.42, { x: 1.24, y: 0.6, rz: -LIE - 0.25 }, 8), ...[0, 1, 2, 3].map(i => spike(i % 2 ? 0xffd54f : 0xff5722, 0.09, 0.55, { x: 0.86 - i * 0.05, y: 0.8, rz: 0.5 + i * 0.32 }, 5))), move: hatched },
    ...eyes(1.16, 0.7, 0.17, 0.1, 0.5).map(q => ({ ...q, move: (o: THREE.Mesh, p: MonsterPose) => { o.visible = !p.shut; } })),
    ...wings(featherWing(0xff7a1f, 0xffd54f, 2.5, 9), [0.15, 0.2, 0.32], 7, 0.6, 0.15).map(w => ({ ...w, move: (o: THREE.Mesh, p: MonsterPose) => { w.move!(o, p); if (p.busy) o.rotation.x *= 0.25; o.visible = !p.shut; } })),
    ...[-1, 0, 1].map((k): Part => ({ g: melt([tint(wing(0xe5391f, { le: 0, te: -0.2, z: -0.1, t: 0.05 }, { le: 0, te: -0.2, z: 0.1, t: 0.05 }), 0xe5391f), tube(0xff5722, [[0, 0, 0], [-0.8, 0.05, k * 0.2], [-1.6, -0.12, k * 0.45], [-2.3, 0.05, k * 0.6]], 0.09, 16), orb(0xffd54f, 0.24, { x: -2.35, y: 0.05, z: k * 0.62 }, [1.5, 0.35, 1], 12), orb(0x2f9fd0, 0.11, { x: -2.35, y: 0.13, z: k * 0.62 }, [1.3, 0.4, 1], 10)], true), at: [-1, -0.05, 0], move: (o, p) => { o.visible = !p.shut; o.rotation.z = Math.sin(p.t * 4 + k) * 0.12; o.rotation.y = Math.sin(p.t * 3 + k * 1.3) * 0.12; } })),
    // The egg, glowing in its embers.
    { g: melt([orb(0xffb300, 0.62, {}, [0.9, 1.25, 0.9]), ...Array.from({ length: 8 }, (_, i) => orb(0xe5391f, 0.1, { x: Math.cos(i * 2.4) * 0.5, y: 0.5 - i * 0.14, z: Math.sin(i * 2.4) * 0.5 }, [1, 1, 1], 8))], true), m: 'glow', move: (o, p) => { o.visible = p.shut; o.rotation.z = Math.sin(p.t * 16) * 0.12; o.scale.setScalar(1 + Math.sin(p.t * 9) * 0.05); } }],
  dragon: () => [
    { g: body(loft([{ x: -1.3, y: 0, w: 0.2, h: 0.2 }, { x: -0.7, y: 0, w: 0.42, h: 0.42 }, { x: 0, y: 0, w: 0.55, h: 0.52 }, { x: 0.55, y: 0.12, w: 0.4, h: 0.4 }, { x: 0.95, y: 0.42, w: 0.24, h: 0.26 }, { x: 1.2, y: 0.72, w: 0.2, h: 0.22 }], (_x, up) => (up < -0.35 ? 0xf0d58a : 0x3fae5a), 18), ...Array.from({ length: 7 }, (_, i) => spike(0xf08a2e, 0.1, 0.3, { x: 0.85 - i * 0.33, y: [0.62, 0.48, 0.5, 0.52, 0.48, 0.38, 0.26][i], rz: 0.45 }, 4)), ...SIDES.flatMap(s => [tube(0x3fae5a, [[0.35, -0.3, s * 0.35], [0.55, -0.65, s * 0.5], [0.8, -0.72, s * 0.42]], 0.1), tube(0x3fae5a, [[-0.6, -0.25, s * 0.35], [-0.65, -0.7, s * 0.5], [-0.35, -0.85, s * 0.48]], 0.13), ...[0, 1, 2].map(k => spike(BONE, 0.04, 0.16, { x: 0.86, y: -0.74, z: s * 0.42 + (k - 1) * 0.08, rz: -LIE - 0.5 }, 5))])) },
    // The head, thrown back before it breathes; its jaw drops.
    { g: body(orb(0x3fae5a, 0.32, { x: 0.05 }, [1.1, 0.9, 1]), orb(0x4cc169, 0.24, { x: 0.42, y: 0.02 }, [1.5, 0.62, 0.95]), ...SIDES.flatMap(s => [tube(BONE, [[-0.05, 0.2, s * 0.17], [-0.35, 0.42, s * 0.28], [-0.62, 0.42, s * 0.3]], 0.065), orb(0x4cc169, 0.08, { x: 0.68, y: 0.13, z: s * 0.1 }, [1, 1, 1], 8), orb(0xfff176, 0.09, { x: 0.22, y: 0.2, z: s * 0.2 }), orb(BLACK, 0.05, { x: 0.29, y: 0.21, z: s * 0.22 }, [0.6, 1.4, 0.6], 8), tint(wing(0xf08a2e, { le: 0.1, te: -0.1, z: 0, t: 0.05 }, { le: -0.2, te: -0.45, z: s * 0.4, t: 0.02 }), 0xf08a2e, { x: -0.1, y: 0.05, z: s * 0.25 })]), ...[-0.12, 0.12].flatMap(z => [0.45, 0.62].map(x => spike(WHITE, 0.035, 0.13, { x, y: -0.08, z, rx: Math.PI }, 4)))), at: [1.32, 0.88, 0], move: (o, p) => { o.rotation.z = p.wind * 0.45 + Math.sin(p.t * 2) * 0.06; } },
    { g: body(orb(0x3fae5a, 0.2, { x: 0.32, y: -0.03 }, [1.6, 0.42, 0.95]), ...[-0.1, 0.1].map(z => spike(WHITE, 0.035, 0.12, { x: 0.55, y: 0, z }, 4))), at: [1.36, 0.76, 0], move: (o, p) => { o.rotation.z = -p.wind * 0.45 - 0.08; } },
    { g: melt([orb(0xffb300, 0.2), orb(0xfff3b0, 0.12, { x: 0.08 })], true), m: 'glow', at: [1.75, 0.88, 0], move: (o, p) => { o.visible = p.wind > 0; o.scale.setScalar(0.3 + p.wind * 1.4 + Math.sin(p.t * 30) * 0.1); } },
    ...wings(skinWing(0xf08a2e, 0x2f8a46, 2.7, 1.7), [0.15, 0.35, 0.35], 5.5, 0.65, 0.2),
    // Its tail, three links that sway one after another.
    ...[0, 1, 2].map((i): Part => ({ g: body(loft([{ x: -0.72, w: 0.13 - i * 0.045, h: 0.13 - i * 0.045 }, { x: 0.08, w: 0.2 - i * 0.05, h: 0.2 - i * 0.05 }], (_x, up) => (up < -0.35 ? 0xf0d58a : 0x3fae5a), 12), ...(i === 2 ? [tint(new THREE.ConeGeometry(0.24, 0.5, 4).scale(1, 1, 0.35).rotateX(LIE), 0xf08a2e, { x: -0.9, rz: LIE })] : [spike(0xf08a2e, 0.07, 0.2, { x: -0.3, y: 0.12, rz: 0.4 }, 4)])), move: (o, p) => { let x = -1.25, z = 0, a = 0; for (let k = 0; k <= i; k++) { a += Math.sin(p.t * 2.4 - k * 0.8) * 0.28; if (k < i) { x -= Math.cos(a) * 0.68; z += Math.sin(a) * 0.68; } } o.position.set(x, 0, z); o.rotation.y = a; } }))],
  serpent: () => [
    { g: body(orb(0x27b5c9, 0.62, {}, [1.1, 0.85, 0.95], 20), orb(0x3fd0e0, 0.42, { x: 0.68, y: -0.06 }, [1.3, 0.62, 1]), orb(0xf6e7b0, 0.4, { x: 0.45, y: -0.26 }, [1.6, 0.5, 0.9]), ...SIDES.flatMap(s => [tube(0xffca28, [[-0.1, 0.42, s * 0.25], [-0.45, 0.85, s * 0.42], [-0.35, 1.2, s * 0.5]], 0.07), tube(0xffca28, [[-0.38, 0.78, s * 0.4], [-0.7, 0.95, s * 0.45], [-0.95, 0.9, s * 0.5]], 0.05), orb(0x1c8a9c, 0.1, { x: 1.15, y: 0.1, z: s * 0.15 }, [1, 1, 1], 8), spike(WHITE, 0.055, 0.24, { x: 1.02, y: -0.14, z: s * 0.2, rx: Math.PI }, 5)]), ...Array.from({ length: 9 }, (_, i) => spike(i % 2 ? 0xff7043 : 0xffb74d, 0.14, 0.55, { x: -0.35, y: Math.cos((i - 4) * 0.42) * 0.42, z: Math.sin((i - 4) * 0.42) * 0.5, rz: LIE * 0.75, rx: (i - 4) * 0.32 }, 5))), move: (o, p) => { o.rotation.x = Math.sin(p.t * 2) * 0.1; } },
    ...eyes(0.5, 0.36, 0.3, 0.18, 0.5), ...SIDES.map((s): Part => ({ g: body(tube(0xffca28, [[0, 0, 0], [0.4, 0.12, s * 0.35], [0.2, -0.1, s * 0.8], [-0.45, 0, s * 1.15]], 0.035, 14)), at: [1.12, -0.05, s * 0.2], move: swing(3, 0.22, s, 'y') }))],
};
/** The Phoenix's body is hidden while it's an egg. */
function hatched(o: THREE.Mesh, p: MonsterPose) { o.visible = !p.shut; o.rotation.z = p.busy ? -0.15 : 0; }
/** One link of a Serpent, `k` from 0 (behind the head) to 1 (the tail). */
const link = (k: number) => { const r = 0.56 * (1 - k * 0.62); return body(loft([{ x: -0.95, w: r * 0.86, h: r * 0.84 }, { x: 0, w: r, h: r }, { x: 0.95, w: r * 0.96, h: r * 0.94 }], (_x, up) => (up < -0.4 ? 0xf6e7b0 : up > 0.93 ? 0x1c8a9c : 0x27b5c9), 14), spike(0xff7043, 0.16, 0.5, { y: r * 0.85, rz: 0.5 }, 4), ...(k > 0.99 ? [tint(wing(0xffb74d, { le: 0, te: -0.5, z: 0, t: 0.08 }, { le: -0.6, te: -1.4, z: 0.8, t: 0.02 }), 0xffb74d, { x: -0.8 }), tint(wing(0xffb74d, { le: 0, te: -0.5, z: 0, t: 0.08 }, { le: -0.6, te: -1.4, z: -0.8, t: 0.02 }), 0xffb74d, { x: -0.8 })] : []), ...(Math.abs(k - 0.2) < 0.06 || Math.abs(k - 0.6) < 0.06 ? SIDES.map(s => tube(0x27b5c9, [[0, -r * 0.6, s * r * 0.6], [0.2, -r * 1.5, s * r * 1.1], [0.55, -r * 1.6, s * r]], 0.12)) : [])); };

// ── Colours ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Each skin's own colours: turned round the wheel, or gold. White, black and grey stay. */
function dyed(g: THREE.BufferGeometry, kind: MonsterKind, skin: Skin): THREE.BufferGeometry {
  if (skin === 0) return g;
  const out = g.clone(), c = out.attributes.color, col = new THREE.Color(), h = { h: 0, s: 0, l: 0 }, by = turnOf(kind, skin) / 360;
  for (let i = 0; i < c.count; i++) { col.fromBufferAttribute(c, i).getHSL(h); if (skin === 'gold') { if (h.s > 0.12) col.setHSL(0.115 + (h.l - 0.5) * 0.03, 0.95, 0.14 + h.l * 0.75); } else col.setHSL((h.h + by + 1) % 1, h.s, h.l); c.setXYZ(i, col.r, col.g, col.b); }
  return out;
}
const made = new Map<string, Part[]>(), links = new Map<string, THREE.BufferGeometry[]>();
export function partsOf(kind: MonsterKind, skin: Skin = 0): Part[] { const key = `${kind}${skin}`; let p = made.get(key); if (!p) made.set(key, (p = KIND[kind]().map(x => ({ ...x, g: x.m === 'glow' && skin !== 'gold' ? x.g : dyed(x.g, kind, skin) })))); return p; }
export const MONSTER_LOOKS = Object.keys(KIND) as MonsterKind[];
/** Frees what the graphics card holds of them. */
export function freeMonsters(): void { for (const l of made.values()) for (const p of l) p.g.dispose(); for (const l of links.values()) for (const g of l) g.dispose(); made.clear(); links.clear(); }

/** Light catches their edges, so that they stand out against the city. */
const rim = (m: THREE.MeshPhongMaterial, k: number) => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat edge = 1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += (diffuseColor.rgb * 0.6 + 0.25) * pow(edge, 3.0) * ${k.toFixed(2)};`); }; m.customProgramCacheKey = () => `rim${k}`; return m; };
const ICE = new THREE.Color(0x9be7ff), STONE = new THREE.Color(0xb9bec6), PLAIN = new THREE.Color(0xffffff);

/** One of them on screen. Scale and place `root`; a Serpent's `tail` is in the world's own metres. */
export class Monster3D {
  readonly root = new THREE.Group(); readonly tail = new THREE.Group();
  private skinMat = rim(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 55, specular: 0x555560, side: THREE.DoubleSide }), 0.7);
  private jellyMat = rim(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 120, specular: 0xaaaaaa, transparent: true, opacity: 0.8, depthWrite: false }), 1.1);
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private moving: { o: THREE.Mesh; move: NonNullable<Part['move']> }[] = [];
  private stone: boolean;
  constructor(kind: MonsterKind, skin: Skin) {
    this.stone = kind === 'gargoyle';
    for (const { g, m = 'skin', at, turn, move } of partsOf(kind, skin)) {
      const o = new THREE.Mesh(g, m === 'skin' ? this.skinMat : m === 'jelly' ? this.jellyMat : this.glowMat); o.castShadow = m !== 'glow'; o.renderOrder = m === 'jelly' ? 1 : 0;
      if (at) o.position.set(...at); if (turn) o.rotation.set(...turn); if (move) this.moving.push({ o, move }); this.root.add(o);
    }
    if (kind === 'serpent') { let l = links.get(`${skin}`); if (!l) links.set(`${skin}`, (l = Array.from({ length: 11 }, (_, i) => dyed(link(i / 10), kind, skin)))); for (const g of l) { const o = new THREE.Mesh(g, this.skinMat); o.castShadow = true; this.tail.add(o); } }
  }
  pose(p: MonsterPose): void {
    for (const { o, move } of this.moving) move(o, p);
    const c = p.frozen ? ICE : p.shut && this.stone ? STONE : PLAIN, flash = Math.max(0, 1 - p.hurt / 0.16);
    for (const m of [this.skinMat, this.jellyMat]) { m.color.copy(c); m.emissive.setScalar(flash * 0.75); }
  }
  private faded = 1;
  /** Seen through (1: not at all): it stands in front of you, or it's a ghost that has vanished. */
  fade(k: number): void {
    if (k === this.faded) return; this.faded = k;
    for (const [m, own] of [[this.skinMat, 1], [this.jellyMat, 0.8], [this.glowMat, 1]] as const) { m.opacity = own * k; const see = own * k < 1; if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } }
  }
  /** A Serpent's links, each along the line to the one before. `y(i)`: how high link i is. */
  follow(head: Vec2, trail: Vec2[], y: (i: number) => number, size: number): void {
    this.tail.children.forEach((o, i) => { const q = trail[i], b = i ? trail[i - 1] : head; o.visible = !!q; if (!q) return; const dy = y(i - 1) - y(i), len = Math.hypot(b.x - q.x, b.y - q.y) || 1; o.position.set(q.x, y(i), q.y); o.rotation.order = 'YZX'; o.rotation.set(0, -Math.atan2(b.y - q.y, b.x - q.x), Math.atan2(dy, len)); o.scale.set(size * 0.62, size, size); });
  }
  dispose(): void { for (const m of [this.skinMat, this.jellyMat, this.glowMat]) m.dispose(); }
}
