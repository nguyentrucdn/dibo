import type Phaser from 'phaser';

const UNIT = new Map<number, { x: number; y: number }[]>();
const unit = (n: number) => UNIT.get(n) ?? UNIT.set(n, Array.from({ length: n }, (_, i) => ({ x: Math.cos((i / n) * Math.PI * 2), y: Math.sin((i / n) * Math.PI * 2) }))).get(n)!;

/**
 * A filled circle from a few triangles, in the current fill colour. Phaser's own fillCircle cuts each one into about a
 * hundred points, which is far too slow for the dozens a fireball needs every frame. `squash`: height over width.
 */
export function disc(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, squash = 1): Phaser.GameObjects.Graphics {
  const pts = unit(r < 1.2 ? 8 : r < 4 ? 12 : 18), at = (i: number) => [x + pts[i].x * r, y + pts[i].y * r * squash] as const;
  for (let i = 1; i + 1 < pts.length; i++) g.fillTriangle(...at(0), ...at(i), ...at(i + 1));
  return g;
}
