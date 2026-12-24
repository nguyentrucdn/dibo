import * as THREE from 'three';
import type { LatLon } from '../../map/types';
import { LIGHT, type Light } from './look';
import { LIE, ball, box, melt, rod, tint, turned } from './shapes';

/**
 * What a famous city is known by, on the horizon: plain shapes in the haze, at their true bearing from where you fly but
 * never so near that you could reach them. About as many units high as they should look metres high at 700 m.
 */
export type Landmark = 'eiffel' | 'dome' | 'spires' | 'minaret' | 'mosque' | 'castle' | 'tvtower' | 'clock' | 'acropolis' | 'pagoda' | 'chedi' | 'needle' | 'palace' | 'pyramids' | 'tableMountain' | 'chateau' | 'obelisk' | 'christ' | 'sugarloaf' | 'skyline' | 'sails' | 'dragonBridge';
const STONE = 0xc9b48f, PALE = 0xe9e0cc, SLATE = 0x5a636c, GOLD = 0xe0a93a, GREEN = 0x6fa08c, ROCK = 0x7a7a62, STEEL = 0x8f9aa3, GLASS = 0x7f9fb3;
const cone = (c: number, r: number, h: number, y: number, x = 0, z = 0, n = 8) => tint(new THREE.ConeGeometry(r, h, n), c, { x, y: y + h / 2, z });
const col = (c: number, r0: number, r1: number, h: number, y: number, x = 0, z = 0, n = 10) => rod(c, r1, r0, h, { x, y: y + h / 2, z }, n);
const block = (c: number, w: number, h: number, d: number, y: number, x = 0, z = 0) => box(c, w, h, d, { x, y: y + h / 2, z });
const rnd = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
/** A rough hill to stand on. */
const hill = (r: number, h: number, c = ROCK, top = 0.35) => { const g = new THREE.CylinderGeometry(r * top, r, h, 14, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.88 + rnd(Math.round(p.getX(i)) * 3 + Math.round(p.getZ(i)) * 7) * 0.24; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } return tint(g, c, { y: h / 2 }); };
const minaret = (x: number, z: number, h: number) => [col(PALE, 2.2, 1.7, h, 0, x, z), col(STONE, 2.8, 2.8, 1.2, h * 0.68, x, z), cone(SLATE, 2, h * 0.2, h, x, z)];

const SHAPE: Record<Landmark, () => THREE.BufferGeometry[]> = {
  eiffel: () => { const C = 0x8a6b52, out: THREE.BufferGeometry[] = []; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const pts = [[21, 0], [13, 26], [7.5, 48]]; for (let i = 0; i < 2; i++) { const [a, y0] = pts[i], [b, y1] = pts[i + 1], v = new THREE.Vector3((b - a) * x, y1 - y0, (b - a) * z), g = new THREE.CylinderGeometry(i ? 1.9 : 2.8, i ? 2.8 : 4, v.length(), 4); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize())); out.push(tint(g, C, { x: ((a + b) / 2) * x, y: (y0 + y1) / 2, z: ((a + b) / 2) * z })); } } return [...out, block(C, 31, 3, 31, 25), block(C, 19, 2.6, 19, 47), col(C, 8, 1.4, 68, 49, 0, 0, 4), block(C, 5, 2.5, 5, 113), col(C, 0.7, 0.2, 14, 115)]; },
  dome: () => [block(PALE, 46, 16, 34, 0), ...Array.from({ length: 7 }, (_, i) => col(PALE, 1.4, 1.4, 14, 0, 24, i * 5 - 15, 8)), col(PALE, 13, 13, 11, 16, 0, 0, 20), tint(new THREE.SphereGeometry(13, 20, 10, 0, Math.PI * 2, 0, LIE).scale(1, 1.15, 1), 0x8fa0a3, { y: 27 }), col(PALE, 2.6, 2.4, 5, 41), cone(0x8fa0a3, 2.8, 5, 46)],
  spires: () => [block(STONE, 46, 17, 17, 0), tint(new THREE.CylinderGeometry(0.5, 12, 11, 4).rotateY(Math.PI / 4).scale(2.6, 1, 0.95), SLATE, { y: 22 }), ...[-7, 7].flatMap(z => [block(STONE, 9, 34, 9, 0, 22, z), cone(SLATE, 6.4, 30, 34, 22, z, 8), ...[[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([a, b]) => cone(SLATE, 1.3, 8, 34, 22 + a, z + b, 4))]), cone(SLATE, 2.6, 20, 26, -4)],
  minaret: () => [block(0xd9a878, 15, 46, 15, 0), block(0xe6bd92, 16.5, 2, 16.5, 44), block(0xd9a878, 7.5, 12, 7.5, 46), cone(0x7f9a86, 5, 5, 58, 0, 0, 8), ball(GOLD, 1.3, { y: 64 }), ...[12, 24, 35].map(y => block(0x8a5a40, 15.4, 4, 5, y))],
  mosque: () => [block(STONE, 52, 15, 46, 0), block(STONE, 34, 9, 34, 15), col(STONE, 13.5, 13.5, 5, 24, 0, 0, 20), tint(new THREE.SphereGeometry(14, 20, 10, 0, Math.PI * 2, 0, LIE).scale(1, 0.8, 1), 0x8f9aa0, { y: 29 }), ...[[-17, 0], [17, 0], [0, 17], [0, -17]].map(([x, z]) => tint(new THREE.SphereGeometry(9, 14, 8, 0, Math.PI * 2, 0, LIE).scale(1, 0.75, 1), 0x8f9aa0, { x, y: 17, z })), ball(GOLD, 0.9, { y: 42 }), ...[[-30, -26], [30, -26], [30, 26], [-30, 26]].flatMap(([x, z]) => minaret(x, z, 48))],
  castle: () => [hill(58, 34, ROCK, 0.7), ...Array.from({ length: 9 }, (_, i) => block(i % 2 ? 0xa3957f : 0xb5a68c, 13 + rnd(i) * 6, 11 + rnd(i + 9) * 9, 12, 32, i * 8 - 32, rnd(i + 4) * 14 - 7)), ...[-26, 4, 24].flatMap((x, i) => [col(0xa3957f, 4.5, 4.5, 24 + i * 3, 32, x, 6), cone(SLATE, 5.4, 11, 56 + i * 3, x, 6)]), block(0xb5a68c, 78, 7, 26, 29)],
  tvtower: () => [col(0xc9ced2, 5, 2.2, 78, 0), ball(0xb9c4cc, 7.5, { y: 82 }), rod(0x8f9aa3, 7.7, 7.7, 1.6, { y: 82 }, 18), col(0xc9ced2, 1.6, 1.2, 14, 88), ...[0, 1, 2, 3].map(i => col(i % 2 ? 0xffffff : 0xd8402f, 0.9 - i * 0.15, 0.8 - i * 0.15, 8, 102 + i * 8))],
  clock: () => [block(STONE, 90, 19, 20, 0, 30), ...Array.from({ length: 9 }, (_, i) => cone(STONE, 1.6, 7, 19, -8 + i * 10, 10, 4)), block(STONE, 12, 56, 12, 0, -26), block(0xd9c39a, 14, 13, 14, 52, -26), ...[[7.2, 0], [-7.2, 0]].map(([x]) => rod(0xfbf6e6, 4.8, 4.8, 0.4, { x: -26 + x, y: 58.5, rz: LIE }, 18)), ...[7.2, -7.2].map(z => rod(0xfbf6e6, 4.8, 4.8, 0.4, { x: -26, y: 58.5, z, rx: LIE }, 18)), tint(new THREE.CylinderGeometry(3, 10, 9, 4).rotateY(Math.PI / 4), SLATE, { x: -26, y: 69.5 }), cone(SLATE, 4, 16, 74, -26, 0, 4), block(STONE, 20, 44, 20, 0, 78), ...[[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([x, z]) => cone(STONE, 2.2, 10, 44, 78 + x, z, 4))],
  acropolis: () => [hill(70, 40, 0xa39a7c, 0.72), block(0xe9dcc0, 46, 3, 24, 40), ...Array.from({ length: 11 }, (_, i) => [-1, 1].map(z => col(0xf0e4c9, 1.4, 1.2, 14, 43, i * 4.2 - 21, z * 10, 8))).flat(), ...Array.from({ length: 4 }, (_, i) => [-1, 1].map(x => col(0xf0e4c9, 1.4, 1.2, 14, 43, x * 21, i * 4.6 - 7, 8))).flat(), block(0xe9dcc0, 46, 3, 24, 57), tint(new THREE.CylinderGeometry(0.1, 13.5, 7, 4).rotateY(Math.PI / 4).scale(2.4, 1, 1.2), 0xdccfb2, { y: 63 })],
  pagoda: () => [...[0, 1, 2, 3, 4].flatMap(i => { const w = 17 - i * 2.3, y = i * 11; return [block(0x9c4a34, w, 8, w, y), tint(new THREE.CylinderGeometry(w * 0.45, w * 1.18, 3.6, 4).rotateY(Math.PI / 4), 0x454d55, { y: y + 9.6 })]; }), col(GOLD, 0.8, 0.4, 15, 56)],
  chedi: () => [turned([[26, 0], [26, 5], [20, 5], [20, 10], [15, 10], [15, 16], [12, 19], [11, 27], [5, 32], [5, 36], [3, 38], [0.3, 78]], [PALE, PALE, PALE, PALE, GOLD, GOLD, GOLD, GOLD, GOLD, GOLD, GOLD], 20), ...[[-32, 0], [32, 0], [0, 32], [0, -32]].flatMap(([x, z]) => [block(PALE, 14, 13, 10, 0, x, z), tint(new THREE.CylinderGeometry(0.3, 9, 14, 4).rotateY(Math.PI / 4).scale(1.2, 1, 0.9), 0xd8702a, { x, y: 20, z })])],
  needle: () => [block(GLASS, 34, 20, 34, 0), ...Array.from({ length: 6 }, (_, i) => tint(new THREE.CylinderGeometry(14 - i * 1.1, 11.5 - i, 14, 4).rotateY(Math.PI / 4), i % 2 ? 0x86a89c : 0x7a9f98, { y: 27 + i * 14 })), col(STEEL, 4, 2.4, 9, 104), col(STEEL, 1.2, 0.3, 24, 113)],
  palace: () => [...[0, 1, 2, 3, 4].map(i => block(0xd97c60, 62 - i * 11, 9, 9, i * 9)), ...[0, 1, 2, 3, 4].flatMap(i => Array.from({ length: 9 - i * 2 }, (_, k) => tint(new THREE.SphereGeometry(2.8, 8, 5, 0, Math.PI * 2, 0, LIE), 0xf3d5c0, { x: (k - (8 - i * 2) / 2) * 6.6, y: i * 9 + 7, z: 5 }))), ball(GOLD, 1.4, { y: 47 })],
  pyramids: () => [[0, 0, 62, 74], [-78, 26, 58, 68], [-140, 60, 32, 40]].map(([x, z, h, r]) => tint(new THREE.ConeGeometry(r, h, 4).rotateY(Math.PI / 4), 0xd2ae74, { x, y: h / 2, z })),
  tableMountain: () => [tint(new THREE.CylinderGeometry(150, 235, 150, 22, 1).scale(1.5, 1, 0.5), 0x6f7c68, { y: 75 }), tint(new THREE.CylinderGeometry(143, 152, 34, 22, 1).scale(1.5, 1, 0.5), 0x8f8a7a, { y: 148 }), hill(120, 128, 0x66755f, 0.05).translate(-330, 0, 20), hill(130, 100, 0x66755f, 0.12).translate(330, 0, 30)],
  chateau: () => [hill(70, 24, 0x6f8060, 0.75), block(0xa8664c, 74, 24, 20, 22), tint(new THREE.CylinderGeometry(5, 14, 17, 4).rotateY(Math.PI / 4).scale(3.8, 1, 1), GREEN, { y: 54 }), block(0xa8664c, 22, 48, 22, 22), tint(new THREE.CylinderGeometry(7, 16, 18, 4).rotateY(Math.PI / 4), GREEN, { y: 79 }), ...[[-37, 9], [37, 9], [-37, -9], [37, -9], [-12, 12], [12, 12]].flatMap(([x, z]) => [col(0xa8664c, 5, 5, 32, 22, x, z), cone(GREEN, 6, 15, 54, x, z)])],
  obelisk: () => [tint(new THREE.CylinderGeometry(3.6, 5, 62, 4).rotateY(Math.PI / 4), PALE, { y: 31 }), tint(new THREE.ConeGeometry(3.6, 7, 4).rotateY(Math.PI / 4), PALE, { y: 65.5 })],
  christ: () => [tint(new THREE.SphereGeometry(72, 20, 14).scale(1, 2.12, 1), 0x4f6f52), tint(new THREE.SphereGeometry(80, 20, 12).scale(1.5, 1.05, 1), 0x587858, { x: 95, y: 5 }), tint(new THREE.SphereGeometry(70, 20, 12).scale(1.4, 0.8, 1), 0x587858, { x: -100 }), block(PALE, 5, 6, 5, 152), col(PALE, 3.2, 2.2, 21, 157, 0, 0, 8), box(PALE, 3, 3, 27, { y: 173 }), ball(PALE, 2.2, { y: 180 })],
  sugarloaf: () => [tint(new THREE.SphereGeometry(48, 18, 12).scale(1, 2.6, 1), 0x6b6a5c, { y: 8 }), tint(new THREE.SphereGeometry(52, 18, 10).scale(1.4, 1.15, 1), 0x5a7358, { x: -92, y: 5 })],
  skyline: () => Array.from({ length: 34 }, (_, i) => { const x = (i - 16.5) * 9.5 + rnd(i) * 7, mid = 1 - Math.abs(i - 16.5) / 19, h = 30 + mid * 62 + rnd(i + 40) * 48 * mid, w = 8 + rnd(i + 7) * 8, z = rnd(i + 80) * 60 - 30, c = [0x8fa6b5, 0xa9b4b9, 0x7f95a5, 0xb9b5a8, 0x9fb0ae][i % 5]; return [block(c, w, h, w, 0, x, z), ...(i % 4 === 0 ? [block(c, w * 0.6, h * 0.14, w * 0.6, h, x, z)] : []), ...(i % 7 === 0 ? [col(STEEL, 0.7, 0.2, 18, h, x, z, 5)] : [])]; }).flat(),
  // A tall sail of a tower beside a needle of glass.
  sails: () => [turned([[13, 0], [11, 30], [9, 30], [8.5, 70], [6, 70], [5.5, 104], [3, 104], [2.4, 130], [0.8, 130], [0.2, 162]], [GLASS, STEEL, GLASS, STEEL, GLASS, STEEL, GLASS, STEEL, STEEL], 12), ...Array.from({ length: 7 }, (_, i) => tint(new THREE.CylinderGeometry(12 - i * 1.6, 14 - i * 1.4, 9, 16, 1, false, 0, Math.PI), 0xe6ecef, { x: 64, y: 4.5 + i * 9 }))],
  dragonBridge: () => { const p: THREE.BufferGeometry[] = [block(0xc9ced2, 190, 2, 11, 9)]; for (let i = 0; i < 30; i++) { const x = i * 6.2 - 90, y = 13 + Math.abs(Math.sin((i / 30) * Math.PI * 3)) * 21; p.push(ball(GOLD, 3.6, { x, y }), ...(i % 2 ? [] : [cone(0xf0c04a, 1.3, 5, y + 2, x, 0, 4)])); } return [...p, ball(GOLD, 6.5, { x: 99, y: 25 }), cone(GOLD, 3.4, 13, 24, 106, 0, 6), cone(0xf0c04a, 1.4, 9, 30, 96, 3, 4), cone(0xf0c04a, 1.4, 9, 30, 96, -3, 4), ...[-60, -20, 20, 60].map(x => block(0xb9bec2, 5, 9, 9, 0, x))]; },
};
export const LANDMARKS = Object.keys(SHAPE) as Landmark[];
export const landmarkShape = (k: Landmark): THREE.BufferGeometry => melt(SHAPE[k]());

/** How much bigger than their shapes they stand on the horizon. */
const BIG: Partial<Record<Landmark, number>> = { eiffel: 1.35, dome: 2, spires: 1.8, minaret: 1.7, mosque: 1.6, castle: 1.4, clock: 1.4, tvtower: 1.35, acropolis: 1.2, pagoda: 1.5, chedi: 1.5, palace: 1.7, chateau: 1.4, obelisk: 1.6, dragonBridge: 1.4, pyramids: 1.5 };
/** Never nearer than this, and never drawn farther away (m). */
const NEAR_M = 480, FAR_M = 780;
export class Sights {
  readonly root = new THREE.Group();
  private at: { x: number; y: number; o: THREE.Mesh }[] = [];
  constructor(list: [Landmark, number, number][], center: LatLon, light: Light) {
    const haze = new THREE.Color(light.haze), night = light === LIGHT.night;
    for (const [kind, lat, lon] of list) {
      const geo = landmarkShape(kind), c = geo.attributes.color as THREE.BufferAttribute, p = geo.attributes.position, n = geo.attributes.normal, sun = new THREE.Vector3(...light.sunAt).normalize(), col = new THREE.Color();
      // Paler towards the foot, where the haze lies. At night some windows are lit.
      for (let i = 0; i < c.count; i++) { const up = Math.min(1, Math.max(0, p.getY(i) / 55)); col.fromBufferAttribute(c, i).multiplyScalar((night ? 0.28 : 1) * (0.62 + 0.45 * Math.max(0, n.getX(i) * sun.x + n.getY(i) * sun.y + n.getZ(i) * sun.z))).lerp(haze, 1 - up * 0.7); c.setXYZ(i, col.r, col.g, col.b); }
      const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
      if (light.lit && kind !== 'tableMountain' && kind !== 'sugarloaf') o.add(this.lamps(geo, kind));
      // Long things show their long side.
      o.scale.setScalar(BIG[kind] ?? 1.15); o.position.y = -3; this.at.push({ x: (lon - center.lon) * 111320 * Math.cos((center.lat * Math.PI) / 180), y: (center.lat - lat) * 110540, o }); this.root.add(o);
    }
  }
  /** Lights over it: spots on its faces. */
  private lamps(geo: THREE.BufferGeometry, kind: Landmark) {
    const p = geo.attributes.position, tri = p.count / 3, at: number[] = [], n = kind === 'skyline' ? 520 : 110, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const t = Math.floor(rnd(i + 0.3) * tri) * 3, u = rnd(i + 0.7), v = rnd(i + 0.9) * (1 - u); a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2); a.multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v); if (a.y > 6 && (kind !== 'christ' || a.y > 150)) at.push(a.x * 1.01, a.y, a.z * 1.01); }
    return new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), new THREE.PointsMaterial({ color: 0xffd58a, size: 2.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }));
  }
  follow(me: { x: number; y: number }): void {
    for (const { x, y, o } of this.at) { const dx = x - me.x, dy = y - me.y, m = Math.hypot(dx, dy) || 1, d = Math.max(NEAR_M, Math.min(FAR_M, m)); o.position.x = me.x + (dx / m) * d; o.position.z = me.y + (dy / m) * d; o.rotation.y = -Math.atan2(dy, dx) - LIE; }
  }
  dispose(): void { this.root.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
}
