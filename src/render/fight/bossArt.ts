import type Phaser from 'phaser';
import { BIG } from '../../game/bosses';
import type { EnemyField } from '../../game/enemies';
import type { Vec2 } from '../../map/types';
import { disc } from './disc';

type G = Phaser.GameObjects.Graphics;
const RED = 0xff1744;
const ahead = (p: Vec2, a: number, m: number, side = 0): Vec2 => ({ x: p.x + Math.cos(a) * m - Math.sin(a) * side, y: p.y + Math.sin(a) * m + Math.cos(a) * side });
const ring = (g: G, p: Vec2, r: number, n = 24) => g.strokePoints(Array.from({ length: n + 1 }, (_, i) => ahead(p, (i / n) * Math.PI * 2, r)), false);

/** What giants and bosses are about to do, on the warnings layer: cones, glows, where shells and bombs land, the beam. */
export function drawBigWarnings(g: G, glow: G, t: number, f: EnemyField, up: Vec2): void {
  for (const e of f.enemies) {
    if (e.wind) {
      const k = 1 - e.wind.leftSec / BIG.giant.windSec;
      if (e.kind === 'turret') {
        const half = ((BIG.giant.fan - 1) / 2) * BIG.giant.fanStep + 0.06, cone = (m: number) => [e.pos, ahead(e.pos, e.wind!.dir - half, m), ahead(e.pos, e.wind!.dir, m), ahead(e.pos, e.wind!.dir + half, m)];
        g.fillStyle(RED, 0.14).fillPoints(cone(62), true); g.fillStyle(RED, 0.24).fillPoints(cone(62 * k), true); g.lineStyle(0.5, RED, 0.95).strokePoints(cone(62), true);
      } else { disc(g.fillStyle(0x00e5ff, 0.15 + 0.3 * k), e.pos.x, e.pos.y, 9); ring(g.lineStyle(0.8, 0x006064, 0.95), e.pos, 16 - 7 * k); }
    }
    if ((e.giant || e.maxHp !== undefined) && !(e.tower && e.idle) && e.hp !== undefined) giantBar(g, e.pos, e.hp, e.maxHp ?? e.hp, up, e.tower ? 8.5 : e.site !== undefined ? 11 : 13.5);
    if (e.kind === 'hq' && e.idle) { drawDome(g, glow, t, e.pos); continue; }
    const b = e.boss;
    if (!b) continue;
    for (const m of b.marks) {
      const k = 1 - Math.min(1, m.leftSec / m.ofSec), { x, y } = m.to;
      disc(g.fillStyle(0x000000, 0.12 + 0.25 * k), x, y, m.r * (0.4 + 0.6 * k));
      disc(g.fillStyle(RED, 0.12 + 0.2 * k), x, y, m.r);
      ring(g.lineStyle(0.5, RED, 0.95), m.to, m.r, 18); ring(g.lineStyle(0.35, 0xffffff, 0.8), m.to, Math.max(0.4, m.r * (1 - k)), 14);
      // The shell itself, coming straight down.
      const h = 26 * (1 - k), s = { x: x + up.x * h, y: y + up.y * h };
      if (h < 24) { disc(g.fillStyle(0x14191c, 1), s.x, s.y, 1.3); disc(g.fillStyle(0xff9100, 1), s.x + up.x * 1.4, s.y + up.y * 1.4, 0.7); }
    }
    if (b.beam) drawBeam(g, glow, t, e.pos, b.beam);
    if (e.kind === 'fortress' || e.kind === 'hq') {
      ring(g.lineStyle(0.5, RED, 0.5 + 0.3 * Math.sin(t * 5)), e.pos, BIG[e.kind].touchM + 1.2, 32);   // don't touch
      if (b.phase === 3) { const r = 4 + Math.sin(t * 12); disc(glow.fillStyle(0xff3d00, 0.55), e.pos.x, e.pos.y, r + 2.5); disc(glow.fillStyle(0xffff8d, 0.9), e.pos.x, e.pos.y, r * 0.6); }
    }
  }
}

function drawBeam(g: G, glow: G, t: number, p: Vec2, z: { dir: number; turn: 1 | -1; warnSec: number }) {
  const N = BIG.fortress, tip = ahead(p, z.dir, N.beamM), edge = Array.from({ length: 13 }, (_, i) => ahead(p, z.dir + z.turn * (i / 12) * N.beamTurn * N.beamSec, N.beamM));
  if (z.warnSec > 0) {
    // The whole slice it's going to sweep, and arrows for which way.
    g.fillStyle(0xffeb3b, 0.16 + 0.08 * Math.sin(t * 14)).fillPoints([p, ...edge], true);
    g.lineStyle(0.5, 0xff6f00, 0.9).strokePoints([p, ...edge], true);
    g.lineStyle(N.beamHalfW * 2, 0xff6f00, 0.45).lineBetween(p.x, p.y, tip.x, tip.y);
    g.lineStyle(1, 0xffffff, 0.95);
    for (let i = 1; i < 6; i++) { const a = z.dir + z.turn * (i / 6) * N.beamTurn * N.beamSec, at = (o: number, r: number) => ahead(p, a + z.turn * o, r); g.strokePoints([at(0, 33), at(0.07, 30), at(0, 27)], false); }
    return;
  }
  g.lineStyle(0.4, 0xff6f00, 0.6).strokePoints([p, tip], false);
  g.lineStyle(N.beamHalfW * 2, 0x4527a0, 0.75).lineBetween(p.x, p.y, tip.x, tip.y);
  glow.lineStyle(N.beamHalfW * 1.6, 0x7c4dff, 0.8).lineBetween(p.x, p.y, tip.x, tip.y);
  glow.lineStyle(0.9, 0xffffff, 1).lineBetween(p.x, p.y, tip.x, tip.y);
}

/** The headquarters' dome: nothing gets in while it's up. */
function drawDome(g: G, glow: G, t: number, p: Vec2) {
  const R = BIG.hq.domeM, k = 0.5 + 0.5 * Math.sin(t * 2);
  disc(g.fillStyle(0x0288d1, 0.24 + 0.05 * k), p.x, p.y, R);
  ring(g.lineStyle(1.1, 0x01579b, 0.9), p, R, 40); ring(glow.lineStyle(0.6, 0x80d8ff, 0.7 + 0.3 * k), p, R - 0.8, 40);
  // A ripple running out from the middle, and a mesh of panels.
  ring(glow.lineStyle(0.4, 0x40c4ff, 0.5 * (1 - ((t * 0.35) % 1))), p, R * ((t * 0.35) % 1), 32);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 6 + t * 0.05, q = ahead(p, a, R * 0.97), s = ahead(p, a + Math.PI, R * 0.97); g.lineStyle(0.25, 0xb3e5fc, 0.35).lineBetween(q.x, q.y, s.x, s.y); }
  for (const r of [0.45, 0.75]) ring(g.lineStyle(0.25, 0xb3e5fc, 0.35), p, R * r, 28);
}

/** A giant's (or a building's) health, over its head. */
function giantBar(g: G, p: Vec2, hp: number, max: number, up: Vec2, over: number) {
  const c = ahead(p, Math.atan2(up.y, up.x), over), side = Math.atan2(up.y, up.x) + Math.PI / 2, W = 8, at = (s: number, h: number) => ({ x: c.x + Math.cos(side) * s + up.x * h, y: c.y + Math.sin(side) * s + up.y * h });
  const box = (a: number, b: number, h: number) => [at(a, -h), at(b, -h), at(b, h), at(a, h)];
  g.fillStyle(0x1b1b1b, 0.95).fillPoints(box(-W - 0.5, W + 0.5, 1.5), true);
  g.fillStyle(0xff5252, 1).fillPoints(box(-W, -W + 2 * W * Math.max(0, Math.min(1, hp / max)), 1), true);
}
