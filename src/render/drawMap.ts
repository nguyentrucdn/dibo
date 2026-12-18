import Phaser from 'phaser';
import type { Area, MapData, Road } from '../map/types';

/** Texture pixels per metre. 2 keeps the whole Old Quarter at ~32 MB of GPU memory. */
export const PX_PER_M = 2;
const TILE_M = 512;
const SEAM_M = 1;   // tiles overlap by this much so no hairline gap shows between them when zoomed in
export const MARGIN_M = 60;

export const COLORS = {
  ground: 0xe9e1c9, park: 0xb5d99c, water: 0x8ec5e8, waterEdge: 0x6aa9d4,
  roadEdge: 0x5f6672, road: { major: 0x8a909c, minor: 0x9da2ac, alley: 0xb3b7be },
  shadow: 0xc2b08a,
  buildings: [0xf4d6a6, 0xf2b8a2, 0xe8c9e0, 0xc9dcf0, 0xf6e7a1, 0xd8e8c4],
};

type BBox = { x0: number; y0: number; x1: number; y1: number };
const bboxOf = (pts: { x: number; y: number }[], pad = 0): BBox => ({
  x0: Math.min(...pts.map(p => p.x)) - pad, y0: Math.min(...pts.map(p => p.y)) - pad,
  x1: Math.max(...pts.map(p => p.x)) + pad, y1: Math.max(...pts.map(p => p.y)) + pad,
});
const hits = (a: BBox, b: BBox) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

export const worldBounds = (map: MapData) => ({
  x: -map.bounds.w / 2 - MARGIN_M, y: -map.bounds.h / 2 - MARGIN_M,
  w: map.bounds.w + 2 * MARGIN_M, h: map.bounds.h + 2 * MARGIN_M,
});

/** Draws the static map once into tiled RenderTextures (Graphics would re-triangulate every frame). */
export function buildMapTiles(scene: Phaser.Scene, map: MapData): void {
  const wb = worldBounds(map);
  scene.add.rectangle(wb.x, wb.y, wb.w, wb.h, COLORS.ground).setOrigin(0);
  const areas = map.areas.map(a => ({ a, bb: bboxOf(a.ring) }));
  const roads = map.roads.map(r => ({ r, bb: bboxOf(r.pts, r.widthM) }));
  const g = scene.make.graphics({}, false);

  for (let ty = wb.y; ty < wb.y + wb.h; ty += TILE_M)
    for (let tx = wb.x; tx < wb.x + wb.w; tx += TILE_M) {
      const tile = { x0: tx - SEAM_M, y0: ty - SEAM_M, x1: tx + TILE_M + SEAM_M, y1: ty + TILE_M + SEAM_M };
      const P = (p: { x: number; y: number }, dx = 0, dy = 0) => new Phaser.Math.Vector2((p.x + dx - tx + SEAM_M) * PX_PER_M, (p.y + dy - ty + SEAM_M) * PX_PER_M);
      g.clear();
      const inTile = areas.filter(x => hits(x.bb, tile));
      const fillArea = (a: Area, color: number, dx = 0, dy = 0) => { g.fillStyle(color, 1); g.fillPoints(a.ring.map(p => P(p, dx, dy)), true); };
      for (const { a } of inTile) if (a.kind === 'park') fillArea(a, COLORS.park);
      for (const { a } of inTile) if (a.kind === 'water') {
        fillArea(a, COLORS.water);
        g.lineStyle(1.5 * PX_PER_M, COLORS.waterEdge, 1); g.strokePoints(a.ring.map(p => P(p)), true);
      }
      const roadsIn = roads.filter(x => hits(x.bb, tile)).map(x => x.r);
      const strokeRoad = (r: Road, width: number, color: number) => {
        const pts = r.pts.map(p => P(p));
        g.lineStyle(width * PX_PER_M, color, 1); g.strokePoints(pts, false);
        g.fillStyle(color, 1); for (const p of pts) g.fillCircle(p.x, p.y, (width * PX_PER_M) / 2);
      };
      for (const r of roadsIn) strokeRoad(r, r.widthM + 1.2, COLORS.roadEdge);
      for (const r of roadsIn) strokeRoad(r, r.widthM, COLORS.road[r.cls]);
      for (const { a } of inTile) if (a.kind === 'building') fillArea(a, COLORS.shadow, 1.2, 1.2);
      for (const { a } of inTile) if (a.kind === 'building') {
        fillArea(a, COLORS.buildings[hash(a.id) % COLORS.buildings.length]);
        g.lineStyle(1, 0x000000, 0.15); g.strokePoints(a.ring.map(p => P(p)), true);
      }
      const rt = scene.add.renderTexture(tx - SEAM_M, ty - SEAM_M, (TILE_M + 2 * SEAM_M) * PX_PER_M, (TILE_M + 2 * SEAM_M) * PX_PER_M).setOrigin(0).setScale(1 / PX_PER_M);
      rt.draw(g, 0, 0);
    }
  g.destroy();
}
