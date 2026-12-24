import Phaser from 'phaser';
import { MAP_MARGIN_M } from '../map/spatial';
import type { Area, MapData, Road, Vec2 } from '../map/types';
import { MAP_COLORS as C, pxPerMFor, roofColor, treesIn } from './mapStyle';

const TILE_M = 512;
const SEAM_M = 1;   // tiles overlap by this much so no hairline gap shows between them when zoomed in
export const MARGIN_M = MAP_MARGIN_M;
const TILE_KEY = 'maptile-';

export type BBox = { x0: number; y0: number; x1: number; y1: number };
export const bboxOf = (pts: Vec2[], pad = 0): BBox => ({
  x0: Math.min(...pts.map(p => p.x)) - pad, y0: Math.min(...pts.map(p => p.y)) - pad,
  x1: Math.max(...pts.map(p => p.x)) + pad, y1: Math.max(...pts.map(p => p.y)) + pad,
});
export const hits = (a: BBox, b: BBox) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export const worldBounds = (map: MapData) => ({
  x: -map.bounds.w / 2 - MARGIN_M, y: -map.bounds.h / 2 - MARGIN_M,
  w: map.bounds.w + 2 * MARGIN_M, h: map.bounds.h + 2 * MARGIN_M,
});

/**
 * Draws the static map once into tiled canvas textures. The browser's canvas smooths every edge (no staircases when
 * zoomed in) and gives us soft shadows, gradients and dashed lines: pavements along the streets, centre lines on main
 * roads, trees in the parks, a shore on the water, and buildings with warm roofs that look raised off the ground.
 */
/** How sharp the map is drawn (px per metre): set by the preload's size, so it fits the GPU budget. Extra squares use it too. */
export const mapPxPerM = (map: MapData) => { const wb = worldBounds(map); return pxPerMFor(wb.w * wb.h); };

/** Texture keys of the endless map's extra squares; dropped at the start of every run. */
export const CHUNK_TILE_KEY = 'chunktile-';

export function buildMapTiles(scene: Phaser.Scene, map: MapData): void {
  const wb = worldBounds(map);
  const PX = mapPxPerM(map);
  // Last city's tiles are still in the texture manager: drop them first.
  for (const key of scene.textures.getTextureKeys()) if (key.startsWith(TILE_KEY) || key.startsWith(CHUNK_TILE_KEY)) scene.textures.remove(key);
  scene.add.rectangle(wb.x, wb.y, wb.w, wb.h, Phaser.Display.Color.HexStringToColor(C.ground).color).setOrigin(0);
  const areas = map.areas.map(a => ({ a, bb: bboxOf(a.ring) }));
  const roads = map.roads.map(r => ({ r, bb: bboxOf(r.pts, r.widthM + 4) }));
  let n = 0;

  for (let ty = wb.y; ty < wb.y + wb.h; ty += TILE_M)
    for (let tx = wb.x; tx < wb.x + wb.w; tx += TILE_M) {
      // Edge tiles stop where the world does, so no memory goes on map that isn't there.
      const wM = Math.min(TILE_M, wb.x + wb.w - tx), hM = Math.min(TILE_M, wb.y + wb.h - ty);
      const rect = { x0: tx, y0: ty, x1: tx + wM, y1: ty + hM };
      const tile = { x0: tx - SEAM_M, y0: ty - SEAM_M, x1: tx + wM + SEAM_M, y1: ty + hM + SEAM_M };
      drawTileImage(scene, `${TILE_KEY}${n++}`, rect,
        areas.filter(x => hits(x.bb, tile)).map(x => x.a), roads.filter(x => hits(x.bb, tile)).map(x => x.r), PX);
    }
}

/**
 * One tile of map (rect, plus a 1 m seam all round so no hairline shows between tiles) drawn into its own canvas
 * texture and placed in the world. Null if the texture couldn't be made.
 */
export function drawTileImage(scene: Phaser.Scene, key: string, rect: BBox, areas: Area[], roads: Road[], PX: number): Phaser.GameObjects.Image | null {
  const tile = { x0: rect.x0 - SEAM_M, y0: rect.y0 - SEAM_M, x1: rect.x1 + SEAM_M, y1: rect.y1 + SEAM_M };
  const tex = scene.textures.createCanvas(key, Math.ceil((tile.x1 - tile.x0) * PX), Math.ceil((tile.y1 - tile.y0) * PX));
  if (!tex) return null;
  const ctx = tex.getContext();
  // Draw in metres, with this tile's corner at the origin.
  ctx.setTransform(PX, 0, 0, PX, -tile.x0 * PX, -tile.y0 * PX);
  const trees = new Map(areas.filter(a => a.kind === 'park').map(a => [a.id, treesIn(a.ring, a.id)]));
  drawTile(ctx, tile, areas, roads, trees, PX);
  tex.refresh();
  return scene.add.image(tile.x0, tile.y0, key).setOrigin(0).setScale(1 / PX);
}

const ringPath = (ctx: CanvasRenderingContext2D, ring: Vec2[], dx = 0, dy = 0) => {
  ctx.moveTo(ring[0].x + dx, ring[0].y + dy);
  for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i].x + dx, ring[i].y + dy);
  ctx.closePath();
};
const linePath = (ctx: CanvasRenderingContext2D, pts: Vec2[]) => {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
};

/** The same map for the 3D city's ground: no buildings (they stand on it) and no trees. */
export function drawGround(ctx: CanvasRenderingContext2D, rect: BBox, areas: Area[], roads: Road[], w: number, h: number, ground?: string): void {
  const PX = w / (rect.x1 - rect.x0);
  ctx.setTransform(PX, 0, 0, h / (rect.y1 - rect.y0), -rect.x0 * PX, (-rect.y0 * h) / (rect.y1 - rect.y0));
  drawTile(ctx, rect, areas.filter(a => a.kind !== 'building'), roads, new Map(), PX, ground);
}

function drawTile(ctx: CanvasRenderingContext2D, t: BBox, areas: Area[], roads: Road[], trees: Map<string, (Vec2 & { r: number })[]>, PX: number, ground = C.ground) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Ground, with a faint speckle so it isn't flat.
  ctx.fillStyle = ground; ctx.fillRect(t.x0, t.y0, t.x1 - t.x0, t.y1 - t.y0);
  ctx.fillStyle = C.speck;
  for (let i = 0; i < 900; i++) {
    const x = t.x0 + ((i * 127.1 + t.x0 * 3.7) % (t.x1 - t.x0)), y = t.y0 + ((i * 311.7 + t.y0 * 1.3) % (t.y1 - t.y0));
    ctx.fillRect(x, y, 0.6, 0.6);
  }

  // Parks: grass with a darker edge.
  for (const a of areas) if (a.kind === 'park') {
    ctx.beginPath(); ringPath(ctx, a.ring);
    ctx.fillStyle = C.park; ctx.fill();
    ctx.strokeStyle = C.parkEdge; ctx.lineWidth = 1; ctx.stroke();
  }
  // Water: deeper in the middle, a pale shore line and a few ripples.
  for (const a of areas) if (a.kind === 'water') {
    const bb = bboxOf(a.ring);
    const grad = ctx.createLinearGradient(bb.x0, bb.y0, bb.x1, bb.y1);
    grad.addColorStop(0, C.water); grad.addColorStop(1, C.waterDeep);
    ctx.beginPath(); ringPath(ctx, a.ring);
    ctx.fillStyle = grad; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = C.shore; ctx.lineWidth = 3; ctx.globalAlpha = 0.7; ctx.stroke();
    ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.5;
    for (let y = Math.max(bb.y0, t.y0) + 6; y < Math.min(bb.y1, t.y1); y += 9)
      for (let x = Math.max(bb.x0, t.x0) + ((y * 7) % 14); x < Math.min(bb.x1, t.x1); x += 22) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 2, y - 1.2, x + 4, y); ctx.quadraticCurveTo(x + 6, y + 1.2, x + 8, y); ctx.stroke();
      }
    ctx.restore();
    ctx.beginPath(); ringPath(ctx, a.ring);
    ctx.strokeStyle = C.waterEdge; ctx.lineWidth = 1; ctx.stroke();
  }

  // Streets, in layers so junctions merge: pavement, kerb, asphalt, then centre lines on main roads.
  const stroke = (color: string, width: (r: Road) => number, only?: (r: Road) => boolean) => {
    ctx.strokeStyle = color;
    for (const r of roads) {
      if (only && !only(r)) continue;
      ctx.lineWidth = width(r); ctx.beginPath(); linePath(ctx, r.pts); ctx.stroke();
    }
  };
  stroke(C.sidewalk, r => r.widthM + (r.cls === 'alley' ? 1.5 : 4));
  stroke(C.curb, r => r.widthM + 0.8);
  for (const cls of ['alley', 'minor', 'major'] as const) stroke(C.road[cls], r => r.widthM, r => r.cls === cls);
  ctx.setLineDash([3, 3.5]);
  stroke(C.centreLine, () => 0.35, r => r.cls === 'major' && r.widthM >= 6);
  ctx.setLineDash([]);

  // Trees in the parks: a soft shadow, then a round canopy lit from the top left.
  for (const a of areas) if (a.kind === 'park') for (const tr of trees.get(a.id) ?? []) {
    if (tr.x < t.x0 - 4 || tr.x > t.x1 + 4 || tr.y < t.y0 - 4 || tr.y > t.y1 + 4) continue;
    ctx.fillStyle = 'rgba(40, 70, 30, 0.25)'; ctx.beginPath(); ctx.arc(tr.x + 0.8, tr.y + 1, tr.r, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(tr.x - tr.r * 0.35, tr.y - tr.r * 0.35, tr.r * 0.1, tr.x, tr.y, tr.r);
    g.addColorStop(0, C.treeLight); g.addColorStop(0.6, C.tree); g.addColorStop(1, C.treeDark);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); ctx.fill();
  }

  // Buildings: one soft shadow for the lot (blurred where the browser can), then each roof.
  const buildings = areas.filter(a => a.kind === 'building');
  ctx.save();
  ctx.filter = `blur(${Math.round(1.2 * PX)}px)`;
  ctx.fillStyle = C.shadow; ctx.beginPath();
  for (const a of buildings) ringPath(ctx, a.ring, 1.6, 2);
  ctx.fill();
  ctx.restore();
  for (const a of buildings) {
    ctx.beginPath(); ringPath(ctx, a.ring);
    ctx.fillStyle = roofColor(a.id); ctx.fill();
    // A bevel inside the roof: light along the top-left edges, shade along the bottom-right.
    ctx.save(); ctx.clip();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'; ctx.beginPath(); ringPath(ctx, a.ring, 0.7, 0.7); ctx.stroke();
    ctx.strokeStyle = 'rgba(60, 35, 15, 0.18)'; ctx.beginPath(); ringPath(ctx, a.ring, -0.7, -0.7); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = C.outline; ctx.lineWidth = 0.35; ctx.beginPath(); ringPath(ctx, a.ring); ctx.stroke();
  }
}
