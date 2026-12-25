import * as THREE from 'three';
import type { Vec2 } from '../../map/types';
import { insideRing } from '../mapStyle';
import type { Square } from './cityMesh';
import { box, melt, rod } from './shapes';

/** Bridges: roads the map marks as one, and any stretch of road over water (many maps don't say). Nothing grows or is sold there; they have railings. */
type Deck = { a: Vec2; b: Vec2; half: number; road: string; alley: boolean };
export type Rail = Vec2 & { dir: number; len: number };
const STEP = 4;

/** Whether a spot is in the water. */
export function wetIn(areas: Square['areas']): (p: Vec2) => boolean {
  const water = areas.filter(a => a.kind === 'water').map(({ ring }) => { const xs = ring.map(p => p.x), ys = ring.map(p => p.y); return { ring, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });
  return p => water.some(w => p.x > w.x0 && p.x < w.x1 && p.y > w.y0 && p.y < w.y1 && insideRing(w.ring, p));
}
/** The bridges of a square (and just around it) in short pieces. */
export function decksOf({ rect: q, roads, areas }: Pick<Square, 'rect' | 'roads' | 'areas'>): Deck[] {
  const out: Deck[] = [], wet = wetIn(areas), PAD = 20;
  for (const r of roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const p = r.pts[i], e = r.pts[i + 1], len = Math.hypot(e.x - p.x, e.y - p.y), n = Math.ceil(len / STEP), at = (k: number) => ({ x: p.x + ((e.x - p.x) * k) / n, y: p.y + ((e.y - p.y) * k) / n });
    for (let k = 0; k < n; k++) { const m = at(k + 0.5); if (m.x > q.x0 - PAD && m.x < q.x1 + PAD && m.y > q.y0 - PAD && m.y < q.y1 + PAD && (r.bridge || wet(m))) out.push({ a: at(k), b: at(k + 1), half: r.widthM / 2, road: r.id, alley: r.cls === 'alley' }); }
  }
  return out;
}
const away = (p: Vec2, a: Vec2, b: Vec2) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y); };
/** Whether a spot is on a bridge or within `pad` metres of its roadway. */
export const onDeck = (decks: Deck[], pad = 4) => (p: Vec2): boolean => decks.some(d => away(p, d.a, d.b) < d.half + pad);
/** Railings along both edges, left open where another road runs beside the bridge or joins it. */
export function railsOf(sq: Pick<Square, 'rect' | 'roads' | 'areas'>): Rail[] {
  const { x0, y0, x1, y1 } = sq.rect, out: Rail[] = [];
  for (const d of decksOf(sq)) {
    const len = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y); if (len < 0.2) continue;
    const u = { x: (d.b.x - d.a.x) / len, y: (d.b.y - d.a.y) / len }, off = d.half + (d.alley ? 0.3 : 1.9);
    for (const s of [1, -1]) {
      const p = { x: (d.a.x + d.b.x) / 2 - u.y * off * s, y: (d.a.y + d.b.y) / 2 + u.x * off * s };
      if (p.x < x0 || p.x >= x1 || p.y < y0 || p.y >= y1) continue;
      if (sq.roads.some(r => r.id !== d.road && r.pts.some((a, i) => i + 1 < r.pts.length && away(p, a, r.pts[i + 1]) < r.widthM / 2 + 0.6))) continue;
      out.push({ ...p, dir: Math.atan2(u.y, u.x), len });
    }
  }
  return out;
}

let panel: THREE.BufferGeometry | undefined;
/** One piece of railing, `STEP` long: a low concrete wall with steel rails on posts. */
const railShape = () => (panel ??= melt([box(0xb9b6ac, STEP, 0.42, 0.26, { y: 0.21 }), box(0xcfccc2, STEP, 0.06, 0.34, { y: 0.45 }), ...[0.72, 0.98].map(y => box(0x8fa0a8, STEP, 0.06, 0.06, { y })), box(0x9fb0b8, STEP, 0.07, 0.1, { y: 1.2 }), ...[-1, 1].map(x => rod(0x7f9098, 0.045, 0.045, 0.78, { x, y: 0.82 }, 8))]));
export function railings(sq: Pick<Square, 'rect' | 'roads' | 'areas'>, mat: THREE.Material): THREE.InstancedMesh | null {
  const list = railsOf(sq); if (!list.length) return null;
  const im = new THREE.InstancedMesh(railShape(), mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
  list.forEach((r, i) => im.setMatrixAt(i, m.compose(v.set(r.x, 0.05, r.y), q.setFromAxisAngle(up, -r.dir), s.set(r.len / STEP, 1, 1))));
  im.castShadow = im.receiveShadow = true; return im;
}
