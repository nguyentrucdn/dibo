import type { Area, Vec2 } from '../../map/types';
import type { CityStyle, HouseType, RoofKind } from './cityStyle';

/**
 * The 3D city's houses, as plain numbers (no 3D library here): how tall each one is, its walls, ground floor, roof and
 * the things on it. Metres; x east, y up, z south (the map's y). The map has only outlines, so the rest is guessed from
 * the place's style, always the same for one building.
 */
/** You fly at this height (m); no building comes near it, since the rules let you pass over everything. */
export const FLY_M = 30;
export const TALLEST_M = 19;
/** One window is this wide, one floor this high; a wall picture holds GRID × GRID of them. */
const WINDOW_M = 3.4, FLOOR_M = 3.2, SHOP_M = 3.4;
export const GRID = 4;
/** Up to this size a house gets the roof its place is known for; bigger or crooked ones are flat. */
const PEAK_MAX_M2 = 420, PEAK_M = 5, TOP_M = 22.5;
/** What can cover a roof (the first is also used for everything plain), and the kinds of ground floor. */
export const COVERS = ['tiles', 'yinyang', 'tin', 'slate'] as const;
export const GROUNDS = ['awning', 'sign', 'wood', 'house'] as const;
export type Cover = (typeof COVERS)[number];
export type Ground = (typeof GROUNDS)[number];

export type Mesh = { pos: number[]; normal: number[]; color: number[]; uv: number[]; index: number[] };
export type CityMeshes = { /** By kind of front; the last is a side wall. */ walls: Mesh[]; /** By GROUNDS. */ shops: Mesh[]; /** By COVERS. */ roofs: Mesh[]; /** Pots on balconies and terraces, and flowers climbing up the front. */ greens: Green[] };
export type Green = { x: number; y: number; z: number; size: number; kind: 'bush' | 'flowers' | 'vine' };
type RGB = [number, number, number];
type P3 = [number, number, number];

export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32; };
/** Twice the ring's signed area: positive when it runs clockwise on screen. */
export const area2 = (r: Vec2[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0);
const rgb = (hex: string, k = 1): RGB => [1, 3, 5].map(i => Math.min(1, (parseInt(hex.slice(i, i + 2), 16) / 255) * k)) as RGB;
const times = (c: RGB, k: number): RGB => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
/** A colour the map gives, toned towards what is usual there: people often tag plain “red”. */
const tagged = (hex: string | undefined, usual: RGB): RGB => (hex ? (rgb(hex).map((v, i) => v * 0.45 + usual[i] * 0.55) as RGB) : usual);
const mesh = (): Mesh => ({ pos: [], normal: [], color: [], uv: [], index: [] });
const inside = (p: Vec2, r: Vec2[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i].y > p.y !== r[j].y > p.y && p.x < ((r[j].x - r[i].x) * (p.y - r[i].y)) / (r[j].y - r[i].y) + r[i].x) c = !c; return c; };
const pickOf = <T>(list: readonly T[], r: number) => list[Math.floor(r * list.length) % list.length];
function weighted<T>(list: readonly T[], weight: (t: T) => number, r: number): T { let x = r * list.reduce((s, t) => s + weight(t), 0); for (const t of list) if ((x -= weight(t)) < 0) return t; return list[0]; }

type House = CityStyle & Partial<HouseType>;
/** Which of the place's kinds of house this is. `old`: it stands in the old town (if the place has one). */
export function houseOf(a: Area, st: CityStyle, old = true): House {
  const m2 = Math.abs(area2(a.ring)) / 2, fit = (st.houses ?? []).filter(t => m2 >= (t.min ?? 0) && m2 <= (t.max ?? Infinity) && (!t.where || (t.where === 'old') === old));
  return fit.length ? { ...st, ...weighted(fit, t => t.share, hash(`${a.id}k`)) } : st;
}
/** As many floors as houses there have, more on a big footprint. */
export function heightOf(a: Area, st: CityStyle, old = true): number {
  if (a.low) return 1.1;
  const m2 = Math.abs(area2(a.ring)) / 2, [lo, hi] = houseOf(a, st, old).floors;
  if (m2 < 14) return 3.2;
  const most = st.tallest ?? TALLEST_M, near = hash(`${a.id}h`) * 2.5;
  if (a.tallM) {
    // The map's height is that of the whole house; a sloping roof takes the top of it.
    const { kinds } = houseOf(a, st, old), all = kinds.reduce((s, k) => s + k[1], 0), peak = m2 < PEAK_MAX_M2 && (a.roof ? a.roof !== 'flat' : (kinds.find(k => k[0] === 'flat')?.[1] ?? 0) < all / 2);
    return Math.max(3.2, Math.min(most - (st.tallest ? 0 : near), a.tallM - (peak ? Math.min(3.5, a.tallM * 0.3) : 0)));
  }
  if (a.floors) return Math.min(most - near, SHOP_M + (a.floors - 1) * FLOOR_M + hash(`${a.id}h`) * 0.6);
  const floors = lo + Math.floor(hash(a.id) * (hi - lo + 1)) + (m2 > 350 ? 1 : 0);
  return Math.min(most, SHOP_M + floors * FLOOR_M + hash(`${a.id}h`) * 1.2);
}

// ── Pieces ──────────────────────────────────────────────────────────────────────────────────────────────────────

const PLAIN: [number, number, number, number] = [0, 0, 0, 0];
/** An upright piece of wall from p to q, y0 up to y1 (at q: from `b2` to `y2`), `low` colour at its foot. `uv`: from (u0, v0), u wide and v high. */
function wallPiece(m: Mesh, p: Vec2, q: Vec2, y0: number, y1: number, low: RGB, high: RGB, uv = PLAIN, y2 = y1, b2 = y0) {
  const n = m.pos.length / 3, len = Math.hypot(q.x - p.x, q.y - p.y);
  if (len < 0.01) return;
  const nx = (q.y - p.y) / len, nz = -(q.x - p.x) / len;
  m.pos.push(p.x, y0, p.y, q.x, b2, q.y, q.x, y2, q.y, p.x, y1, p.y);
  for (let k = 0; k < 4; k++) { m.normal.push(nx, 0, nz); m.color.push(...(k < 2 ? low : high)); }
  m.uv.push(uv[0], uv[1], uv[0] + uv[2], uv[1], uv[0] + uv[2], uv[1] + (uv[3] * (y2 - y0)) / (y1 - y0 || 1), uv[0], uv[1] + uv[3]);
  m.index.push(n, n + 2, n + 1, n, n + 3, n + 2);
}
/** A level or sloping face (points in order, `normal` pointing up), with tiles running down it across `along`. */
function slope(m: Mesh, pts: P3[], normal: RGB, c: RGB, along: Vec2 | null) {
  const n = m.pos.length / 3;
  for (const p of pts) {
    m.pos.push(...p); m.normal.push(...normal); m.color.push(...c);
    if (!along) { m.uv.push(0, 0); continue; }
    const u = p[0] * along.x + p[2] * along.y, v = -p[0] * along.y + p[2] * along.x; m.uv.push(u / 2.4 + 0.5, (v * (normal[1] > 0.1 ? 1 / normal[1] : 1)) / 2.4);
  }
  for (let k = 1; k + 1 < pts.length; k++) {
    const [A, B, C] = [pts[0], pts[k], pts[k + 1]], ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    if (Math.abs(ny) > 1e-7) m.index.push(n, n + (ny > 0 ? k : k + 1), n + (ny > 0 ? k + 1 : k));
  }
}
/** A block on `ring` (clockwise) from y to y + h: its sides and top. */
function block(m: Mesh, ring: Vec2[], y: number, h: number, c: RGB) {
  ring.forEach((p, i) => wallPiece(m, p, ring[(i + 1) % ring.length], y, y + h, times(c, 0.82), c));
  slope(m, ring.map(p => [p.x, y + h, p.y]), [0, 1, 0], times(c, 1.1), null);
}
const squareAt = (at: Vec2, w: number): Vec2[] => { const r = w / 2; return [{ x: at.x - r, y: at.y - r }, { x: at.x + r, y: at.y - r }, { x: at.x + r, y: at.y + r }, { x: at.x - r, y: at.y + r }]; };
const boxOn = (m: Mesh, at: Vec2, y: number, w: number, h: number, c: RGB) => block(m, squareAt(at, w), y, h, c);
type Edge = { p: Vec2; q: Vec2; len: number; /** Along it, and straight out of the house. */ u: Vec2; n: Vec2; front: boolean };
/** Something sticking out of a wall: from `a` to `b` metres along it, `out` metres deep. */
const ledge = (m: Mesh, e: Edge, a: number, b: number, from: number, out: number, y: number, h: number, c: RGB) => {
  const at = (s: number, o: number) => ({ x: e.p.x + e.u.x * s + e.n.x * o, y: e.p.y + e.u.y * s + e.n.y * o });
  block(m, [at(a, out), at(b, out), at(b, from), at(a, from)], y, h, c);
};
/** A water tank: a shiny drum lying on its stand. */
function tank(m: Mesh, at: Vec2, y: number, u: Vec2, c: RGB) {
  const R = 0.62, L = 0.95, v = { x: -u.y, y: u.x }, N = 8;
  boxOn(m, at, y, 0.9, 0.7, [0.42, 0.44, 0.46]);
  const pt = (k: number, s: number): P3 => { const a = (k / N) * Math.PI * 2, o = Math.cos(a) * R; return [at.x + u.x * s * L + v.x * o, y + 0.7 + R + Math.sin(a) * R, at.y + u.y * s * L + v.y * o]; };
  for (let k = 0; k < N / 2; k++) { const a = ((k + 0.5) / N) * Math.PI * 2, o = Math.cos(a); slope(m, [pt(k, -1), pt(k, 1), pt(k + 1, 1), pt(k + 1, -1)], [v.x * o, Math.sin(a), v.y * o], times(c, 0.85 + Math.sin(a) * 0.25), null); }
}
/** The part of a (convex) shape where `f` ≥ 0. */
function clip(ring: Vec2[], f: (p: Vec2) => number): Vec2[] {
  const out: Vec2[] = [];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], a = f(p), b = f(q); if (a >= 0) out.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); } });
  return out;
}
/** A convex shape, `by` metres bigger all round. */
const grown = (edges: Edge[], by: number): Vec2[] => edges.map((e, i) => { const b = edges[(i + edges.length - 1) % edges.length].n, k = by / Math.max(0.35, 1 + b.x * e.n.x + b.y * e.n.y); return { x: e.p.x + (b.x + e.n.x) * k, y: e.p.y + (b.y + e.n.y) * k }; });

/** Whether a wall (its middle, and the way it faces) looks onto a street: that's where shops, balconies and signs go. */
export type Street = (mid: Vec2, n: Vec2) => boolean;
export type Around = { street?: Street; /** Whether a spot is in the old town. */ old?: (p: Vec2) => boolean };

const CAP: RGB = [0.95, 0.92, 0.86];

/** Many houses in a few meshes, the way they look in `st`. `triangulate`: a ring's triangles, as corner numbers. */
export function buildingMeshes(list: Area[], triangulate: (ring: Vec2[]) => number[][], st: CityStyle, around: Around = {}): CityMeshes {
  const walls = Array.from({ length: st.faces.length + 1 }, mesh), shops = GROUNDS.map(mesh), roofs = COVERS.map(mesh), plain = roofs[0], blank = walls[st.faces.length], greens: Green[] = [];
  for (const a of list) {
    // Always the same way round, so that every wall faces out; no corner twice.
    const turned = area2(a.ring) > 0 ? a.ring : [...a.ring].reverse(), ring = turned.filter((p, i) => { const q = turned[(i + 1) % turned.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 0.05; });
    if (ring.length < 3) continue;
    const r = (k: string) => hash(a.id + k), m2 = area2(ring) / 2, mid = { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length };
    const old = around.old?.(mid) ?? true, t = houseOf(a, st, old), h = heightOf(a, st, old), base = r('w'), wall = times(tagged(a.paint, rgb(pickOf(t.walls, base))), 0.98 + r('v') * 0.1), tiles = times(tagged(a.roofPaint, rgb(pickOf(t.roofs, r('t')))), 0.94 + base * 0.12);
    const storeys = h > SHOP_M + 2, y0 = storeys ? SHOP_M : 0, floors = Math.max(1, Math.round((h - y0) / FLOOR_M)), cover = roofs[COVERS.indexOf(t.cover ?? 'tiles')];
    // Where in the picture it starts, so that not every house has its lights on in the same rooms.
    const du = Math.floor(base * 97) % GRID, dv = Math.floor(base * 389) % GRID, face = walls[t.face ? pickOf(t.face, r('s')) : Math.floor(r('s') * st.faces.length)];
    const edges: Edge[] = ring.map((p, i) => { const q = ring[(i + 1) % ring.length], len = Math.hypot(q.x - p.x, q.y - p.y), u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len }, n = { x: u.y, y: -u.x }; return { p, q, len, u, n, front: len > 1.5 && !!around.street?.({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, n) }; });
    const longest = edges.reduce((b, e) => (e.len > b.len ? e : b)), main = edges.filter(e => e.front).reduce<Edge | null>((b, e) => (!b || e.len > b.len ? e : b), null);
    const sells = shops[GROUNDS.indexOf(r('b') < (t.shops ?? 0.6) ? t.shop ?? 'awning' : 'house')], home = shops[3];
    /** Side walls of houses in a row have no windows. */
    const bare = (e: Edge) => !!t.row && !!main && !e.front && Math.abs(e.n.x * main.n.x + e.n.y * main.n.y) < 0.6;
    const put = (e: Edge, p: Vec2, q: Vec2, i: number, yp: number, yq: number) => {
      const u = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / WINDOW_M)) / GRID, low = times(wall, storeys ? 0.9 : 0.75), high = times(wall, 1.05);
      if (bare(e)) { wallPiece(blank, p, q, 0, yp, times(wall, 0.72), times(wall, 0.98), [du / GRID, 0, u, yp / FLOOR_M / GRID], yq); return; }
      if (storeys) wallPiece(e.front ? sells : home, p, q, 0, SHOP_M, times(wall, 0.8), times(wall, 0.98), [(du + i) / GRID, 0, u, 1]);
      wallPiece(!storeys && e.front && t.shop === 'wood' ? shops[2] : face, p, q, y0, yp, low, high, [(du + i) / GRID, storeys ? dv / GRID : 0, u, !storeys && e.front && t.shop === 'wood' ? (yp - y0) / SHOP_M : (floors / GRID) * ((yp - y0) / (h - y0))], yq);
    };
    // What stands out from the front: a little tiled roof over the ground floor, balconies, a sign, a stone foot.
    for (const e of edges) {
      if (t.stone && storeys) { const o = (p: Vec2) => ({ x: p.x + e.n.x * 0.08, y: p.y + e.n.y * 0.08 }); wallPiece(plain, o(e.p), o(e.q), 0, 1, [0.42, 0.38, 0.34], [0.6, 0.55, 0.49]); }
      if (!e.front || !storeys) continue;
      if (t.porch) {
        const D = 1.25, drop = 0.6, k = Math.hypot(D, drop), y = SHOP_M + 0.35, at = (p: Vec2, o: number) => ({ x: p.x + e.n.x * o, y: p.y + e.n.y * o }), A = at(e.p, D), B = at(e.q, D);
        slope(cover, [[e.p.x, y, e.p.y], [e.q.x, y, e.q.y], [B.x, y - drop, B.y], [A.x, y - drop, A.y]], [(e.n.x * drop) / k, D / k, (e.n.y * drop) / k], tiles, e.u); wallPiece(plain, A, B, y - drop - 0.16, y - drop, times(tiles, 0.6), times(tiles, 0.75));
      }
      if (t.balconies && e.len > 2.6 && r('c') < t.balconies) for (let f = 0; f < floors; f++) {
        const y = SHOP_M + f * FLOOR_M + 0.05, b = e.len - 0.35; if (y + 2 > h) break;
        ledge(plain, e, 0.35, b, 0, 0.95, y, 0.16, times(CAP, 0.94)); ledge(plain, e, 0.35, b, 0.86, 0.95, y + 0.16, 0.8, r('d') < 0.45 ? times(wall, 1.05) : r('d') < 0.75 ? [0.3, 0.33, 0.36] : [0.66, 0.78, 0.82]);
        // Potted plants along the rail.
        if (r(`p${f}`) < 0.5) for (let x = 0.7 + r(`q${f}`); x < b - 0.6; x += 1.3) greens.push({ x: e.p.x + e.u.x * x + e.n.x * 0.75, y: y + 0.65, z: e.p.y + e.u.y * x + e.n.y * 0.75, size: 0.6, kind: r(`g${f}${Math.floor(x)}`) < 0.5 ? 'bush' : 'flowers' });
      }
      if (t.shop === 'sign' && sells !== home && e.len > 3 && r('e') < 0.6) ledge(plain, e, e.len * 0.12, e.len * 0.12 + 0.16, 0.1, 1.05, SHOP_M + 0.3, 1.9, rgb(pickOf(st.awnings, r('f'))));
      // Bougainvillea over the front.
      if (t.vines && r('y') < t.vines) for (let k = 0; k < 4; k++) { const s = e.len * (0.08 + r('z') * 0.6) + k * 0.55, y = SHOP_M + 0.1 + r(`u${k}`) * 0.8; if (s + 0.5 < e.len) greens.push({ x: e.p.x + e.u.x * s + e.n.x * 0.6, y, z: e.p.y + e.u.y * s + e.n.y * 0.6, size: 1 + r(`o${k}`) * 0.6, kind: 'vine' }); }
    }
    const convex = edges.every((e, i) => { const o = edges[(i + 1) % edges.length]; return e.u.x * o.u.y - e.u.y * o.u.x > -0.04; });
    const kind: RoofKind = !a.low && convex && ring.length <= 9 && m2 >= 14 && m2 < PEAK_MAX_M2 ? (a.roof && !(a.roof === 'gable' && t.kinds.some(([k]) => k === 'stepped' || k === 'rows')) ? a.roof : weighted(t.kinds, k => k[1], r('r'))[0]) : 'flat';

    if (kind === 'gable' || kind === 'stepped' || kind === 'rows') {
      // Ridges along the longest side; or (`rows`) along the street, one roof behind the other all the way back.
      const u = kind === 'rows' ? main?.u ?? { x: -longest.u.y, y: longest.u.x } : longest.u, off = (p: Vec2) => -p.x * u.y + p.y * u.x, all = ring.map(off), lo = Math.min(...all), hi = Math.max(...all);
      const n = kind === 'rows' ? Math.max(1, Math.round((hi - lo) / 7.5)) : 1, half = (hi - lo) / n / 2, rise = Math.min(PEAK_M, Math.max(st.tallest ? PEAK_M : 0, TOP_M - h), half * t.pitch), eave = kind === 'stepped' ? 0 : Math.min(t.eave ?? 0.4, half * 0.4);
      /** Height above the wall's top; past the edge it goes on down. */
      const lift = (x: number) => { const k = (x - lo) / half; return rise * (k < 0 ? k : k > 2 * n ? 2 * n - k : 1 - Math.abs((k % 2) - 1)); };
      const cuts = (p: Vec2, q: Vec2): Vec2[] => { const A = off(p), B = off(q), at: number[] = [0]; for (let k = 1; k < 2 * n; k++) { const s = (lo + half * k - A) / (B - A); if (s > 0.01 && s < 0.99) at.push(s); } return [...at.sort((x, y) => x - y), 1].map(s => ({ x: p.x + (q.x - p.x) * s, y: p.y + (q.y - p.y) * s })); };
      const ends: [Vec2, Vec2, Vec2][] = [];
      edges.forEach((e, i) => { const c = cuts(e.p, e.q); if (n === 1 && c.length === 3) ends.push([c[0], c[1], c[2]]); for (let k = 0; k + 1 < c.length; k++) put(e, c[k], c[k + 1], i, h + lift(off(c[k])), h + lift(off(c[k + 1]))); });
      const big = grown(edges, eave), k0 = Math.hypot(rise, half);
      for (let j = 0; j < 2 * n; j++) {
        let part = big; if (j > 0) part = clip(part, p => off(p) - (lo + half * j)); if (j < 2 * n - 1) part = clip(part, p => lo + half * (j + 1) - off(p));
        const s = j % 2 ? -1 : 1;
        if (part.length >= 3) slope(cover, part.map(p => [p.x, h + lift(off(p)) + 0.12, p.y]), [(u.y * s * rise) / k0, half / k0, (-u.x * s * rise) / k0], times(tiles, s > 0 ? 1 : 0.92), u);
      }
      if (eave) big.forEach((p, i) => { const c = cuts(p, big[(i + 1) % big.length]); for (let k = 0; k + 1 < c.length; k++) { const A = h + lift(off(c[k])) + 0.12, B = h + lift(off(c[k + 1])) + 0.12; wallPiece(plain, c[k], c[k + 1], A - 0.18, A, times(tiles, 0.55), times(tiles, 0.8), PLAIN, B, B - 0.18); } });
      if (kind !== 'stepped') for (let j = 0; j < n; j++) {
        // A cap along each ridge.
        const c = lo + half * (2 * j + 1), on = clip(clip(big, p => off(p) - c + 0.14), p => c + 0.14 - off(p)); if (on.length < 3) continue;
        const s = on.map(p => p.x * u.x + p.y * u.y), at = (x: number, o: number) => ({ x: u.x * x - u.y * (c + o), y: u.y * x + u.x * (c + o) }), A = Math.min(...s), B = Math.max(...s);
        block(plain, [at(A, -0.14), at(B, -0.14), at(B, 0.14), at(A, 0.14)], h + rise, 0.3, t.ridge ? rgb(t.ridge) : times(tiles, 0.82));
      }
      if (kind === 'stepped') for (const [p, c, q] of ends) {
        // The stairs of a canal house's front, standing proud of the roof, with white caps.
        const w = Math.hypot(q.x - p.x, q.y - p.y), o = { x: (q.y - p.y) / w, y: -(q.x - p.x) / w }, at = (m: number, d: number) => { const A = m < 0 ? p : q, z = Math.abs(m); return { x: c.x + (A.x - c.x) * z + o.x * d, y: c.y + (A.y - c.y) * z + o.y * d }; }, N = 4;
        for (let i = 0; i < N; i++) {
          const z = 1 - i / N, bottom = h + (rise * i) / N - 0.4, top = h + (rise * (i + 1)) / N + 0.55;
          wallPiece(plain, at(-z, 0.12), at(z, 0.12), bottom, top, times(wall, 0.95), times(wall, 1.05)); wallPiece(plain, at(z, -0.25), at(-z, -0.25), bottom, top, wall, wall);
          wallPiece(plain, at(-z, 0.2), at(z, 0.2), top - 0.25, top, times(CAP, 0.97), CAP);
        }
      }
      if (t.chimney && base > 0.35 && half > 1.6) { const e = ends[0]?.[1] ?? mid; boxOn(plain, { x: e.x + (mid.x - e.x) * 0.45, y: e.y + (mid.y - e.y) * 0.45 }, h + rise * 0.6, 1, rise * 0.4 + 1.3, rgb(t.chimney)); }
      continue;
    }
    if (kind === 'hip' || kind === 'mansard') {
      edges.forEach((e, i) => put(e, e.p, e.q, i, h, h));
      // One slope up from each wall: to a ridge (or a point on a square house), or (a mansard) steeply to a smaller roof with a flat top.
      const u = longest.u, along = (p: Vec2) => (p.x - mid.x) * u.x + (p.y - mid.y) * u.y, L = Math.max(...ring.map(p => Math.abs(along(p)))), W = Math.max(...ring.map(p => Math.abs(-(p.x - mid.x) * u.y + (p.y - mid.y) * u.x))), span = Math.sqrt(m2), man = kind === 'mansard', k = 1 - Math.min(0.3, 2.4 / span), E = Math.max(0, L - W);
      const rise = man ? 2.7 : Math.min(PEAK_M, Math.max(st.tallest ? PEAK_M : 0, TOP_M - h), W * t.pitch), eave = man ? 0 : Math.min(t.eave ?? 0.4, W * 0.4), foot = grown(edges, eave), y = h - (eave * rise) / (W || 1) + 0.1, top = h + rise;
      const up = ring.map(p => { if (man) return { x: mid.x + (p.x - mid.x) * k, y: mid.y + (p.y - mid.y) * k }; const s = Math.max(-E, Math.min(E, along(p))); return { x: mid.x + u.x * s, y: mid.y + u.y * s }; });
      edges.forEach((e, i) => {
        const j = (i + 1) % edges.length, p = foot[i], q = foot[j], out = Math.max(0.1, Math.abs(e.u.x * (up[i].y - p.y) - e.u.y * (up[i].x - p.x))), l = Math.hypot(out, top - y);
        const pts: P3[] = [[p.x, y, p.y], [q.x, y, q.y], [up[j].x, top, up[j].y]]; if (Math.hypot(up[i].x - up[j].x, up[i].y - up[j].y) > 0.05) pts.push([up[i].x, top, up[i].y]);
        slope(cover, pts, [(e.n.x * (top - y)) / l, out / l, (e.n.y * (top - y)) / l], times(tiles, 0.92 + (i % 2) * 0.1), e.u);
        if (eave) wallPiece(plain, p, q, y - 0.18, y, times(tiles, 0.55), times(tiles, 0.8));
        // Dormer windows in the mansard.
        if (man && e.len > 4) for (let m = 1.8; m < e.len - 1.4; m += 3.4) boxOn(plain, { x: e.p.x + e.u.x * m - e.n.x * 0.75, y: e.p.y + e.u.y * m - e.n.y * 0.75 }, h + 0.3, 1.2, 1.6, [0.86, 0.85, 0.8]);
      });
      if (man) slope(cover, up.map(p => [p.x, top, p.y]), [0, 1, 0], times(tiles, 1.1), { x: 1, y: 0 });
      else if (E > 0.4) { const at = (s: number, o: number) => ({ x: mid.x + u.x * s - u.y * o, y: mid.y + u.y * s + u.x * o }); block(plain, [at(-E, -0.14), at(E, -0.14), at(E, 0.14), at(-E, 0.14)], top - 0.1, 0.28, t.ridge ? rgb(t.ridge) : times(tiles, 0.82)); }
      if (t.chimney && base > 0.4 && m2 > 40) boxOn(plain, { x: mid.x + (ring[0].x - mid.x) * 0.45, y: mid.y + (ring[0].y - mid.y) * 0.45 }, h + (man ? 2.6 : 0.2), 1.1, man ? 1.6 : (top - h) * 0.7 + 1.4, rgb(t.chimney));
      continue;
    }

    if (t.attic && a.roof !== 'flat' && m2 > 60 && (!convex || m2 >= PEAK_MAX_M2 || ring.length > 9)) {
      // Too big or crooked for a plain roof: a sloping one goes round the edge, with a flat top inside.
      const steep = t.attic === 'steep', most = steep ? 1.1 : Math.min(3.6, Math.sqrt(m2) * 0.2), y = h + 0.05;
      // As deep as fits: a narrow wing or a short wall leaves less room.
      const deep = [1, 0.6, 0.35, 0.18].map(k => most * k).find(d => { const top = grown(edges, -d); return area2(top) / 2 > m2 * 0.25 && top.every((p, i) => { const q = top[(i + 1) % top.length], e = edges[i]; return (q.x - p.x) * e.u.x + (q.y - p.y) * e.u.y > -0.01; }); });
      if (deep) {
        const top = grown(edges, -deep), rise = steep ? 2.6 : Math.min(3, deep * t.pitch);
        edges.forEach((e, i) => {
          put(e, e.p, e.q, i, h, h);
          const A = top[i], B = top[(i + 1) % top.length], l = Math.hypot(deep, rise);
          slope(cover, [[e.p.x, y, e.p.y], [e.q.x, y, e.q.y], [B.x, h + rise, B.y], [A.x, h + rise, A.y]], [(e.n.x * rise) / l, deep / l, (e.n.y * rise) / l], times(tiles, 0.94 + (i % 2) * 0.08), e.u);
          if (steep && e.len > 4) for (let m = 2; m < e.len - 1.6; m += 3.4) boxOn(plain, { x: e.p.x + e.u.x * m - e.n.x * 0.8, y: e.p.y + e.u.y * m - e.n.y * 0.8 }, h + 0.3, 1.2, 1.6, [0.86, 0.85, 0.8]);
        });
        const n = cover.pos.length / 3; for (const p of top) { cover.pos.push(p.x, h + rise, p.y); cover.normal.push(0, 1, 0); cover.color.push(...times(tiles, 0.98)); cover.uv.push(p.x / 2.4, p.y / 2.4); }
        for (const [i, j, k] of triangulate(top)) { const A = top[i], B = top[j], C = top[k], up = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y) < 0; cover.index.push(n + i, n + (up ? j : k), n + (up ? k : j)); }
        if (t.chimney) for (let i = 0; i < Math.min(4, m2 / 150); i++) { const e = edges[Math.floor(r(`l${i}`) * edges.length)], p = { x: e.p.x + e.u.x * e.len * 0.5 - e.n.x * (deep + 0.8), y: e.p.y + e.u.y * e.len * 0.5 - e.n.y * (deep + 0.8) }; if (inside(p, top)) boxOn(plain, p, h + rise - 0.2, 1, 1.6, rgb(t.chimney)); }
        continue;
      }
    }

    // Flat: a pale terrace behind a low wall; on some big houses a skirt of tiles runs round its edge.
    const terrace = (t.kinds.some(([x]) => x === 'flat') && !(t.attic === 'slope' && a.roof !== 'flat' && !t.deck && (!convex || m2 >= PEAK_MAX_M2))) || !!t.skirt, rim = terrace && m2 > 24 ? 0.7 : 0;
    edges.forEach((e, i) => {
      put(e, e.p, e.q, i, h + rim, h + rim);
      if (rim) wallPiece(plain, e.q, e.p, h, h + rim, times(wall, 0.8), times(wall, 0.95));
      if (t.skirt && rim) { const o = (p: Vec2) => ({ x: p.x + e.n.x * 0.9, y: p.y + e.n.y * 0.9 }), A = o(e.p), B = o(e.q), k = Math.hypot(0.9, 0.9); slope(cover, [[e.p.x, h + rim + 0.1, e.p.y], [e.q.x, h + rim + 0.1, e.q.y], [B.x, h - 0.1, B.y], [A.x, h - 0.1, A.y]], [(e.n.x * 0.9) / k, 0.9 / k, (e.n.y * 0.9) / k], tiles, e.u); wallPiece(plain, A, B, h - 0.3, h - 0.1, times(tiles, 0.6), times(tiles, 0.75)); }
    });
    const roof = terrace ? times(rgb(t.deck ?? (base < 0.3 ? '#c9a58c' : '#cfc8bb')), (t.deck ? 0.9 : 0.8) + base * (t.deck ? 0.15 : 0.25)) : times(tiles, 0.95), into = terrace ? plain : cover, n = into.pos.length / 3;
    for (const p of ring) { into.pos.push(p.x, h, p.y); into.normal.push(0, 1, 0); into.color.push(...roof); if (terrace) into.uv.push(0, 0); else into.uv.push(p.x / 2.4, p.y / 2.4); }
    for (const [i, j, k] of triangulate(ring)) {
      const A = ring[i], B = ring[j], C = ring[k], up = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y) < 0;
      into.index.push(n + i, n + (up ? j : k), n + (up ? k : j));
    }
    if (!terrace || m2 <= 24 || !inside(mid, ring)) continue;
    const n0 = (main ?? longest).n;
    if (t.top === 'tank') {
      // A tin roof over the back of the terrace, and the tank on the front half.
      if (t.canopy && convex && m2 < 220 && r('m') < t.canopy) { const back = clip(ring, p => -((p.x - mid.x) * n0.x + (p.y - mid.y) * n0.y)), tin = rgb(pickOf(t.roofs, r('t'))), tilt = (p: Vec2) => h + 2.7 + ((p.x - mid.x) * n0.x + (p.y - mid.y) * n0.y) * 0.12, l = Math.hypot(1, 0.12); if (back.length >= 3) { slope(roofs[2], back.map(p => [p.x, tilt(p), p.y]), [(-n0.x * 0.12) / l, 1 / l, (-n0.y * 0.12) / l], tin, { x: -n0.y, y: n0.x }); back.forEach((p, i) => { const q = back[(i + 1) % back.length]; wallPiece(plain, p, q, tilt(p) - 0.15, tilt(p), times(tin, 0.6), times(tin, 0.8), PLAIN, tilt(q), tilt(q) - 0.15); boxOn(plain, { x: p.x + (mid.x - p.x) * 0.06, y: p.y + (mid.y - p.y) * 0.06 }, h, 0.14, 2.5, [0.5, 0.52, 0.54]); }); } }
      const at = { x: mid.x + n0.x * 1.4, y: mid.y + n0.y * 1.4 }; if (base < 0.75 && inside(at, ring)) tank(plain, at, h, { x: -n0.y, y: n0.x }, base < 0.55 ? [0.8, 0.84, 0.88] : [0.25, 0.47, 0.74]);
      if (r('i') < 0.35) { const g = { x: mid.x + n0.x * 2.6 + n0.y, y: mid.y + n0.y * 2.6 - n0.x }; if (inside(g, ring)) greens.push({ x: g.x, y: h, z: g.y, size: 1.1, kind: 'bush' }); }
    } else if (t.top === 'solar') boxOn(plain, mid, h, 1.9, 0.8, [0.2, 0.3, 0.5]);
    else if (t.top === 'barrel') { if (m2 > 90 && base < 0.5) { boxOn(plain, mid, h, 1.1, 1.8, [0.3, 0.25, 0.22]); boxOn(plain, mid, h + 1.8, 2.6, 2.7, [0.5, 0.36, 0.26]); } }
    const by = { x: mid.x + 3.4, y: mid.y + 1.2 };
    if (m2 > 90 && inside(by, ring)) boxOn(plain, by, h, 2.3, 2, times(wall, 0.92));
  }
  return { walls, shops, roofs, greens };
}
