import * as THREE from 'three';
import type { MapData, Vec2 } from '../../../map/types';
import { roadsAt } from '../avenues';
import { hash } from '../houses';
import { spots } from '../scenery';
import type { Garden } from './garden';
import { LIE, box, melt, rod, tint } from '../shapes';

// ── On the ground ──────────────────────────────────────────────────────────────────────────────────────────────
const disc = (r: number, y: number, c: number) => tint(new THREE.CylinderGeometry(r, r, 0.012, 28), c, { y });
const THINGS: Record<string, () => THREE.BufferGeometry> = {
  manhole: () => melt([disc(0.42, 0.108, 0x4b4d4e), disc(0.36, 0.112, 0x5d6061), ...[-2, -1, 0, 1, 2].map(i => box(0x3f4142, 0.62 - Math.abs(i) * 0.12, 0.008, 0.035, { y: 0.121, z: i * 0.12 }))], true),
  drain: () => melt([box(0x3a3c3e, 0.7, 0.01, 0.34, { y: 0.108 }), ...Array.from({ length: 8 }, (_, i) => box(0x7a7e80, 0.035, 0.014, 0.3, { x: -0.29 + i * 0.083, y: 0.113 }))], true),
  bin: () => melt([rod(0x3f6b4c, 0.27, 0.23, 0.82, { y: 0.47 }, 18), rod(0x2f5139, 0.29, 0.29, 0.07, { y: 0.9 }, 18), rod(0x1c1f20, 0.19, 0.19, 0.02, { y: 0.94 }, 18), ...[0.25, 0.65].map(y => rod(0x2f5139, 0.275, 0.265, 0.03, { y }, 18))], true),
  sign: () => melt([rod(0xa9b0b4, 0.032, 0.032, 2.6, { y: 1.3 }, 8), tint(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 28).rotateX(LIE), 0xc9262b, { y: 2.45, z: 0.04 }), tint(new THREE.CylinderGeometry(0.235, 0.235, 0.022, 28).rotateX(LIE), 0x2457a6, { y: 2.45, z: 0.045 }), box(0xc9262b, 0.44, 0.05, 0.012, { y: 2.45, z: 0.06, rz: -0.785 }), box(0x2457a6, 0.5, 0.2, 0.02, { y: 1.98, z: 0.04 }), box(0xffffff, 0.4, 0.04, 0.012, { y: 1.98, z: 0.055 })], true),
  planter: () => melt([box(0xb7b0a2, 1.3, 0.42, 0.5, { y: 0.24 }), box(0xc9c3b6, 1.38, 0.06, 0.58, { y: 0.46 }), box(0x4a3a2c, 1.2, 0.02, 0.42, { y: 0.49 })], true),
  post: () => melt([rod(0x3a4045, 0.055, 0.065, 0.85, { y: 0.45 }, 12), rod(0xd9b23a, 0.058, 0.058, 0.06, { y: 0.74 }, 12), tint(new THREE.SphereGeometry(0.07, 12, 9), 0x3a4045, { y: 0.89 })], true),
  crates: () => melt([box(0xb08a58, 0.55, 0.32, 0.4, { y: 0.22 }), box(0xa37c4c, 0.5, 0.3, 0.38, { x: 0.04, y: 0.53, ry: 0.2 }), box(0xc9b48c, 0.42, 0.34, 0.36, { x: 0.58, y: 0.23, ry: -0.3 }), ...[0.12, 0.22, 0.32].map(y => box(0x8a683f, 0.56, 0.015, 0.41, { y }))], true),
};
const fallen = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
/** Covers, drains, bins, signs, planters, posts, crates and fallen leaves along these streets, in blocks. */
export function ground(roads: MapData['roads'], mine: (p: Vec2) => boolean, solid: (p: Vec2) => boolean, garden: Garden, deck: (p: Vec2) => boolean): { group: THREE.Group; x: number; y: number }[] {
  const CELL = 60, r = (p: Vec2, k: string) => hash(`${Math.round(p.x * 10)},${Math.round(p.y * 10)}${k}`), blocks = new Map<string, { x: number; y: number; at: Record<string, { p: Vec2; dir: number }[]>; bits: { p: Vec2; r: number }[] }>(), on = roadsAt(roads);
  const block = (p: Vec2) => { const X = Math.floor(p.x / CELL), Y = Math.floor(p.y / CELL), k = `${X},${Y}`; let b = blocks.get(k); if (!b) blocks.set(k, (b = { x: (X + 0.5) * CELL, y: (Y + 0.5) * CELL, at: {}, bits: [] })); return b; };
  for (const road of roads) {
    const half = road.widthM / 2; if (road.cls === 'alley') continue; const flat = (k: string) => k === 'manhole' || k === 'drain';
    const add = (kind: string, every: number, off: number, chance: number) => { if (chance) for (const p of spots(road.pts, every, off)) if (mine(p) && r(p, kind) < chance && !solid(p) && (kind === 'drain' || !deck(p)) && (flat(kind) || !on(p))) (block(p).at[kind] ??= []).push({ p, dir: p.dir }); };
    add('manhole', 31, half * 0.45, 0.8); add('drain', 23, half - 0.25, 0.8); add('bin', 37, half + 0.55, 0.7); add('sign', 58, half + 0.45, 0.8); add('planter', 29, half + 0.75, half > 3 ? 0.55 : 0); add('post', 11, half + 0.35, half > 3 ? 0.45 : 0); add('crates', 34, half + 0.9, 0.5);
    for (const p of spots(road.pts, 1.7, half - 0.15)) if (mine(p) && !deck(p)) { const k = r(p, 'l'); if (k < 0.7) block(p).bits.push({ p: { x: p.x + (r(p, 'x') - 0.5) * 1.8, y: p.y + (r(p, 'y') - 0.5) * 1.8 }, r: k }); }
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(), bush = garden.prop('flowers')!;
  return [...blocks.values()].map(b => {
    const group = new THREE.Group(), many = (geo: THREE.BufferGeometry, how: THREE.Material, list: { p: Vec2; dir: number }[] | undefined, y = 0.02) => { if (!list) return; const im = new THREE.InstancedMesh(geo, how, list.length); list.forEach(({ p, dir }, i) => im.setMatrixAt(i, m.compose(v.set(p.x, y, p.y), q.setFromAxisAngle(up, LIE - dir), one))); im.castShadow = im.receiveShadow = true; group.add(im); };
    for (const k of Object.keys(b.at)) many((things[k] ??= THINGS[k]()), stuff, b.at[k]); many(bush[0], bush[1], b.at.planter, 0.42);
    if (b.bits.length) { const im = new THREE.InstancedMesh(leaf, fallen, b.bits.length); b.bits.forEach(({ p, r: k }, i) => { im.setMatrixAt(i, m.compose(v.set(p.x, 0.125, p.y), q.setFromAxisAngle(up, k * 90), one)); im.setColorAt(i, c.set([0xb0813a, 0x8a6a30, 0x9aa04a, 0xc05a2c, 0xd9d4c6][Math.floor(k * 977) % 5])); }); im.receiveShadow = true; group.add(im); }
    return { group, x: b.x, y: b.y };
  });
}
const things: Record<string, THREE.BufferGeometry> = {}, stuff = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }), leaf = new THREE.CircleGeometry(0.055, 5).scale(1.6, 1, 1).rotateX(-LIE);
