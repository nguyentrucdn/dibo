import { insideRing, treesIn } from '../mapStyle';
import type { Vec2 } from '../../map/types';
import { decksOf, onDeck, wetIn } from './bridges';
import { isMedian, roadsAt } from './avenues';
import type { Square } from './cityMesh';
import type { CityStyle, TreeKind } from './cityStyle';
import { hash } from './houses';
import type { Prop } from './nature';

/** Where everything stands that isn't a house: trees, bushes, lamps, poles and their wires, stalls, lanterns, boats. Always the same for one square. */
export type Tree = Vec2 & { kind: TreeKind; size: number };
export type Stand = Vec2 & { kind: Prop; dir: number; size: number; /** How high it hangs. */ up?: number; color?: number };
export type Scenery = { trees: Tree[]; stands: Stand[]; /** Ends of each hanging wire, [x, height, z] twice, and how far it sags (m). */ wires: { a: [number, number, number]; b: [number, number, number]; sag: number }[] };
type Look = { /** Not on a house. */ clear: (p: Vec2) => boolean; /** Bare ground: no house, street, water or park. */ open: (p: Vec2) => boolean; /** Fewer things, for slow devices. */ light?: boolean };

const PARASOL = [0xe5483a, 0x2f7fc4, 0xf2b632, 0x3f9a5a, 0xf07f2e, 0xf4f1e8], PAINTS = [0xc62828, 0x1e63c4, 0xf4f4f4, 0x2b2f33, 0x2e8b57, 0xd98e2b, 0x8fa3ad], SILK = [0xf03a2e, 0xffb300, 0xff7a1a, 0xe9306f, 0x8cc43c, 0x2f9fd0, 0xffd54f, 0xd32f2f];

/** Points along a street every `every` metres on both sides in turn (or on one, `side`), `off` metres out, facing across it. */
export function spots(pts: Vec2[], every: number, off: number, side?: 1 | -1): (Vec2 & { dir: number; along: Vec2 })[] {
  const out: (Vec2 & { dir: number; along: Vec2 })[] = []; let left = every / 2, s = side ?? 1;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 0.01) continue;
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }; let m = left;
    for (; m <= len; m += every) { out.push({ x: a.x + u.x * m - u.y * off * s, y: a.y + u.y * m + u.x * off * s, dir: Math.atan2(-u.x * s, u.y * s), along: u }); if (!side) s = -s as 1 | -1; }
    left = m - len;
  }
  return out;
}

export function sceneryOf(sq: Square, st: CityStyle, { clear: free, open, light }: Look): Scenery {
  // Nothing grows or stands in the water or on a bridge, but for its lamps.
  const decks = decksOf(sq), deck = onDeck(decks), road0 = onDeck(decks, 0), wet = wetIn(sq.areas), on = roadsAt(sq.roads), strips = sq.areas.filter(isMedian), strip = (p: Vec2) => strips.some(a => insideRing(a.ring, p)), clear = (p: Vec2) => free(p) && !deck(p) && !wet(p) && !on(p);
  const { x0, y0, x1, y1 } = sq.rect, mine = (p: Vec2) => p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1, out: Scenery = { trees: [], stands: [], wires: [] };
  const r = (p: Vec2, k: string) => hash(`${Math.round(p.x * 10)},${Math.round(p.y * 10)}${k}`), all = st.trees.reduce((s, t) => s + t[1], 0), pick = <T>(l: readonly T[], x: number) => l[Math.floor(x * l.length) % l.length];
  const kindAt = (p: Vec2): TreeKind => { let x = r(p, 'k') * all; for (const [k, w] of st.trees) if ((x -= w) < 0) return k; return st.trees[0][0]; };
  const slim = st.trees.map(t => t[0]).filter(k => ['areca', 'palm', 'cypress', 'pine'].includes(k)), roomy = (p: Vec2, m: number) => [[m, 0], [-m, 0], [0, m], [0, -m]].every(([x, y]) => clear({ x: p.x + x, y: p.y + y }));
  const streets = sq.roads.filter(x => x.cls !== 'alley'), add = (kind: Prop, p: Vec2, dir: number, size = 1, more: Partial<Stand> = {}) => { out.stands.push({ kind, x: p.x, y: p.y, dir, size, ...more }); };
  // Real trees, where the map knows them: moved off a roadway drawn wider than it is, and small where a house is close.
  const real = new Set<string>(), REAL_M = 30, cellsOf = (p: Vec2) => [Math.floor(p.x / REAL_M), Math.floor(p.y / REAL_M)], known = (p: Vec2) => { const [i, j] = cellsOf(p); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (real.has(`${i + a},${j + b}`)) return true; return false; };
  const palms = st.trees.map(t => t[0]).filter(k => k === 'palm' || k === 'areca'), needles = st.trees.map(t => t[0]).filter(k => k === 'pine' || k === 'fir' || k === 'stonePine' || k === 'cypress');
  const beside = (p: Vec2): Vec2 | null => { if (!on(p)) return p; for (const m of [1, 2, 3, 4]) for (let i = 0; i < 12; i++) { const q = { x: p.x + Math.cos(i * 0.5236) * m, y: p.y + Math.sin(i * 0.5236) * m }; if (!on(q, 0.3)) return q; } return null; };
  for (const t of (sq.trees ?? []).slice(0, light ? 120 : 400)) {
    const p = beside(t); if (!p || !clear(p)) continue; real.add(cellsOf(p).join());
    const kind = t.kind === 'palm' ? (palms.length ? pick(palms, r(t, 'k')) : 'palm') : t.kind === 'needle' ? (needles.length ? pick(needles, r(t, 'k')) : 'pine') : kindAt(t);
    out.trees.push({ x: Math.abs(p.x - t.x) < 0.01 ? t.x : p.x, y: p.y, kind, size: (roomy(p, 2.6) ? 0.75 : 0.5) + r(t, 's') * 0.25 });
  }
  // Parks: trees, bushes and benches.
  for (const a of sq.areas) if (a.kind === 'park') for (const p of treesIn(a.ring, a.id).filter(p => mine(p) && !deck(p) && !on(p, 1.2)).slice(0, 160)) {
    if (r(p, 'b') < 0.22) add(r(p, 'f') < 0.5 ? 'flowers' : 'bush', p, r(p, 'd') * 6, 1.2 + r(p, 's') * 0.8);
    else if (!known(p)) out.trees.push({ x: p.x, y: p.y, kind: kindAt(p), size: 0.45 + p.r * 0.22 });
    if (!isMedian(a) && r(p, 'e') < 0.12) add('bench', { x: p.x + 2.4, y: p.y + 1 }, r(p, 'd') * 6);
  }
  for (const road of streets) {
    const half = road.widthM / 2;
    for (const p of spots(road.pts, 16, half + 2.2)) {
      if (!mine(p) || !clear(p) || known(p)) continue;
      // Between houses a tree is young or slender.
      const wide = roomy(p, 2.6); if (!wide && !roomy(p, 0.9)) continue;
      const kind = wide || !slim.length ? kindAt(p) : pick(slim, r(p, 'k')); out.trees.push({ x: p.x, y: p.y, kind, size: (wide ? 0.75 : slim.length ? 0.62 : 0.5) + r(p, 's') * 0.25 });
    }
    for (const p of spots(road.pts, 26, half + 1.2)) if (mine(p) && free(p) && !on(p) && (deck(p) ? !road0(p) : !wet(p))) add('lamp', p, p.dir);
    if (st.stalls) for (const p of spots(road.pts, 31, half + 1.5)) if (mine(p) && !strip(p) && r(p, 't') < 0.5 && roomy(p, 1)) add('stall', p, r(p, 'd') * 6, 1, { color: pick(PARASOL, r(p, 'c')) });
    if (st.bikes > 0.4) for (const p of spots(road.pts, 9, half + 0.9)) if (mine(p) && !strip(p) && r(p, 'p') < st.bikes * 0.45 && roomy(p, 0.7)) for (let i = 0; i < 1 + Math.floor(r(p, 'n') * 4); i++) { const at = { x: p.x + p.along.x * i * 0.85, y: p.y + p.along.y * i * 0.85 }; if (clear(at)) add('parked', at, p.dir + 0.25, 1, { color: pick(PAINTS, r(at, 'c')) }); }
    if (st.poles) {
      const at = spots(road.pts, 32, half + 0.7, 1);
      at.forEach((p, i) => {
        if (!mine(p) || deck(p) || wet(p) || on(p) || strip(p)) return;
        add('pole', p, Math.atan2(p.along.y, p.along.x));
        const q = at[i + 1]; if (!q || light || deck(q) || wet(q) || on(q) || strip(q)) return;
        for (const [o, y] of [[-0.7, 8], [0, 8], [0.7, 8], [-0.7, 7.2], [0.7, 7.2], [0.1, 6.3], [-0.1, 6.1]]) out.wires.push({ a: [p.x - p.along.y * o, y, p.y + p.along.x * o], b: [q.x - q.along.y * o, y, q.y + q.along.x * o], sag: 0.5 + r(p, `${o}${y}`) * 0.6 });
      });
    }
    // Strings of silk lanterns from house to house across the street.
    if (st.lanterns && road.widthM < 14) for (const p of spots(road.pts, 9, 0, 1)) {
      if (!mine(p) || deck(p)) continue;
      const w = half + 1.6, n = { x: -p.along.y, y: p.along.x }, top = 5.6 + r(p, 'h') * 0.5, N = Math.max(3, Math.round(w * 0.9)), sag = 0.7;
      out.wires.push({ a: [p.x - n.x * w, top, p.y - n.y * w], b: [p.x + n.x * w, top, p.y + n.y * w], sag });
      for (let i = 0; i < N; i++) { const k = ((i + 0.5) / N) * 2 - 1, q = { x: p.x + n.x * w * k, y: p.y + n.y * w * k }; add('lantern', q, i, 0.85 + r(q, 's') * 0.4, { color: pick(SILK, r(q, 'c')), up: top - sag * (1 - k * k) - 0.45 }); }
    }
  }
  // Gardens and bare corners.
  const tries = light ? 90 : 240;
  for (let i = 0; i < tries; i++) {
    const p = { x: x0 + hash(`${sq.key}x${i}`) * (x1 - x0), y: y0 + hash(`${sq.key}y${i}`) * (y1 - y0) };
    if (!open(p) || !clear(p)) continue;
    const k = r(p, 'g'); if (k < 0.45) { if (roomy(p, 2.2) && !known(p)) out.trees.push({ ...p, kind: kindAt(p), size: 0.6 + r(p, 's') * 0.5 }); } else add(k < 0.72 ? 'bush' : 'flowers', p, k * 40, 1 + r(p, 's') * 0.9);
  }
  // On the water, well away from the shore.
  if (st.boats) for (const a of sq.areas) if (a.kind === 'water') {
    const xs = a.ring.map(p => p.x), ys = a.ring.map(p => p.y), lx = Math.max(x0, Math.min(...xs)), hx = Math.min(x1, Math.max(...xs)), ly = Math.max(y0, Math.min(...ys)), hy = Math.min(y1, Math.max(...ys)), n = Math.min(12, Math.round(((hx - lx) * (hy - ly)) / 1500));
    for (let i = 0; i < n; i++) { const p = { x: lx + hash(`${a.id}${sq.key}bx${i}`) * (hx - lx), y: ly + hash(`${a.id}${sq.key}by${i}`) * (hy - ly) }; if (!deck(p) && [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([x, y]) => insideRing(a.ring, { x: p.x + x, y: p.y + y }))) add(st.boats, p, r(p, 'd') * 6.28, 1.1); }
  }
  return out;
}
