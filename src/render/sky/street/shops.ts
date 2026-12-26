import * as THREE from 'three';
import type { Area, Vec2 } from '../../../map/types';
import { roadsAt } from '../avenues';
import { picture } from '../bits';
import { facing, type Square } from '../cityMesh';
import type { CityStyle } from '../cityStyle';
import { hash, heightOf, houseOf } from '../houses';
import { BAY_M, shopOf, signsOf } from '../realPlaces';
import { LIE, box, melt, rod, tint } from '../shapes';
import { PANE, WALL, WOODWORK, WOOD_SHOPS, baysOf, sprout, woodBody, woodSign } from './facades';

const orb = (c: number, r: number, p = {}) => tint(new THREE.SphereGeometry(r, 18, 14), c, p);

// ── Shopfronts with real depth: 4 m wide, the wall at z = 0, the street at +z ──────────────────────────────────
type Shop = { name: [string, string]; back: string; ink: string; frame: number; awning?: [number, number]; fill: 'shelves' | 'open' | 'glass' | 'shutter' | 'fruit' | 'flowers' };
const SHOPS: Shop[] = [
  { name: ['PHỞ BÒ', 'BISTRO'], back: '#a3231b', ink: '#ffe9b8', frame: 0x7a2a20, awning: [0xb3392c, 0xf0e6d2], fill: 'open' },
  { name: ['CÀ PHÊ', 'CAFÉ'], back: '#3b2a20', ink: '#f1d9a8', frame: 0x4a3528, awning: [0x3f5d4a, 0x3f5d4a], fill: 'glass' },
  { name: ['TẠP HÓA', 'MARKET'], back: '#1d5b3a', ink: '#ffffff', frame: 0xd9d2c0, awning: [0x2c7a4e, 0xf3efe2], fill: 'shelves' },
  { name: ['TRÁI CÂY', 'FRUIT'], back: '#d9802b', ink: '#fffbe8', frame: 0xcfc4ab, awning: [0xd98a36, 0xf5ecd8], fill: 'fruit' },
  { name: ['NHÀ THUỐC', 'PHARMACY'], back: '#eef3ee', ink: '#1c7a45', frame: 0xe6e8e4, fill: 'glass' },
  { name: ['BÁNH MÌ', 'BAKERY'], back: '#e6c56e', ink: '#5b3417', frame: 0x8a5a34, awning: [0xc79a4b, 0xf7edd6], fill: 'shelves' },
  { name: ['HOA TƯƠI', 'FLOWERS'], back: '#5a3d63', ink: '#fbe6f2', frame: 0x6b7a68, awning: [0x8a5d86, 0x8a5d86], fill: 'flowers' },
  { name: ['SỬA XE', 'GARAGE'], back: '#24486e', ink: '#f2f5f7', frame: 0x8d9498, fill: 'shutter' },
  { name: ['THỜI TRANG', 'FASHION'], back: '#22252a', ink: '#f4f1ea', frame: 0x2f3338, fill: 'glass' },
  { name: ['SÁCH', 'BOOKS'], back: '#6b2f2a', ink: '#f3dfb9', frame: 0x5a4033, awning: [0x7a3a32, 0x7a3a32], fill: 'shelves' },
];
const GOODS = [0xc9563c, 0xd9a441, 0x5d8a57, 0x4f7f9c, 0xe6dcc4, 0x9a5a7a, 0x7c6248], FRUIT = [0xd8452f, 0xe99a2c, 0xe9cf45, 0x6fa03c, 0x8a3f6a], PETAL = [0xe0567f, 0xf2c14a, 0xf4efe6, 0xc23a3a, 0x9a6fc0];
/** Everything of a shop but its sign, melted. */
function shopBody(s: Shop, k: number): THREE.BufferGeometry {
  const rr = (i: number) => hash(`shop${k}-${i}`), P: THREE.BufferGeometry[] = [], F = s.frame, D = 0.34;
  P.push(box(F, 0.26, 3.35, D, { x: -1.87, y: 1.67, z: D / 2 }), box(F, 0.26, 3.35, D, { x: 1.87, y: 1.67, z: D / 2 }), box(F, 3.5, 0.2, D, { y: 2.62, z: D / 2 }), box(0x5f5a52, 3.5, 0.14, D, { y: 0.07, z: D / 2 }), box(0x15181b, 3.5, 2.5, 0.03, { y: 1.35, z: 0.02 }));
  if (s.fill === 'shutter') { for (let i = 0; i < 22; i++) P.push(box(i % 2 ? 0x9aa3a6 : 0x838d91, 3.48, 0.115, 0.05, { y: 0.2 + i * 0.112, z: 0.1 + (i % 2) * 0.012 })); P.push(...[0, 1].map(i => tint(new THREE.TorusGeometry(0.28, 0.09, 8, 18), 0x22262a, { x: 1.2 + i * 0.12, y: 0.3 + i * 0.2, z: 0.55, rx: LIE })), box(0xb5392e, 0.5, 0.7, 0.4, { x: -1.4, y: 0.35, z: 0.6 })); }
  if (s.fill === 'glass') {
    for (const x of [-1.05, 0.55]) P.push(box(0x4a5a60, x < 0 ? 1.25 : 1.9, 1.75, 0.02, { x: x < 0 ? -1.08 : 0.76, y: 1.5, z: 0.12 }));
    P.push(box(F, 0.09, 2.4, 0.12, { x: -0.42, y: 1.3, z: 0.14 }), box(F, 0.09, 2.4, 0.12, { x: 0.02 - 0.22, y: 1.3, z: 0.14 }), box(F, 3.5, 0.5, 0.18, { y: 0.35, z: 0.12 }), box(F, 3.5, 0.08, 0.14, { y: 2.1, z: 0.14 }), box(0x6b4a34, 0.0001 + 0.16, 2.3, 0.1, { x: -0.31, y: 1.2, z: 0.12 }));
    for (let i = 0; i < 4; i++) P.push(orb(0xffdf9e, 0.1, { x: -1.2 + i * 0.8, y: 1.95, z: 0.17 }));
    for (let i = 0; i < 3; i++) P.push(tint(new THREE.CapsuleGeometry(0.13, 0.5, 4, 10), GOODS[Math.floor(rr(i) * 7)], { x: 0.15 + i * 0.6, y: 1.15, z: 0.15 }), orb(0xd9c4ab, 0.09, { x: 0.15 + i * 0.6, y: 1.62, z: 0.15 }));
  }
  if (s.fill === 'shelves' || s.fill === 'open') for (let y = 0; y < 5; y++) { P.push(box(0x7d6a52, 3.4, 0.04, 0.2, { y: 0.55 + y * 0.42, z: 0.12 })); for (let x = 0; x < 13; x++) { const h = 0.16 + rr(y * 20 + x) * 0.18; if (rr(y * 31 + x + 7) > 0.12) P.push(box(GOODS[Math.floor(rr(y * 13 + x * 3) * 7)], 0.2, h, 0.14, { x: -1.56 + x * 0.26, y: 0.57 + y * 0.42 + h / 2, z: 0.13 })); } }
  if (s.fill === 'open') { P.push(box(0xb9c0c3, 1.5, 0.95, 0.6, { x: -0.8, y: 0.48, z: 0.62 }), rod(0xcfd6d8, 0.24, 0.22, 0.42, { x: -1.1, y: 1.15, z: 0.62 }, 16), rod(0xcfd6d8, 0.2, 0.18, 0.34, { x: -0.5, y: 1.1, z: 0.62 }, 16)); }
  if (s.fill === 'open' || k === 1) for (let t = 0; t < 2; t++) { const x = 0.35 + t * 1.15, z = 1.25; P.push(box(k === 1 ? 0x6b4a34 : 0xc0392b, 0.62, 0.05, 0.62, { x, y: 0.5, z }), rod(0x8a8f92, 0.04, 0.04, 0.5, { x, y: 0.25, z }, 6), ...[[-0.5, 0], [0.5, 0], [0, 0.5]].map(([dx, dz]) => rod(k === 1 ? 0x8a6a4a : 0x2f6fb0, 0.13, 0.17, 0.3, { x: x + dx, y: 0.15, z: z + dz }, 10))); }
  if (s.fill === 'fruit' || s.fill === 'flowers') { const fl = s.fill === 'flowers'; for (let row = 0; row < 3; row++) for (let x = 0; x < 5; x++) {
    const X = -1.45 + x * 0.72, Y = 0.45 + row * 0.42, Z = 1.05 - row * 0.4, c = (fl ? PETAL : FRUIT)[(x + row * 2) % 5];
    if (fl) { P.push(rod(0x6f7f78, 0.13, 0.1, 0.34, { x: X, y: Y - 0.2, z: Z }, 10)); for (let n = 0; n < 6; n++) { const a = n * 1.05; P.push(orb(n % 3 ? c : 0x4f7f45, 0.09, { x: X + Math.cos(a) * 0.12, y: Y + 0.12 + (n % 2) * 0.08, z: Z + Math.sin(a) * 0.12 })); } }
    else { P.push(box(0xa67c4e, 0.66, 0.2, 0.42, { x: X, y: Y - 0.12, z: Z, rx: 0.32 })); for (let n = 0; n < 8; n++) P.push(tint(new THREE.IcosahedronGeometry(0.085, 1), c, { x: X - 0.24 + (n % 4) * 0.16, y: Y + 0.02, z: Z - 0.08 + Math.floor(n / 4) * 0.17 })); }
  } }
  if (s.awning) { for (let i = 0; i < 10; i++) P.push(box(s.awning[i % 2], 0.39, 0.035, 1.5, { x: -1.755 + i * 0.39, y: 2.5, z: 1.0, rx: 0.33 }), box(s.awning[i % 2], 0.39, 0.2, 0.02, { x: -1.755 + i * 0.39, y: 2.16, z: 1.7 })); P.push(...[-1.8, 1.8].map(x => rod(0x6f767a, 0.02, 0.02, 1.35, { x, y: 2.28, z: 0.95, rx: LIE - 0.12 }, 6))); }
  // Pots by the door.
  if (k % 3 !== 0) P.push(rod(0xa4593a, 0.2, 0.15, 0.36, { x: 1.72, y: 0.18, z: 0.72 }, 12), ...sprout(1.72, 0.34, 0.72, 0.75, k % 2 ? 0xe0567f : undefined));
  return melt(P.map(g => { if (!g.attributes.normal) g.computeVertexNormals(); return g; }), true);
}
const signBody = (() => { const g = new THREE.BoxGeometry(3.6, 0.62, 0.16); return g.translate(0, 3.02, 0.42); })();
/** By language: one for Vietnam, one for everywhere else. */
const shopParts: { body: THREE.BufferGeometry[]; signs: THREE.Material[][] }[] = [];
const SHOP_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.02 });
function parts(viet: boolean) {
  return (shopParts[+viet] ??= { body: SHOPS.map(shopBody), signs: SHOPS.map(s => {
    const side = new THREE.MeshStandardMaterial({ color: s.back, roughness: 0.6 }), map = picture(1024, 176, c => {
      c.fillStyle = s.back; c.fillRect(0, 0, 1024, 176); const g = c.createLinearGradient(0, 0, 0, 176); g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0.18)'); c.fillStyle = g; c.fillRect(0, 0, 1024, 176);
      c.strokeStyle = s.ink; c.globalAlpha = 0.7; c.lineWidth = 4; c.strokeRect(14, 14, 996, 148); c.globalAlpha = 1; c.fillStyle = s.ink; c.font = '700 104px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.name[viet ? 0 : 1], 512, 94, 900);
    }); map.anisotropy = 16; const front = new THREE.MeshStandardMaterial({ map, roughness: 0.55 });
    return [side, side, side, side, front, side];
  }) });
}
const woodParts: { body: THREE.BufferGeometry[]; sign: THREE.BufferGeometry; signs: THREE.Material[][] }[] = [];
function woods(viet: boolean) {
  return (woodParts[+viet] ??= { body: WOOD_SHOPS.map((s, k) => woodBody(s.fill, k)), sign: woodSign(), signs: WOOD_SHOPS.map(s => {
    const side = new THREE.MeshStandardMaterial({ color: 0x4a2a1a, roughness: 0.6 }), map = picture(1024, 226, c => { c.fillStyle = '#6e1f18'; c.fillRect(0, 0, 1024, 226); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(30,8,5,${Math.random() * 0.2})`; c.fillRect(0, Math.random() * 226, 1024, 2); } c.strokeStyle = '#d9ab4a'; c.lineWidth = 9; c.strokeRect(16, 16, 992, 194); c.fillStyle = '#edc566'; c.font = '700 128px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.name[viet ? 0 : 1], 512, 120, 880); }); map.anisotropy = 16;
    return [side, side, side, side, new THREE.MeshStandardMaterial({ map, roughness: 0.5 }), side];
  }) });
}
/** A soft dark strip for where a house meets the pavement, and a blob for under a vehicle. */
const shade = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16, map: picture(8, 128, c => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(18,14,12,0.62)'); g.addColorStop(0.35, 'rgba(18,14,12,0.26)'); g.addColorStop(1, 'rgba(18,14,12,0)'); c.fillStyle = g; c.fillRect(0, 0, 8, 128); }) });
export const blob = () => new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -18, map: picture(128, 128, c => { const g = c.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, 'rgba(10,8,8,0.7)'); g.addColorStop(0.55, 'rgba(10,8,8,0.42)'); g.addColorStop(1, 'rgba(10,8,8,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }) }), 200);

/** Real names over the doors of one block, all in one picture and one mesh. */
const SIGN_W = 384, SIGN_H = 60, ACROSS = 2;
function nameplates(list: { m: THREE.Matrix4; name: string; shop: number }[], wood: boolean): THREE.Mesh {
  const rows = Math.ceil(list.length / ACROSS), W = SIGN_W * ACROSS, H = SIGN_H * rows, pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], v = new THREE.Vector3(), [w, h, y, z] = wood ? [0.94, 0.2, 2.98, 0.465] : [1.8, 0.31, 3.02, 0.512];
  const map = picture(W, H, c => list.forEach(({ name, shop }, i) => {
    const x = (i % ACROSS) * SIGN_W, top = Math.floor(i / ACROSS) * SIGN_H, s = SHOPS[shop];
    c.fillStyle = wood ? '#6e1f18' : s.back; c.fillRect(x, top, SIGN_W, SIGN_H); c.strokeStyle = c.fillStyle = wood ? '#edc566' : s.ink; c.lineWidth = 2; c.globalAlpha = 0.7; c.strokeRect(x + 4, top + 4, SIGN_W - 8, SIGN_H - 8); c.globalAlpha = 1;
    c.font = `700 ${name.length > 18 ? 28 : 34}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name.length > 34 ? `${name.slice(0, 33)}…` : name, x + SIGN_W / 2, top + SIGN_H / 2 + 2, SIGN_W - 24);
  }));
  list.forEach(({ m }, i) => {
    const u0 = (i % ACROSS) / ACROSS, v1 = 1 - Math.floor(i / ACROSS) / rows, u1 = u0 + 1 / ACROSS, v0 = v1 - 1 / rows, n = v.set(0, 0, 1).transformDirection(m), at = pos.length / 3, N = [n.x, n.y, n.z];
    for (const [x, up, s, t] of [[-w, -h, u0, v0], [w, -h, u1, v0], [w, h, u1, v1], [-w, h, u0, v1]]) { v.set(x, y + up, z).applyMatrix4(m); pos.push(v.x, v.y, v.z); normal.push(...N); uv.push(s, t); }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  map.anisotropy = 8; const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.55 })); o.userData.own = true; return o;
}
/** Real windows and balconies up to this floor; above it, on towers, the wall's picture has them. */
const CARVED = 8;
/** Shops, ledges, cornices, air conditioners and dark corners along every wall that faces a street, in blocks that are only drawn close by. */
export function fronts(s: Square, st: CityStyle, viet: boolean, old: (p: Vec2) => boolean = () => true): { group: THREE.Group; near?: THREE.Group; x: number; y: number; idle: { x: number; y: number; dir: number; r: number }[] }[] {
  const looks = facing(s.roads), CELL = 60, blocks = new Map<string, { shops: THREE.Matrix4[][]; bays: { m: THREE.Matrix4; wall: string; accent: number }[][]; boxes: [THREE.Matrix4, number][]; dark: THREE.Matrix4[]; names: { m: THREE.Matrix4; name: string; shop: number }[]; idle: { x: number; y: number; dir: number; r: number }[]; x: number; y: number }>(), signs = signsOf(s);
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const shopsHere = st.shop !== 'wood', on = roadsAt(s.roads), road = (p: Vec2) => on(p);
  for (const a of s.buildings as Area[]) {
    if (a.low) continue;
    let area = 0; a.ring.forEach((p, i) => { const n = a.ring[(i + 1) % a.ring.length]; area += p.x * n.y - n.x * p.y; });
    const ring = area > 0 ? a.ring : [...a.ring].reverse(), mid0 = { x: ring.reduce((t, p) => t + p.x, 0) / ring.length, y: ring.reduce((t, p) => t + p.y, 0) / ring.length }, was = old(mid0), high = heightOf(a, st, was), home = houseOf(a, st, was), wall = a.paint ?? home.walls[Math.floor(hash(`${a.id}w`) * home.walls.length) % home.walls.length];
    const kinds = shopsHere ? (Math.abs(area) / 2 > 700 ? [2, 2, 2] : viet ? [[1, 0, 4], [4, 1, 2], [2, 1, 0], [0, 0, 1], [1, 4, 4]] : [[0, 1, 0], [3, 3, 1], [0, 3, 0], [3, 1, 3]])[Math.floor(hash(`${a.id}bay`) * 97) % (Math.abs(area) / 2 > 700 ? 1 : viet ? 5 : 4)] : [[0, 0, 1], [5, 5, 5], [3, 3, 1]][Math.floor(hash(`${a.id}bay`) * 3)], paint = [0x3f7468, 0x5e3a22, 0x4a6d8c, 0x7a8f6a, 0x8a4038, 0xe9e4d8][Math.floor(hash(`${a.id}sh`) * 6)], plan = kinds as number[] | number, use = (k: number) => (Array.isArray(plan) ? plan[k % plan.length] : plan);
    ring.forEach((p, i) => {
      const e = ring[(i + 1) % ring.length], len = Math.hypot(e.x - p.x, e.y - p.y); if (len < 2.6) return;
      const u = { x: (e.x - p.x) / len, y: (e.y - p.y) / len }, n = { x: u.y, y: -u.x }, mid = { x: (p.x + e.x) / 2, y: (p.y + e.y) / 2 }, street = looks(mid, n);
      // +x of a shop runs along the wall, +z out of it.
      q.setFromAxisAngle(up, Math.atan2(n.x, n.y)); const turn = q.clone(), put = (at: Vec2, o: number, y: number, sx: number, sy: number, sz: number) => new THREE.Matrix4().compose(V(at.x + n.x * o, y, at.y + n.y * o), turn, V(sx, sy, sz));
      const block = (at: Vec2) => { const k = `${Math.floor(at.x / CELL)},${Math.floor(at.y / CELL)}`; let b = blocks.get(k); if (!b) blocks.set(k, (b = { shops: (shopsHere ? SHOPS : WOOD_SHOPS).map(() => []), bays: baysOf().map(() => []), boxes: [], dark: [], names: [], idle: [], x: (Math.floor(at.x / CELL) + 0.5) * CELL, y: (Math.floor(at.y / CELL) + 0.5) * CELL })); return b; }, at = (k: number) => ({ x: p.x + u.x * k, y: p.y + u.y * k });
      for (let k = 0, N = Math.ceil(len / 20); k < N; k++) block(at(((k + 0.5) / N) * len)).dark.push(put(at(((k + 0.5) / N) * len), 0.8, 0.15, len / N, 1, 1.6));
      if (!street) return;
      const b = block(mid);
      if (shopsHere && high > 5) b.boxes.push([put(mid, 0.16, 3.46, len + 0.1, 0.16, 0.42), 0xe3dccb], [put(mid, 0.18, high - 0.1, len + 0.2, 0.26, 0.5), 0xd8d0bd]);
      if (shopsHere) for (let f = 1; f <= CARVED && 3.46 + f * 3.2 < high - 1; f++) b.boxes.push([put(mid, 0.12, 3.4 + (f * (high - 3.4)) / Math.max(1, Math.round((high - 3.4) / 3.2)), len, 0.09, 0.2), 0xdad2c0]);
      const bays = Math.max(1, Math.round(len / BAY_M)), w = len / bays;
      for (let k = 0; k < bays; k++) {
        const c = at((k + 0.5) * w), r = hash(`${a.id}${i}b${k}`), into = block(c), z = hash(`${a.id}${i}who${k}`);
        // Somebody at the shop, looking in, or in twos, talking.
        if (z < 0.34) { const d = Math.atan2(n.y, n.x), o = [1.75 + z, 0.95].find(m => { const w0 = at((k + 0.3) * w); return !road({ x: w0.x + n.x * m, y: w0.y + n.y * m }); }) ?? 0.95, q = at((k + 0.3) * w), two = z < 0.14, along = Math.atan2(u.y, u.x); if (!road({ x: q.x + n.x * o, y: q.y + n.y * o })) into.idle.push({ x: q.x + n.x * o, y: q.y + n.y * o, dir: two ? along : z < 0.24 ? d + Math.PI + z * 3 : d + z * 2, r: z }); if (two) into.idle.push({ x: q.x + n.x * o + u.x * 0.95, y: q.y + n.y * o + u.y * 0.95, dir: along + Math.PI, r: z + 0.4 }); }
        const set = into.shops, real = signs.get(`${a.id}:${i}:${k}`), front = put(c, 0, 0.05, w / 4, 1, 1), sort = real ? shopOf(real) ?? 2 : 2; set[real && shopsHere ? sort : Math.floor(r * set.length) % set.length].push(front);
        if (real) into.names.push({ m: front, name: real.name, shop: sort });
        const floors = high > 5.4 ? Math.max(1, Math.round((high - 3.4) / 3.2)) : 0, fh = (high - 3.4) / (floors || 1), carved = Math.min(floors, CARVED);
        for (let f = 0; f < carved; f++) into.bays[use(k + f * (bays > 2 ? 0 : 1))].push({ m: put(c, 0, 3.4 + f * fh, w / 4, fh / 3.2, 1), wall, accent: paint });
        if (shopsHere) for (let f = 0; f < carved; f++) if ([0, 2, 4].includes(use(k + f * (bays > 2 ? 0 : 1))) && hash(`${a.id}${i}${k}ac${f}`) < 0.3) { const y = 3.8 + f * fh, o = at((k + 0.88) * w); into.boxes.push([put(o, 0.4, y, 0.8, 0.56, 0.36), 0xe9ebe8], [put(o, 0.59, y, 0.42, 0.42, 0.02), 0x50585c], [put(o, 0.34, y - 0.33, 0.7, 0.05, 0.4), 0x6b7276]); }
      }
    });
  }
  const cube = new THREE.BoxGeometry(1, 1, 1), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), col = new THREE.Color(), P = parts(viet);
  return [...blocks.values()].map(b => {
    const group = new THREE.Group(), near = new THREE.Group(), many = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], list: THREE.Matrix4[], cast = true, into = group) => { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = cast; into.add(m); return m; }; group.add(near);
    const W = shopsHere ? null : woods(viet); b.shops.forEach((list, k) => { many(W ? W.body[k] : P.body[k], SHOP_MAT, list); many(W ? W.sign : signBody, (W ? W.signs : P.signs)[k], list); });
    b.bays.forEach((list, k) => { if (!list.length) return; const B = baysOf()[k], ms = list.map(x => x.m), wall = many(B.wall, WALL, ms, true, near)!; list.forEach((x, i) => wall.setColorAt(i, col.set(x.wall))); many(B.trim, WOODWORK, ms, true, near); many(B.glass, PANE, ms, false, near); if (B.accent) { const a = many(B.accent, WOODWORK, ms, true, near)!; list.forEach((x, i) => a.setColorAt(i, col.set(x.accent))); } });
    const m = many(cube, new THREE.MeshStandardMaterial({ roughness: 0.85 }), b.boxes.map(x => x[0])); b.boxes.forEach(([, c], i) => m!.setColorAt(i, col.set(c)));
    many(flat, shade, b.dark, false); if (b.names.length) group.add(nameplates(b.names, !shopsHere));
    return { group, near, x: b.x, y: b.y, idle: b.idle };
  });
}

/** The new walls' grain, and glass that mirrors the sky. */
export const finish = (sky: THREE.Texture) => { for (const m of [SHOP_MAT, WOODWORK]) m.envMapIntensity = 0.4; PANE.envMap = sky; PANE.envMapIntensity = 1.25; };
