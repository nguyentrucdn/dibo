import Phaser from 'phaser';
import type { MapData, Vec2 } from '../map/types';

const LABEL_M = 3.2;        // letter height in metres
const FONT_PX = 40;         // rendered big, then scaled down, so text stays crisp when zoomed in
const SPACING_M = 160;      // the same name repeats at most this often
const CHAR_M = LABEL_M * 0.55;

export type StreetLabel = { text: Phaser.GameObjects.Text; angle: number };

/** Street names drawn along their roads, under the fog, so explored streets read like a map. */
export function addStreetLabels(scene: Phaser.Scene, map: MapData): StreetLabel[] {
  const placed: { name: string; p: Vec2 }[] = [];
  const labels: StreetLabel[] = [];
  for (const r of map.roads) {
    if (!r.name) continue;
    const need = r.name.length * CHAR_M + 4;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      if (Math.hypot(b.x - a.x, b.y - a.y) < need) continue;
      const p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (placed.some(l => l.name === r.name && Math.hypot(l.p.x - p.x, l.p.y - p.y) < SPACING_M)) continue;
      placed.push({ name: r.name, p });
      let angle = Math.atan2(b.y - a.y, b.x - a.x);
      if (angle > Math.PI / 2) angle -= Math.PI;          // keep text upright
      else if (angle < -Math.PI / 2) angle += Math.PI;
      const text = scene.add.text(p.x, p.y, r.name, {
        fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: `${FONT_PX}px`, fontStyle: 'bold', color: '#ffffff',
      }).setStroke('#4a515c', 8).setOrigin(0.5).setScale(LABEL_M / FONT_PX).setRotation(angle).setDepth(3).setAlpha(0.9);
      labels.push({ text, angle });
    }
  }
  return labels;
}
