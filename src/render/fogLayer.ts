import Phaser from 'phaser';
import type { Fog } from '../game/fog';
import type { MapData, Vec2 } from '../map/types';
import { worldBounds } from './drawMap';

const PX_PER_M = 0.5;
const BRUSH_KEY = 'fogBrush';
const BRUSH_R_M = 55;
/** Unexplored streets get a light paper haze: still readable, just faded until you drive there. */
const HAZE = 0xf4eee0, HAZE_ALPHA = 0.55;

/** A light haze over the map with soft holes erased wherever the scooter has been. */
export class FogLayer {
  private rt: Phaser.GameObjects.RenderTexture;
  private ox: number; private oy: number;
  private last: Vec2 | null = null;

  constructor(scene: Phaser.Scene, map: MapData, fog: Fog) {
    const wb = worldBounds(map);
    this.ox = wb.x; this.oy = wb.y;
    if (!scene.textures.exists(BRUSH_KEY)) {
      const r = BRUSH_R_M * PX_PER_M;
      const g = scene.make.graphics({}, false);
      for (let i = 0; i < 8; i++) { g.fillStyle(0xffffff, 0.25); g.fillCircle(r, r, r * (1 - i / 10)); }
      g.generateTexture(BRUSH_KEY, r * 2, r * 2);
      g.destroy();
    }
    this.rt = scene.add.renderTexture(wb.x, wb.y, Math.ceil(wb.w * PX_PER_M), Math.ceil(wb.h * PX_PER_M))
      .setOrigin(0).setScale(1 / PX_PER_M).setDepth(5);
    this.rt.fill(HAZE, HAZE_ALPHA);
    for (const s of fog.samples) if (s.revealed) this.erase(s.p);
  }

  private erase(p: Vec2) {
    this.rt.stamp(BRUSH_KEY, undefined, (p.x - this.ox) * PX_PER_M, (p.y - this.oy) * PX_PER_M, { erase: true });
  }

  /** Call every frame; only stamps when the scooter has moved a few metres. */
  revealAt(p: Vec2) {
    if (this.last && Math.hypot(p.x - this.last.x, p.y - this.last.y) < 4) return;
    this.last = { ...p };
    this.erase(p);
  }
}
