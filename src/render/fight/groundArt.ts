import type Phaser from 'phaser';
import { PUDDLE_R, ROAR_M, SKILL_CUE_SEC, SKILL_OF } from '../../game/battle/battle';
import type { BattlePlayer, Puddle } from '../../game/battle/types';
import type { Vec2 } from '../../map/types';

type G = Phaser.GameObjects.Graphics;
/** Slime goo: wobbly green pools that fade out in their last second. */
export function drawPuddles(g: G, t: number, puddles: readonly Puddle[]): void {
  for (const [i, pd] of puddles.entries()) {
    const a = Math.min(1, pd.ttl), { x, y } = pd.pos;
    g.fillStyle(0x7cb342, 0.45 * a).fillCircle(x, y, PUDDLE_R);
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + i, r = PUDDLE_R * (0.55 + 0.08 * Math.sin(t * 2 + k + i));
      g.fillStyle(0x9ccc65, 0.5 * a).fillCircle(x + Math.cos(ang) * r, y + Math.sin(ang) * r, PUDDLE_R * 0.35);
    }
    g.fillStyle(0xdcedc8, 0.5 * a).fillCircle(x - PUDDLE_R * 0.3, y - PUDDLE_R * 0.3, 1.2);
  }
}

/** A web wrapped over a stuck tank: spokes and rings, fading as it wears off. */
export function drawStuck(g: G, pos: Vec2, leftSec: number): void {
  const a = Math.min(1, leftSec / 0.4) * 0.85, R = 6.5;
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    g.lineStyle(0.35, 0xffffff, a).lineBetween(pos.x, pos.y, pos.x + Math.cos(ang) * R, pos.y + Math.sin(ang) * R);
  }
  for (const r of [2.2, 4.2, 6.2]) g.lineStyle(0.3, 0xffffff, a).strokeCircle(pos.x, pos.y, r);
}

/** What skills look like to everyone: a roar ring, a charging brute's dust, dizzy stars over a stunned tank (`up`: null on a 3D street, where the stars are drawn by others). */
export function drawSkillCues(g: G, t: number, players: readonly BattlePlayer[], up: Vec2 | null): void {
  for (const p of players) {
    if (p.respawnSec > 0) continue;
    const { x, y } = p.pos;
    if (p.role === 'attacker' && p.look && p.skillSec > 0) {
      const skill = SKILL_OF[p.look];
      if (skill === 'roar') {
        const k = 1 - p.skillSec / SKILL_CUE_SEC;
        g.lineStyle(1.2, 0xffffff, 0.8 * (1 - k)).strokeCircle(x, y, 4 + k * (ROAR_M - 4));
        g.lineStyle(0.6, 0xff7043, 0.7 * (1 - k)).strokeCircle(x, y, 2 + k * (ROAR_M - 6));
      } else if (skill === 'charge') {
        for (let i = 0; i < 6; i++) {
          const a = t * 6 + (i / 6) * Math.PI * 2, r = 6 + Math.sin(t * 20 + i) * 0.8;
          g.fillStyle(0xd7ccc8, 0.7).fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.3);
        }
        g.lineStyle(0.6, 0xff9800, 0.8).strokeCircle(x, y, 6.5);
      }
    }
    if (p.role === 'defender' && p.stuckSec > 0) drawStuck(g, p.pos, p.stuckSec);
    if (up && p.role === 'defender' && p.stunSec > 0) {
      const cx = x + up.x * 7, cy = y + up.y * 7;
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i / 3) * Math.PI * 2, sx = cx + Math.cos(a) * 3, sy = cy + Math.sin(a) * 1.4;
        const star = Array.from({ length: 10 }, (_, j) => { const b = -Math.PI / 2 + (j * Math.PI) / 5, r = j % 2 ? 0.45 : 1.1; return { x: sx + Math.cos(b) * r, y: sy + Math.sin(b) * r }; });
        g.fillStyle(0xffeb3b, 1).fillPoints(star, true);
      }
    }
  }
}
