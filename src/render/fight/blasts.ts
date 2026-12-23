import type Phaser from 'phaser';
import type { Vec2 } from '../../map/types';
import type { Effects } from '../effects';
import { disc } from './disc';
import { FX, pushCapped } from './fxRules';

type Piece = { p: Vec2; v: Vec2; z: number; vz: number; bounced: boolean; rot: number; spin: number; size: number; color: number; age: number };
type Fire = { p: Vec2; age: number; sec: number; seed: number; puff: number };
const PIECE_SEC = 1.4, GRAVITY = 60, MAX_PIECES = 60;
/** A fireball's layers, from the dark rim to the white heart: how big, and what colour. Solid, as glow washes out on the pale map. */
const LAYERS = [[1.12, 0x4e2a1a], [1, 0xd84315], [0.78, 0xff8f00], [0.52, 0xffeb3b], [0.28, 0xffffff]] as const;
const FIRE_DEPTH = 5.45, BLAST_DEPTH = 5.5;
const WRECK = [0x37474f, 0x263238, 0x546e7a, 0x5d4037, 0xffb300];

/** Explosions in three sizes, and the fires they leave. Fire is only for show: small, on wrecks, and it hurts nobody. */
export class Blasts {
  private fireG: Phaser.GameObjects.Graphics;
  private g: Phaser.GameObjects.Graphics;
  private fires: Fire[] = [];
  private flames: { p: Vec2; h: number }[] = [];
  private pieces: Piece[] = [];
  private balls: { p: Vec2; r: number; sec: number; age: number; blobs: { a: number; d: number; r: number }[] }[] = [];
  /** Smoke still rising from a huge blast. */
  private columns: { p: Vec2; age: number; next: number }[] = [];
  private t = 0;

  constructor(scene: Phaser.Scene, private readonly fx: Effects) {
    this.fireG = scene.add.graphics().setDepth(FIRE_DEPTH);
    this.g = scene.add.graphics().setDepth(BLAST_DEPTH);
  }

  /** A shell landing, a missile. */
  small(p: Vec2): void { this.ball(p, 5, 0.4); this.fx.emit('fire', 22, p); this.fx.emit('smoke', 8, p); this.fx.sparks(p, 0xffd54f, 10); this.fx.shockwave(p, 14, 0xffb74d, 2); }

  /** A shooter destroyed: wreck pieces fly. */
  medium(p: Vec2): void {
    this.ball(p, 9, 0.55);
    this.fx.emit('fire', 40, p); this.fx.emit('smoke', 16, p); this.fx.sparks(p, 0xffd54f, 22); this.fx.emit('debris', 10, p);
    this.fx.shockwave(p, 22, 0xffb74d, 2.4);
    this.wreck(p, 7);
  }

  /** A bomb, the King, the castle's tower: `r` is how far it reaches (m). */
  huge(p: Vec2, r: number): void {
    this.ball(p, r * 1.15, 0.75);
    this.fx.emit('fire', 60, p); this.fx.sparks(p, 0xfff176, 30); this.fx.emit('debris', 16, p);
    this.fx.shockwave(p, r * 2, 0xff7043, 3.4); this.fx.shockwave(p, r * 1.3, 0xfff59d, 2);
    // A ring of dust rolling out, and a column of smoke going up.
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; this.fx.emit('smoke', 1, { x: p.x + Math.cos(a) * r * 0.7, y: p.y + Math.sin(a) * r * 0.7 }); }
    pushCapped(this.columns, { p: { ...p }, age: 0, next: 0 }, 4);
    this.wreck(p, 10);
  }

  /** Parts of a machine thrown out, bouncing once. */
  wreck(p: Vec2, n: number, colors: readonly number[] = WRECK): void {
    for (let i = 0; i < (this.fx.light ? Math.ceil(n / 2) : n); i++) {
      const a = Math.random() * Math.PI * 2, sp = 8 + Math.random() * 16;
      pushCapped(this.pieces, {
        p: { ...p }, v: { x: Math.cos(a) * sp, y: Math.sin(a) * sp }, z: 1, vz: 14 + Math.random() * 12, bounced: false,
        rot: Math.random() * 6, spin: (Math.random() - 0.5) * 20, size: 0.7 + Math.random() * 1.1, color: colors[i % colors.length], age: 0,
      }, MAX_PIECES);
    }
  }

  /** Something burns here for a while. */
  burn(p: Vec2, sec = FX.fireSec): void { pushCapped(this.fires, { p: { ...p }, age: 0, sec, seed: Math.random() * 10, puff: 0 }, FX.maxFires); }

  /** A lick of flame for this frame only (`strength` 0–1): call it every frame while something smoulders. */
  flicker(p: Vec2, dt: number, strength: number): void {
    if (Math.sin(this.t * 3 + p.x) > 0.2) this.flames.push({ p: { ...p }, h: 4 * strength });
    if (Math.random() < dt * 5 * strength) this.fx.smokeAt(p);
  }

  /** A steady flame for this frame only. */
  torch(p: Vec2, h: number): void { this.flames.push({ p: { ...p }, h }); }

  private ball(p: Vec2, r: number, sec: number) {
    const blobs = Array.from({ length: this.fx.light ? 6 : 10 }, (_, i) => ({ a: (i / 10) * Math.PI * 2 + Math.random(), d: i ? 0.35 + Math.random() * 0.35 : 0, r: i ? 0.38 + Math.random() * 0.22 : 0.6 }));
    pushCapped(this.balls, { p: { ...p }, r, sec, age: 0, blobs }, 8);
  }

  /** Tongues of flame standing up on screen: red outside, orange, then a yellow heart. */
  private flame(p: Vec2, h: number, seed: number) {
    const g = this.fireG, up = this.fx.up, side = { x: -up.y, y: up.x };
    const at = (s: number, u: number) => ({ x: p.x + side.x * s + up.x * u, y: p.y + side.y * s + up.y * u });
    const base = at(0, 0.2);
    disc(g.fillStyle(0xff6d00, 0.2), base.x, base.y, h * 0.8);
    for (let i = -1; i <= 1; i++) {
      const s = i * h * 0.32, tall = h * (i ? 0.62 : 1) * (0.8 + 0.2 * Math.sin(this.t * 13 + seed + i * 2)), lean = h * 0.18 * Math.sin(this.t * 7 + seed + i), w = h * 0.3;
      for (const [k, color] of [[1, 0xe64a19], [0.7, 0xff9800], [0.4, 0xfff176]] as const) {
        g.fillStyle(color, 0.92).fillPoints([at(s - w * k, 0.35 * h * k * 0.6), at(s - w * k * 0.6, 0), at(s + w * k * 0.6, 0), at(s + w * k, 0.35 * h * k * 0.6), at(s + w * k * 0.35 + lean * k * 0.5, tall * k * 0.65), at(s + lean * k, tall * k)], true);
      }
    }
  }

  update(dt: number): void {
    this.t += dt;
    this.fireG.clear();
    const g = this.g.clear(), up = this.fx.up;
    this.fires = this.fires.filter(f => (f.age += dt) < f.sec);
    for (const f of this.fires) {
      const k = Math.min(1, f.age / 0.2, (f.sec - f.age) / 1);
      // The wreck it burns on, then the flames.
      disc(this.fireG.fillStyle(0x1f1a17, 0.85 * k), f.p.x, f.p.y, 3.5, 0.65);
      this.flame({ x: f.p.x - up.y * 1.8, y: f.p.y + up.x * 1.8 }, 4.5 * k, f.seed + 3); this.flame({ x: f.p.x + up.y * 1.7, y: f.p.y - up.x * 1.7 }, 5 * k, f.seed + 5); this.flame(f.p, 7.5 * k, f.seed);
      f.puff -= dt;
      if (f.puff > 0) continue;
      f.puff = this.fx.light ? 0.4 : 0.2;
      this.fx.emit('smoke', 1, { x: f.p.x + up.x * 8, y: f.p.y + up.y * 8 });
      if (!this.fx.light) this.fx.spray(f.p, Math.atan2(up.y, up.x), 0xffab40, 1);   // embers
    }
    for (const f of this.flames) this.flame(f.p, f.h, f.p.x);
    this.flames = [];
    this.columns = this.columns.filter(c => (c.age += dt) < 1.2);
    for (const c of this.columns) {
      c.next -= dt;
      if (c.next > 0) continue;
      c.next = this.fx.light ? 0.14 : 0.07;
      const lift = c.age * 16;
      this.fx.emit('smoke', 1, { x: c.p.x + up.x * lift + (Math.random() - 0.5) * 3, y: c.p.y + up.y * lift + (Math.random() - 0.5) * 3 });
    }
    // Fireballs: puffs that swell and tumble outward, their hot middle shrinking until only the dark rim is left.
    this.balls = this.balls.filter(b => (b.age += dt) < b.sec);
    for (const b of this.balls) {
      const k = b.age / b.sec, swell = 0.45 + 0.55 * (1 - (1 - k) ** 3), a = k < 0.65 ? 1 : (1 - k) / 0.35;
      for (const [size, color] of LAYERS) {
        const left = size > 0.9 ? 1 : Math.max(0, 1 - k / (0.35 + size * 0.7));
        if (left <= 0) continue;
        g.fillStyle(color, a);
        for (const o of b.blobs) { const d = b.r * o.d * swell * (1 + 0.5 * k); disc(g, b.p.x + Math.cos(o.a) * d + up.x * k * b.r * 0.25, b.p.y + Math.sin(o.a) * d + up.y * k * b.r * 0.25, b.r * o.r * size * swell * left); }
      }
    }
    this.pieces = this.pieces.filter(q => (q.age += dt) < PIECE_SEC);
    for (const q of this.pieces) {
      if (q.z > 0 || !q.bounced) {
        q.p = { x: q.p.x + q.v.x * dt, y: q.p.y + q.v.y * dt };
        q.vz -= GRAVITY * dt; q.z += q.vz * dt; q.rot += q.spin * dt;
        if (q.z <= 0) {
          q.z = 0;
          if (!q.bounced) { q.bounced = true; q.vz = Math.abs(q.vz) * 0.4; q.z = 0.01; q.v = { x: q.v.x * 0.5, y: q.v.y * 0.5 }; }
        }
      }
      const a = Math.min(1, (PIECE_SEC - q.age) / 0.4), x = q.p.x + up.x * q.z, y = q.p.y + up.y * q.z;
      disc(g.fillStyle(0x000000, 0.25 * a), q.p.x, q.p.y, q.size * 0.6);
      const pts = [0, 1.7, 3, 4.6].map((o, i) => ({ x: x + Math.cos(q.rot + o) * q.size * (i % 2 ? 0.7 : 1), y: y + Math.sin(q.rot + o) * q.size * (i % 2 ? 0.7 : 1) }));
      g.fillStyle(q.color, a).lineStyle(0.2, 0x000000, a).fillPoints(pts, true).strokePoints(pts, true);
    }
  }

}
