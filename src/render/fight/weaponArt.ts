import type Phaser from 'phaser';
import type { Vec2 } from '../../map/types';
import { WEAPON, type Hole, type Power } from '../../game/weaponData';
import { dronesAt } from '../../game/weapons';
import { UFO, type Craft } from '../../game/flight';
import { BALL, SCIFI_TIERS, TIERS, type Arsenal, type Grab } from '../../game/arsenal';
import type { BShot } from '../../game/breakthrough';
import { FIT } from '../tankArt';
import { disc } from './disc';

type G = Phaser.GameObjects.Graphics;
/** Lightning still fading (`age`: seconds). */
export type Arc = { pts: Vec2[]; age: number };
export const ARC_SEC = 0.16;

/** The sci-fi weapon someone at `pos` has out: the laser's beam, or their drones. A solid core on `g` (glow alone washes out on the pale map), light on `glow`. */
export function drawPower(g: G, glow: G, t: number, pos: Vec2, heading: number, power: Power | null, beam: number): void {
  if (beam > 0) {
    const dir = { x: Math.cos(heading), y: Math.sin(heading) }, a = { x: pos.x + dir.x * 6 * FIT, y: pos.y + dir.y * 6 * FIT }, m = Math.max(beam, 6.5), b = { x: pos.x + dir.x * m, y: pos.y + dir.y * m }, w = 1 + 0.18 * Math.sin(t * 60);
    g.lineStyle(2 * w, 0xd5006d, 0.95).lineBetween(a.x, a.y, b.x, b.y); g.lineStyle(1.1 * w, 0xff80ab, 1).lineBetween(a.x, a.y, b.x, b.y); g.lineStyle(0.5, 0xffffff, 1).lineBetween(a.x, a.y, b.x, b.y);
    glow.lineStyle(5 * w, 0xff1744, 0.3).lineBetween(a.x, a.y, b.x, b.y);
    disc(disc(g.fillStyle(0xff4081, 1), b.x, b.y, 1.7 * w).fillStyle(0xffffff, 1), b.x, b.y, 0.9); disc(glow.fillStyle(0xff80ab, 0.5), b.x, b.y, 4 * w); disc(glow.fillStyle(0xff80ab, 0.5), a.x, a.y, 2.4 * w);
  }
  if (power?.kind === 'tesla') {
    // A crackling ring while you have it.
    const pts = Array.from({ length: 13 }, (_, i) => { const an = (i / 12) * Math.PI * 2, r = 7 * FIT + 0.7 * Math.sin(i * 5 + t * 40) * (i % 12 ? 1 : 0); return { x: pos.x + Math.cos(an) * r, y: pos.y + Math.sin(an) * r }; });
    glow.lineStyle(0.4, 0x82b1ff, 0.7).strokePoints(pts, false);
  }
  if (power?.kind !== 'drones' || (power.sec < 2 && Math.floor(t * 8) % 2)) return;
  for (const p of dronesAt(power, pos)) {
    disc(g.fillStyle(0x000000, 0.22), p.x + 0.8, p.y + 1.2, 1.5);
    for (let i = 0; i < 4; i++) { const an = Math.PI / 4 + (i * Math.PI) / 2, q = { x: p.x + Math.cos(an) * 1.7, y: p.y + Math.sin(an) * 1.7 }; g.lineStyle(0.45, 0x37474f, 1).lineBetween(p.x, p.y, q.x, q.y); disc(g.fillStyle(0xcfd8dc, 0.75), q.x, q.y, 0.85); }
    disc(disc(g.fillStyle(0x263238, 1), p.x, p.y, 1.25).fillStyle(0x00e5ff, 1), p.x, p.y, 0.6); disc(glow.fillStyle(0x18ffff, 0.35), p.x, p.y, 2.2);
  }
}

/** A zigzag along `pts`: dark blue under light blue under white, thinner as it fades. */
export function drawArc(g: G, glow: G, arc: Arc, rnd: () => number = Math.random): void {
  const k = 1 - arc.age / ARC_SEC;
  if (k <= 0) return;
  for (let i = 1; i < arc.pts.length; i++) {
    const a = arc.pts[i - 1], b = arc.pts[i], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, n = Math.max(3, Math.round(L / 2.5)), nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    const zig = Array.from({ length: n + 1 }, (_, j) => { const o = j === 0 || j === n ? 0 : (rnd() - 0.5) * 2.6; return { x: a.x + ((b.x - a.x) * j) / n + nx * o, y: a.y + ((b.y - a.y) * j) / n + ny * o }; });
    g.lineStyle(1.5 * k, 0x1a237e, 0.9).strokePoints(zig, false); g.lineStyle(0.9 * k, 0x40c4ff, 1).strokePoints(zig, false); g.lineStyle(0.4 * k, 0xffffff, 1).strokePoints(zig, false);
    glow.lineStyle(3 * k, 0x448aff, 0.35).strokePoints(zig, false); disc(glow.fillStyle(0x80d8ff, 0.6 * k), b.x, b.y, 2.8);
  }
}

/** Black holes: a dark ball on its way, then a black heart with rings turning into it. */
export function drawHoles(g: G, glow: G, t: number, holes: readonly Hole[]): void {
  const H = WEAPON.holes;
  for (const h of holes) {
    if (h.flySec > 0) {
      const k = 1 - h.flySec / H.flySec, x = h.from.x + (h.pos.x - h.from.x) * k, y = h.from.y + (h.pos.y - h.from.y) * k;
      disc(disc(g.fillStyle(0x7c4dff, 1), x, y, 1.7).fillStyle(0x12002b, 1), x, y, 1.2); continue;
    }
    const { x, y } = h.pos, k = 1 - Math.max(0, h.sec) / H.pullSec, grow = Math.min(1, k * 5), last = k > 0.85 ? (1 - k) / 0.15 : 1, r = (3 + 2 * k) * grow * last;
    disc(g.fillStyle(0x311b92, 0.16 * grow), x, y, H.r);
    for (let arm = 0; arm < 3; arm++) {
      const pts = Array.from({ length: 16 }, (_, i) => { const s = i / 15, an = arm * 2.094 - t * 7 + s * 3.4, d = r + (H.r - r) * s * grow; return { x: x + Math.cos(an) * d, y: y + Math.sin(an) * d }; });
      g.lineStyle(0.9, 0x651fff, 0.75).strokePoints(pts, false); glow.lineStyle(0.6, 0xb388ff, 0.6).strokePoints(pts, false);
    }
    disc(g.fillStyle(0xea80fc, 1), x, y, r + 0.9); disc(g.fillStyle(0x07000f, 1), x, y, r); disc(glow.fillStyle(0x7c4dff, 0.3), x, y, r * 2);
  }
}

/** What goes with a craft in the air: a jet's and a Starfighter's flames, or the UFO's beam and what it holds. */
export function drawCraft(g: G, glow: G, t: number, pos: Vec2, heading: number, craft: Craft | null, speed: number, grab: Grab | null): void {
  if (craft === 'jet' || craft === 'star') {
    const d = { x: Math.cos(heading), y: Math.sin(heading) }, n = { x: -d.y, y: d.x }, len = 3 + speed * 0.13 + 1.2 * Math.sin(t * 50), at = (back: number, side: number) => ({ x: pos.x + (n.x * side - d.x * back) * FIT, y: pos.y + (n.y * side - d.y * back) * FIT });
    for (const o of craft === 'jet' ? [0] : [-2.4, 0, 2.4])
      for (const [k, w, color] of craft === 'jet' ? [[1, 1.3, 0xff6d00], [0.6, 0.8, 0xffeb3b]] as const : [[1, 1, 0x00b0ff], [0.6, 0.6, 0xe0f7fa]] as const) {
        const tail = [at(6, o + w), at(6, o - w), at(6 + len * k, o)];
        g.fillStyle(color, 0.95).fillPoints(tail, true); glow.fillStyle(color, 0.35).fillPoints(tail, true);
      }
  }
  if (craft === 'ufo') {
    const r = UFO.reachM * (1 + 0.03 * Math.sin(t * 6));
    disc(g.fillStyle(0x76ff03, grab && !grab.to ? 0.3 : 0.12), pos.x, pos.y, r); g.lineStyle(0.4, 0x33691e, 0.6).strokePoints(Array.from({ length: 25 }, (_, i) => ({ x: pos.x + Math.cos((i / 24) * Math.PI * 2) * r, y: pos.y + Math.sin((i / 24) * Math.PI * 2) * r })), false);
    disc(glow.fillStyle(0xb2ff59, 0.12), pos.x, pos.y, r * ((t * 1.3) % 1));
  }
  if (grab?.to) {
    // Where it will come down.
    const { x, y } = grab.to, k = 1 - Math.max(0, grab.sec) / UFO.throwSec;
    disc(g.fillStyle(0x76ff03, 0.12 + 0.2 * k), x, y, UFO.blastR); g.lineStyle(0.7, 0x76ff03, 0.8).lineBetween(pos.x, pos.y, grab.at.x, grab.at.y);
  }
}

/** Under a sci-fi ride: the glow it hovers on, or the Mech's two feet stepping. `air`: it's flying something else. */
export function drawRide(g: G, glow: G, t: number, pos: Vec2, heading: number, a: Pick<Arsenal, 'tier' | 'scifi'>, air: boolean): void {
  const ride = a.scifi[a.tier] && !air ? SCIFI_TIERS[TIERS[a.tier]] : undefined;
  if (!ride) return;
  const d = { x: Math.cos(heading), y: Math.sin(heading) }, n = { x: -d.y, y: d.x }, at = (along: number, side: number) => ({ x: pos.x + (d.x * along + n.x * side) * FIT, y: pos.y + (d.y * along + n.y * side) * FIT });
  if (ride.hovers) {
    disc(g.fillStyle(0x000000, 0.2), pos.x, pos.y, (ride.balls ? 6.5 : 4.5) * FIT);
    for (const [al, side] of ride.balls ? [[-3, -4], [3, -4], [-3, 4], [3, 4]] : [[-3.5, 0], [3.5, 0]]) { const p = at(al, side), r = (2.6 + 0.4 * Math.sin(t * 14 + al)) * FIT; disc(g.fillStyle(0x18ffff, 0.4), p.x, p.y, r); disc(glow.fillStyle(0x18ffff, 0.25), p.x, p.y, r * 1.3); }
  }
  if (ride.stomps) {
    // Its feet stay in step with the way it has come, whatever its speed.
    const step = Math.sin((pos.x * d.x + pos.y * d.y) * 0.55) * 3;
    disc(g.fillStyle(0x000000, 0.22), pos.x, pos.y, 6 * FIT);
    for (const side of [-1, 1]) { const heel = at(side * step - 2, side * 3.2), toe = at(side * step + 3, side * 3.2); g.lineStyle(3.4 * FIT, 0x14191c, 1).lineBetween(heel.x, heel.y, toe.x, toe.y); g.lineStyle(2.4 * FIT, 0x607d8b, 1).lineBetween(heel.x, heel.y, toe.x, toe.y); }
  }
}
/** How big a jumping Mech looks: `left` of `of` seconds of its dash to go. */
export const jumpScale = (left: number, of: number): number => 1 + 0.45 * Math.sin(Math.PI * Math.max(0, Math.min(1, left / of)));

/** The Hover tank's plasma balls. */
export function drawBalls(g: G, glow: G, t: number, shots: readonly Pick<BShot, 'pos' | 'ball'>[]): void {
  for (const s of shots) {
    if (!s.ball) continue;
    const { x, y } = s.pos, r = 2.7 + 0.35 * Math.sin(t * 30 + x);
    disc(glow.fillStyle(0xd500f9, 0.25), x, y, BALL.r); disc(disc(disc(g.fillStyle(0x4a0072, 1), x, y, r + 0.5).fillStyle(0xd500f9, 1), x, y, r).fillStyle(0xffffff, 0.95), x, y, r * 0.45);
  }
}
