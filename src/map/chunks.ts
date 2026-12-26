import { fitStreets } from './fitStreets';
import { MAP_MARGIN_M } from './spatial';
import { parseOverpass, type Rect } from './parseOverpass';
import { makeProjection } from './project';
import type { BBox, MapData, Vec2 } from './types';

/**
 * The endless map: the world is split into squares of about CHUNK_TARGET_M, lined up so the drawn preload is
 * exactly nx × ny of them, and the grid carries on past it in every direction.
 */
export const CHUNK_TARGET_M = 500;
/** Squares this close to you are fetched. */
export const PREFETCH_M = 300;
/** Flight Survival sees some 560 m, so its squares are fetched from farther off. */
export const SKY_PREFETCH_M = 750;
/** Squares farther than this stop being drawn (their data is kept). */
export const KEEP_DRAWN_M = 1000;
/** Extra squares drawn at once, on top of the preload: about 9M px at 1.4 px/m, within a phone's GPU. */
export const MAX_DRAWN = 16;
/** The query box reaches this much past the square, so roads crossing its edge come back too. */
export const QUERY_PAD_M = 50;

export type ChunkGrid = { x0: number; y0: number; cw: number; ch: number; nx: number; ny: number };
/** How far past its cell a square's drawing copy runs: more than the tiles' 1 m seam plus the widest outline, so
 * where two tiles overlap both show the real map, and the outlines along the cut fall outside what's shown. */
export const DRAW_PAD_M = 8;
/** One square: roads, areas and places cut exactly to the cell (for the road graph and the game), plus `draw`, a
 * copy cut a little wider, for its tile only. `houses`: the real ones OpenStreetMap lacks, for the 3D city only. */
export type ChunkPart = Pick<MapData, 'roads' | 'areas' | 'pois' | 'overture'> & { draw: Pick<MapData, 'roads' | 'areas' | 'trees'> };

export function chunkGrid(map: MapData): ChunkGrid {
  const w = map.bounds.w + 2 * MAP_MARGIN_M, h = map.bounds.h + 2 * MAP_MARGIN_M;
  const nx = Math.max(1, Math.round(w / CHUNK_TARGET_M)), ny = Math.max(1, Math.round(h / CHUNK_TARGET_M));
  return { x0: -w / 2, y0: -h / 2, cw: w / nx, ch: h / ny, nx, ny };
}

export const cellKey = (cx: number, cy: number) => `${cx},${cy}`;

export const cellOf = (g: ChunkGrid, p: Vec2) => ({ cx: Math.floor((p.x - g.x0) / g.cw), cy: Math.floor((p.y - g.y0) / g.ch) });

export function cellRect(g: ChunkGrid, cx: number, cy: number): Rect {
  // The far edges come from the next cell's near edge, so neighbours share exactly the same line.
  const x = (i: number) => (i === 0 ? g.x0 : g.x0 + i * g.cw), y = (i: number) => (i === 0 ? g.y0 : g.y0 + i * g.ch);
  return { x0: x(cx), y0: y(cy), x1: x(cx + 1), y1: y(cy + 1) };
}

export function preloadKeys(g: ChunkGrid): string[] {
  const out: string[] = [];
  for (let cx = 0; cx < g.nx; cx++) for (let cy = 0; cy < g.ny; cy++) out.push(cellKey(cx, cy));
  return out;
}

/** Distance from p to a rect (0 inside). */
export const rectDist = (r: Rect, p: Vec2) =>
  Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.y0 - p.y, 0, p.y - r.y1));

/** Every cell within r of p, nearest first. */
export function cellsNear(g: ChunkGrid, p: Vec2, r: number): { key: string; cx: number; cy: number; d: number }[] {
  const a = cellOf(g, { x: p.x - r, y: p.y - r }), b = cellOf(g, { x: p.x + r, y: p.y + r });
  const out: { key: string; cx: number; cy: number; d: number }[] = [];
  for (let cx = a.cx; cx <= b.cx; cx++) for (let cy = a.cy; cy <= b.cy; cy++) {
    const d = rectDist(cellRect(g, cx, cy), p);
    if (d <= r) out.push({ key: cellKey(cx, cy), cx, cy, d });
  }
  return out.sort((m, n) => m.d - n.d);
}

/** The lat/lon box to ask the map server for, padded so roads crossing the edge come back. */
export function cellBBox(map: MapData, rect: Rect, padM = QUERY_PAD_M): BBox {
  const p = makeProjection(map.center);
  const nw = p.toLatLon(rect.x0 - padM, rect.y0 - padM), se = p.toLatLon(rect.x1 + padM, rect.y1 + padM);
  return { south: se.lat, west: nw.lon, north: nw.lat, east: se.lon };
}

/** One square of map, in the big map's frame, cut exactly to the square (and a drawing copy cut DRAW_PAD_M wider). */
export function parseChunk(json: unknown, map: MapData, cx: number, cy: number, g: ChunkGrid): ChunkPart {
  const rect = cellRect(g, cx, cy);
  const bbox = cellBBox(map, rect), idSuffix = '@' + cellKey(cx, cy);
  const m = fitStreets(parseOverpass(json, bbox, { center: map.center, clip: rect, idSuffix }));
  const pad = { x0: rect.x0 - DRAW_PAD_M, y0: rect.y0 - DRAW_PAD_M, x1: rect.x1 + DRAW_PAD_M, y1: rect.y1 + DRAW_PAD_M };
  const d = fitStreets(parseOverpass(json, bbox, { center: map.center, clip: pad, idSuffix }));
  return { roads: m.roads, areas: m.areas, pois: m.pois, draw: { roads: d.roads, areas: d.areas, ...(d.trees ? { trees: d.trees } : {}) } };
}

/**
 * Which extra squares to show: ones far behind you are dropped (their textures freed), the nearest one not drawn
 * yet is drawn (one per frame, so there's no long hitch), and never more than MAX_DRAWN at once.
 */
export function drawPlan(squares: { key: string; rect: Rect }[], drawn: ReadonlySet<string>, pos: Vec2): { draw: string | null; drop: string[] } {
  const byDist = squares.map(s => ({ key: s.key, d: rectDist(s.rect, pos) })).sort((a, b) => a.d - b.d);
  const drop = byDist.filter(s => drawn.has(s.key) && s.d > KEEP_DRAWN_M).map(s => s.key);
  const kept = byDist.filter(s => drawn.has(s.key) && s.d <= KEEP_DRAWN_M);
  while (kept.length > MAX_DRAWN) drop.push(kept.pop()!.key);
  const next = byDist.find(s => !drawn.has(s.key) && s.d <= KEEP_DRAWN_M);
  if (!next) return { draw: null, drop };
  if (kept.length < MAX_DRAWN) return { draw: next.key, drop };
  const farthest = kept[kept.length - 1];
  if (farthest.d <= next.d) return { draw: null, drop };
  drop.push(farthest.key);
  return { draw: next.key, drop };
}
