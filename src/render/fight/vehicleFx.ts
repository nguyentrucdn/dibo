import type Phaser from 'phaser';
import type { Vec2 } from '../../map/types';
import type { Vehicle } from '../../game/vehicle';
import type { Effects } from '../effects';
import type { Blasts } from './blasts';
import { FIT } from '../tankArt';
import { disc } from './disc';
import { FX, pushCapped } from './fxRules';

const SHADOW_DEPTH = 5.7, MARK_DEPTH = 3.9, BEAM_DEPTH = 5.5, BEAM_SEC = 1, SMOKE_DEPTH = 5.45, PUFF_SEC = 1.1, MAX_PUFFS = 24;
/** Marks appear past this turn rate (rad/s) at this speed (m/s), a stretch every MARK_M. */
const SKID_TURN = 1.5, SKID_SPEED = 8, MARK_M = 1.4;

/** What your vehicle does to the road: a shadow, dust, marks, crash sparks, smoke on its last heart, and the upgrade beam. */
export class VehicleFx {
  private shadow: Phaser.GameObjects.Graphics;
  private ground: Phaser.GameObjects.Graphics;
  private beamG: Phaser.GameObjects.Graphics;
  private marks: { a: Vec2; b: Vec2; tracks: boolean; age: number }[] = [];
  private beams: { p: Vec2; age: number }[] = [];
  private last: { pos: Vec2; heading: number; speed: number; from: Vec2 | null } | null = null;
  private dustIn = 0;
  /** Dark smoke from the back on your last heart: solid puffs, so you notice it. */
  private smokeG: Phaser.GameObjects.Graphics;
  private puffs: { p: Vec2; side: number; age: number }[] = [];
  private puffIn = 0;

  constructor(scene: Phaser.Scene, private readonly fx: Effects, private readonly blasts: Blasts) {
    this.shadow = scene.add.graphics().setDepth(SHADOW_DEPTH);
    this.ground = scene.add.graphics().setDepth(MARK_DEPTH);
    this.smokeG = scene.add.graphics().setDepth(SMOKE_DEPTH);
    this.beamG = scene.add.graphics().setDepth(BEAM_DEPTH);
  }

  upgrade(p: Vec2): void { this.beams.push({ p: { ...p }, age: 0 }); }
  /** Dropped back a vehicle: parts fly off. */
  lost(p: Vec2): void { this.blasts.wreck(p, 9); this.fx.emit('smoke', 6, p); }

  update(dt: number, v: Vehicle, o: { offroad: boolean; tracks: boolean; dashing: boolean; lastHeart: boolean; visible: boolean }): void {
    const { pos, heading, speed } = v, was = this.last, up = this.fx.up, c = Math.cos(heading), s = Math.sin(heading);
    const g = this.shadow.clear();
    if (o.visible) {
      // The body's outline, pushed a little down and to the side on screen.
      const half = 3 * FIT, a = { x: pos.x - c * half, y: pos.y - s * half }, b = { x: pos.x + c * half, y: pos.y + s * half }, dx = -up.x * 1.3 - up.y * 1.1, dy = -up.y * 1.3 + up.x * 1.1, R = 2.7 * FIT;
      const arc = (q: Vec2, from: number) => Array.from({ length: 9 }, (_, i) => { const t = from + (i / 8) * Math.PI; return { x: q.x + dx + Math.cos(t) * R, y: q.y + dy + Math.sin(t) * R }; });
      g.fillStyle(0x2b1d0e, 0.3).fillPoints([...arc(b, heading - Math.PI / 2), ...arc(a, heading + Math.PI / 2)], true);
    }
    const turn = was && dt > 0 ? Math.abs(Math.atan2(Math.sin(heading - was.heading), Math.cos(heading - was.heading))) / dt : 0;
    const skid = o.visible && (o.dashing || (turn > SKID_TURN && Math.abs(speed) > SKID_SPEED));
    let from = skid ? was?.from ?? { ...pos } : null;
    if (from && Math.hypot(pos.x - from.x, pos.y - from.y) >= MARK_M) {
      if (Math.hypot(pos.x - from.x, pos.y - from.y) < 12) pushCapped(this.marks, { a: from, b: { ...pos }, tracks: o.tracks, age: 0 }, FX.maxMarks);
      from = { ...pos };
    }
    // A wall throws you back: sparks off the nose.
    if (o.visible && was && was.speed > 4 && speed < 0) { const nose = { x: pos.x + c * 5 * FIT, y: pos.y + s * 5 * FIT }; this.fx.sparks(nose, 0xffcc80, 16); this.fx.spray(nose, heading + Math.PI, 0xffa726, 8); }
    this.last = { pos: { ...pos }, heading, speed, from };
    this.dustIn -= dt;
    if (o.visible && this.dustIn <= 0) {
      const tail = { x: pos.x - c * 5 * FIT, y: pos.y - s * 5 * FIT };
      this.dustIn = this.fx.light ? 0.12 : 0.05;
      if (o.offroad && Math.abs(speed) > 4) this.fx.spray(tail, heading + Math.PI, 0xc9b18a, 2);
    }
    this.puffIn -= dt;
    if (o.visible && o.lastHeart && this.puffIn <= 0) { this.puffIn = this.fx.light ? 0.2 : 0.1; pushCapped(this.puffs, { p: { x: pos.x - c * 6 * FIT, y: pos.y - s * 6 * FIT }, side: (Math.random() - 0.5) * 2, age: 0 }, MAX_PUFFS); }
    const w = this.smokeG.clear();
    this.puffs = this.puffs.filter(q => (q.age += dt) < PUFF_SEC);
    for (const q of this.puffs) {
      const k = q.age / PUFF_SEC, rise = 11 * k, drift = q.side * 2.5 * k;
      disc(w.fillStyle(k < 0.35 ? 0x37474f : 0x607d8b, 0.85 * (1 - k)), q.p.x + up.x * rise - up.y * drift, q.p.y + up.y * rise + up.x * drift, 1.6 + 2.4 * k);
    }
    if (o.visible && o.lastHeart) this.blasts.flicker({ x: pos.x - c * 6.5 * FIT, y: pos.y - s * 6.5 * FIT }, dt, 0.8);

    const m = this.ground.clear();
    this.marks = this.marks.filter(k => (k.age += dt) < FX.markSec);
    for (const k of this.marks) {
      const L = Math.hypot(k.b.x - k.a.x, k.b.y - k.a.y) || 1, nx = -(k.b.y - k.a.y) / L, ny = (k.b.x - k.a.x) / L, a = 0.42 * Math.min(1, (FX.markSec - k.age) / 1.5);
      for (const side of [-1.7 * FIT, 1.7 * FIT]) {
        const p = { x: k.a.x + nx * side, y: k.a.y + ny * side }, q = { x: k.b.x + nx * side, y: k.b.y + ny * side };
        m.lineStyle(k.tracks ? 1.3 : 0.75, 0x2f2a26, a).lineBetween(p.x, p.y, q.x, q.y);
        if (k.tracks) m.lineStyle(0.5, 0x2f2a26, a).lineBetween(p.x - nx * 1.1, p.y - ny * 1.1, p.x + nx * 1.1, p.y + ny * 1.1);
      }
    }
    const beam = this.beamG.clear();
    this.beams = this.beams.filter(b => (b.age += dt) < BEAM_SEC);
    for (const b of this.beams) {
      const k = b.age / BEAM_SEC, w = 7 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - k * k), a = 1 - k;
      const at = (sx: number, uy: number) => ({ x: pos.x - up.y * sx + up.x * uy, y: pos.y + up.x * sx + up.y * uy });
      for (const [f, color, al] of [[1, 0xffd54f, 0.35], [0.6, 0xfff59d, 0.5], [0.25, 0xffffff, 0.9]] as const) beam.fillStyle(color, al * a).fillPoints([at(-w * f, -2), at(w * f, -2), at(w * f, 120), at(-w * f, 120)], true);
      if (Math.random() < dt * 60) this.fx.spray(at((Math.random() - 0.5) * 10, 0), Math.atan2(up.y, up.x), 0xffd740, 1);
    }
  }
}
