import type Phaser from 'phaser';
import { dashing, type Abilities } from '../game/abilities';
import type { Vec2 } from '../map/types';
import { FIT } from './tankArt';

/** The dash's streaks, Deflect's shield and the shots it sent back (the decoy is a sprite; the rest are one-off effects). */
export function drawAbilities(g: Phaser.GameObjects.Graphics, t: number, ab: Abilities, me: { pos: Vec2; heading: number }): void {
  const { x, y } = me.pos, dx = Math.cos(me.heading), dy = Math.sin(me.heading);
  if (dashing(ab)) {
    // Streaks trailing behind, the middle ones longest.
    for (let i = -2; i <= 2; i++) {
      const o = i * 1.3 * FIT, from = (5 - Math.abs(i) * 0.6) * FIT, len = 13 - Math.abs(i) * 3 + 2 * Math.sin(t * 40 + i);
      const at = (back: number) => [x - dx * back - dy * o, y - dy * back + dx * o] as const;
      g.lineStyle(0.9, i % 2 ? 0x40c4ff : 0xffffff, 0.85).lineBetween(...at(from), ...at(from + len));
    }
  }
  if (ab.deflectSec > 0) {
    const pulse = 8 * FIT + 0.4 * Math.sin(t * 30);
    g.fillStyle(0x80d8ff, 0.22).fillCircle(x, y, pulse);
    g.lineStyle(1, 0x00b0ff, 0.95).strokeCircle(x, y, pulse);
    g.lineStyle(0.4, 0xffffff, 1).strokeCircle(x, y, pulse - 0.7);
  }
  for (const b of ab.bounces) {
    g.fillStyle(0x00b0ff, 0.45).fillCircle(b.pos.x, b.pos.y, 2);
    g.fillStyle(0xffffff, 1).fillCircle(b.pos.x, b.pos.y, 0.9);
  }
}
