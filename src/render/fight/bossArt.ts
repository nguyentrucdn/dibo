import type Phaser from 'phaser';
import { BIG, tookOff, touchOf } from '../../game/bosses';
import { KIND, isHq } from '../../game/bossKinds';
import type { EnemyField } from '../../game/enemies';
import type { Vec2 } from '../../map/types';
import { disc } from './disc';

type G = Phaser.GameObjects.Graphics;
const RED = 0xff1744;
const ahead = (p: Vec2, a: number, m: number, side = 0): Vec2 => ({ x: p.x + Math.cos(a) * m - Math.sin(a) * side, y: p.y + Math.sin(a) * m + Math.cos(a) * side });
const ring = (g: G, p: Vec2, r: number, n = 24) => g.strokePoints(Array.from({ length: n + 1 }, (_, i) => ahead(p, (i / n) * Math.PI * 2, r)), false);

/** What giants and bosses are about to do, on the warnings layer: cones, glows, where shells and bombs land, the beam. `up`: which way is up on the screen; null: painted on a 3D street, where what stands up is drawn by others. */
export function drawBigWarnings(g: G, glow: G, t: number, f: EnemyField, up: Vec2 | null): void {
  for (const e of f.enemies) {
    if (e.wind) {
      const k = 1 - e.wind.leftSec / BIG.giant.windSec;
      if (e.kind === 'turret') {
        const half = ((BIG.giant.fan - 1) / 2) * BIG.giant.fanStep + 0.06, cone = (m: number) => [e.pos, ahead(e.pos, e.wind!.dir - half, m), ahead(e.pos, e.wind!.dir, m), ahead(e.pos, e.wind!.dir + half, m)];
        g.fillStyle(RED, 0.14).fillPoints(cone(62), true); g.fillStyle(RED, 0.24).fillPoints(cone(62 * k), true); g.lineStyle(0.5, RED, 0.95).strokePoints(cone(62), true);
      } else { disc(g.fillStyle(0x00e5ff, 0.15 + 0.3 * k), e.pos.x, e.pos.y, 9); ring(g.lineStyle(0.8, 0x006064, 0.95), e.pos, 16 - 7 * k); }
    }
    if (up && (e.giant || e.maxHp !== undefined) && !(e.tower && e.idle) && e.hp !== undefined) giantBar(g, e.pos, e.hp, e.maxHp ?? e.hp, up, e.tower ? 8.5 : e.site !== undefined ? 11 : 13.5);
    if (e.kind === 'eggSac' && e.open) { const k = 1 - e.open / KIND.hive.swellSec; ring(g.lineStyle(0.6, 0xaeea00, 0.95), e.pos, 5 + 2.5 * k + 0.6 * Math.sin(t * 24), 20); disc(glow.fillStyle(0xaeea00, 0.25 + 0.4 * k), e.pos.x, e.pos.y, 4.5); }
    if (up && e.kind === 'siloHatch' && !e.idle && e.open) drawOpenHatch(g, glow, t, e.pos, e.open);
    if (isHq(e.kind) && e.idle) { drawDome(g, glow, t, e.pos); continue; }
    const b = e.boss;
    if (!b) continue;
    if (up && b.dig && e.locked && b.dig.state === 'under') drawMound(g, t, e.pos, b.heading);
    if (b.spiral && b.spiral.left === KIND.mothership.spiral) { const k = 1 - b.spiral.inSec / KIND.mothership.windSec; ring(g.lineStyle(0.8, 0xaa00ff, 0.95), e.pos, 20 - 8 * k, 30); disc(glow.fillStyle(0xe040fb, 0.2 + 0.4 * k), e.pos.x, e.pos.y, 9); }
    for (const m of b.marks) {
      const k = 1 - Math.min(1, m.leftSec / m.ofSec), { x, y } = m.to;
      disc(g.fillStyle(0x000000, 0.12 + 0.25 * k), x, y, m.r * (0.4 + 0.6 * k));
      disc(g.fillStyle(RED, 0.12 + 0.2 * k), x, y, m.r);
      ring(g.lineStyle(0.5, RED, 0.95), m.to, m.r, 18); ring(g.lineStyle(0.35, 0xffffff, 0.8), m.to, Math.max(0.4, m.r * (1 - k)), 14);
      // The shell itself, coming straight down.
      if (!up) continue;
      const h = 26 * (1 - k), s = { x: x + up.x * h, y: y + up.y * h };
      if (h < 24) { disc(g.fillStyle(0x14191c, 1), s.x, s.y, 1.3); disc(g.fillStyle(0xff9100, 1), s.x + up.x * 1.4, s.y + up.y * 1.4, 0.7); }
    }
    if (b.beam) drawBeam(g, glow, t, e.pos, b.beam);
    if (e.kind === 'fortress' || (e.kind === 'driller' && !e.locked) || e.kind === 'walker' || (isHq(e.kind) && !tookOff(e))) {
      ring(g.lineStyle(0.5, RED, 0.5 + 0.3 * Math.sin(t * 5)), e.pos, touchOf(e.kind) + 1.2, 32);   // don't touch
      if (up && b.phase === 3) { const r = 4 + Math.sin(t * 12); disc(glow.fillStyle(0xff3d00, 0.55), e.pos.x, e.pos.y, r + 2.5); disc(glow.fillStyle(0xffff8d, 0.9), e.pos.x, e.pos.y, r * 0.6); }
    }
  }
}

/** An open silo hatch: a burning shaft with a missile in it, and how long it stays open. */
function drawOpenHatch(g: G, glow: G, t: number, p: Vec2, sec: number) {
  disc(g.fillStyle(0x0b0e10, 1), p.x, p.y, 4.2); ring(g.lineStyle(0.5, 0xffc400, 1), p, 4.3, 18);
  disc(glow.fillStyle(0xff6d00, 0.55 + 0.2 * Math.sin(t * 16)), p.x, p.y, 3.9);
  disc(g.fillStyle(0xeceff1, 1), p.x, p.y, 2.1); disc(g.fillStyle(0xd50000, 1), p.x, p.y, 1.4); disc(g.fillStyle(0xffffff, 0.85), p.x - 0.4, p.y - 0.5, 0.45);
  const n = Math.max(2, Math.round((sec / KIND.silo.openSec) * 24));
  g.lineStyle(0.7, 0x76ff03, 1).strokePoints(Array.from({ length: n + 1 }, (_, i) => ahead(p, -Math.PI / 2 + (i / 24) * Math.PI * 2, 6.6)), false);
}

/** The Driller on its way below: a heap of earth, cracks, and stones thrown up. */
function drawMound(g: G, t: number, p: Vec2, dir: number) {
  for (let i = 5; i >= 1; i--) { const q = ahead(p, dir + Math.PI, i * 4, Math.sin(i * 2.1) * 0.8); disc(g.fillStyle(0x5d4037, 0.55 - i * 0.08), q.x, q.y, 3.4 - i * 0.3); }
  disc(g.fillStyle(0x4e342e, 0.95), p.x, p.y, 5); disc(g.fillStyle(0x795548, 1), p.x, p.y, 3.8); disc(g.fillStyle(0xa1887f, 1), p.x, p.y, 2);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + t * 7, q = ahead(p, a, 3 + ((t * 9 + i * 1.7) % 3)); disc(g.fillStyle(0x3e2723, 1), q.x, q.y, 0.6); }
}

/** The Walker's legs, two pairs in turn: hip, knee, foot. */
export function drawLegs(g: G, p: Vec2, dir: number, stride: number): void {
  for (const [i, x, s] of [[0, 1, 1], [1, 1, -1], [1, -1, 1], [0, -1, -1]] as const) {
    const sw = Math.sin(stride * 0.45 + i * Math.PI) * 2.6, hip = ahead(p, dir, x * 4, s * 5), knee = ahead(p, dir, x * 8 + sw * 0.6, s * 10.5), foot = ahead(p, dir, x * 11 + sw, s * 14.5);
    disc(g.fillStyle(0x000000, 0.25), foot.x + 0.8, foot.y + 0.8, 2.6);
    g.lineStyle(2.6, 0x1d2410, 1).strokePoints([hip, knee, foot], false); g.lineStyle(1.6, 0x7c8757, 1).strokePoints([hip, knee, foot], false);
    disc(g.fillStyle(0x37474f, 1), knee.x, knee.y, 1.5); disc(g.fillStyle(0x1d2410, 1), foot.x, foot.y, 2.3); disc(g.fillStyle(0x8f9a66, 1), foot.x, foot.y, 1.6);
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
