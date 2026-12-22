import Phaser from 'phaser';
import { drawPlan, type ChunkPart } from '../map/chunks';
import type { Rect } from '../map/parseOverpass';
import type { MapData, Vec2 } from '../map/types';
import { CHUNK_TILE_KEY, drawTileImage } from './drawMap';
import { addStreetLabels, type StreetLabel } from './streetLabels';

type Square = { key: string; rect: Rect; part: ChunkPart; shown?: { image: Phaser.GameObjects.Image | null; labels: StreetLabel[] } };

/**
 * The endless map's extra squares on screen: each is drawn when you come near (one per frame), and its texture and
 * street names are freed again once you're far away, so a long run stays within the phone's GPU memory.
 */
export class ChunkTiles {
  private squares: Square[] = [];
  private n = 0;

  constructor(private scene: Phaser.Scene, private map: MapData, private PX: number) {}

  add(key: string, rect: Rect, part: ChunkPart): void {
    this.squares.push({ key, rect, part });
  }

  /** Draws or frees squares for where you are now; returns the street labels it added (they turn with the camera;
   * freed ones are destroyed, so keep only `label.text.active` ones). */
  step(pos: Vec2): StreetLabel[] {
    const drawn = new Set(this.squares.filter(s => s.shown).map(s => s.key));
    const plan = drawPlan(this.squares, drawn, pos);
    for (const key of plan.drop) this.hide(this.squares.find(s => s.key === key)!);
    const sq = plan.draw ? this.squares.find(s => s.key === plan.draw)! : null;
    if (!sq) return [];
    const texKey = `${CHUNK_TILE_KEY}${this.n++}`;
    const image = drawTileImage(this.scene, texKey, sq.rect, sq.part.draw.areas, sq.part.draw.roads, this.PX);   // the wider copy: its seam shows real map
    image?.setDepth(-0.1);   // under everything else, like the preload's tiles
    const labels = addStreetLabels(this.scene, { ...this.map, roads: sq.part.roads });
    sq.shown = { image, labels };
    return labels;
  }

  destroy(): void {
    for (const s of this.squares) this.hide(s);
    this.squares = [];
  }

  private hide(s: Square): void {
    if (!s.shown) return;
    const key = s.shown.image?.texture.key;
    s.shown.image?.destroy();
    if (key) this.scene.textures.remove(key);
    for (const l of s.shown.labels) l.text.destroy();
    s.shown = undefined;
  }
}
