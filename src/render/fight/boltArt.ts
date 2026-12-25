import type Phaser from 'phaser';
import type { Vec2 } from '../../map/types';
import { disc } from './disc';

type G = Phaser.GameObjects.Graphics;
/** Your gun's colours: ruby red (the shooters' bolts are orange, their orbs cyan, plasma purple). */
export const BOLT = { edge: 0x5c0008, body: 0xe80c22, light: 0xff757c, tail: 0xff2030, core: 0xffffff };

/** A bolt at a level of the gun (m): how far its tip reaches, half its width, its tail in pieces from the front back, and how many sparks trail it. */
export type BoltShape = { tip: number; r: number; tail: { from: number; to: number; w: number; alpha: number }[]; sparks: number };
const PIECES = 6;
const SHAPES: BoltShape[] = ([[1.15, 7, 0], [1.25, 9, 2], [1.4, 11, 4], [1.85, 13, 6]] as const).map(([r, len, sparks]) => ({
  r, tip: r * 1.9, sparks,
  tail: Array.from({ length: PIECES }, (_, i) => { const k = 1 - i / PIECES; return { from: (len * i) / PIECES, to: (len * (i + 1)) / PIECES, w: r * 1.5 * k, alpha: 0.85 * k ** 1.3 }; }),
}));
export const boltShape = (level: number) => SHAPES[Math.max(1, Math.min(4, Math.round(level))) - 1];

/** One bolt: a slim gem with a white-hot heart (solid, on `g`, so it shows on the pale map), and on `glow` its halo, a fading tail, a twinkle at the tip and sparks. */
export function drawBolt(g: G, glow: G, t: number, pos: Vec2, d: Vec2, level: number, i: number, light = false): void {
  const { tip, r, tail, sparks } = boltShape(level), at = (along: number, off = 0) => ({ x: pos.x + d.x * along - d.y * off, y: pos.y + d.y * along + d.x * off });
  const gem = (k: number, back: number) => [at(tip * k), at(r * 0.35, r * 0.8 * k), at(-back * k), at(r * 0.35, -r * 0.8 * k)];
  // The tail: a soft ribbon, and a brighter thread in it.
  for (const s of tail) {
    const a = at(-s.from), b = at(-s.to);
    g.lineStyle(s.w * 0.8, BOLT.body, s.alpha * 0.75).lineBetween(a.x, a.y, b.x, b.y);
    glow.lineStyle(s.w * 1.3, BOLT.tail, s.alpha * 0.4).lineBetween(a.x, a.y, b.x, b.y).lineStyle(s.w * 0.35, BOLT.light, s.alpha).lineBetween(a.x, a.y, b.x, b.y);
  }
  // A halo in thin layers, so that it has no edge.
  for (const k of light ? [1.4] : [2.3, 1.95, 1.6, 1.25, 0.9]) disc(glow.fillStyle(BOLT.body, light ? 0.2 : 0.075), pos.x, pos.y, r * k);
  g.fillStyle(BOLT.edge, 0.9).fillPoints(gem(1.22, r * 2.6), true).fillStyle(BOLT.body, 1).fillPoints(gem(1, r * 2.4), true).fillStyle(BOLT.light, 1).fillPoints(gem(0.7, r * 1.8), true).fillStyle(BOLT.core, 1).fillPoints(gem(0.42, r * 1.2), true);
  if (light) return;
  // A star that twinkles at the tip.
  const star = r * (0.9 + 0.5 * Math.sin(t * 22 + i * 1.7)), c = at(tip * 0.75);
  for (const a of [0, Math.PI / 2]) { const x = Math.cos(a + 0.4) * star, y = Math.sin(a + 0.4) * star; glow.lineStyle(0.28, BOLT.core, 0.9).lineBetween(c.x - x, c.y - y, c.x + x, c.y + y); }
  // Sparks winding round the tail on both sides.
  const len = tail[tail.length - 1].to;
  for (let k = 0; k < sparks; k++) {
    const f = (k + 1) / (sparks + 1), p = at(-len * f, Math.sin(t * 26 - f * 7 + (k % 2) * Math.PI) * r * 1.15);
    disc(glow.fillStyle(BOLT.light, 1 - f * 0.6), p.x, p.y, 0.42 * (1 - f * 0.4));
  }
}
