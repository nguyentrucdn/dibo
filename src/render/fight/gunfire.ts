import type Phaser from 'phaser';
import type { Vec2 } from '../../map/types';
import type { Effects } from '../effects';
import { BOLT, drawBolt } from './boltArt';
import { disc } from './disc';
import { FX, pushCapped } from './fxRules';

type Flash = { p: Vec2; dir: number; level: number; age: number };
type Case = { p: Vec2; v: Vec2; rot: number; spin: number; age: number };
const FLASH_SEC = 0.1, DOT_SEC = 6;
/** Under the shooters' warnings and shots (5.6), over the road. */
const FLASH_DEPTH = 5.55, GROUND_DEPTH = 3.9;

/** Your gun: the flash at the barrel, bolts that look stronger at each level, brass hopping out, and splashes on walls. */
export class Gunfire {
  private g: Phaser.GameObjects.Graphics;
  private ground: Phaser.GameObjects.Graphics;
  private flashes: Flash[] = [];
  private cases: Case[] = [];
  private dots: { p: Vec2; r: number; age: number }[] = [];

  constructor(scene: Phaser.Scene, private readonly fx: Effects) {
    this.g = scene.add.graphics().setDepth(FLASH_DEPTH);
    this.ground = scene.add.graphics().setDepth(GROUND_DEPTH);
  }

  /** You fired: `p` is the barrel's tip. `cases`: this vehicle throws out brass. */
  muzzle(p: Vec2, dir: number, level: number, cases: boolean): void {
    pushCapped(this.flashes, { p: { ...p }, dir, level, age: 0 }, 6);
    this.fx.muzzle(p, dir, BOLT.tail);
    if (!cases || this.fx.light) return;
    // Out to the right of the breech, a little back.
    const side = dir + Math.PI / 2 + (Math.random() - 0.5) * 0.5, sp = 9 + Math.random() * 5;
    pushCapped(this.cases, {
      p: { x: p.x - Math.cos(dir) * 5, y: p.y - Math.sin(dir) * 5 }, v: { x: Math.cos(side) * sp, y: Math.sin(side) * sp },
      rot: Math.random() * 6, spin: (Math.random() - 0.5) * 30, age: 0,
    }, FX.maxCases);
  }

  /** A bolt meeting a wall: sparks thrown back the way it came, and a mark that fades. */
  splash(p: Vec2, dir: number): void {
    this.fx.spray(p, dir + Math.PI, BOLT.body, 7);
    this.fx.shockwave(p, 3.5, BOLT.light, 0.8);
    pushCapped(this.dots, { p: { ...p }, r: 0.9 + Math.random() * 0.6, age: 0 }, FX.maxMarks);
  }

  /** Bolts in flight (see `drawBolt`): bodies on `g`, light on `glow`. A shot's own `power` sets its look unless `level` is given. */
  drawShots(g: Phaser.GameObjects.Graphics, glow: Phaser.GameObjects.Graphics, t: number, shots: readonly { pos: Vec2; dir?: Vec2; power?: number }[], level?: number): void {
    shots.forEach((s, i) => drawBolt(g, glow, t, s.pos, s.dir ?? { x: 1, y: 0 }, level ?? s.power ?? 1, i, this.fx.light));
  }

  update(dt: number): void {
    const g = this.g.clear();
    this.flashes = this.flashes.filter(f => (f.age += dt) < FLASH_SEC);
    for (const f of this.flashes) {
      const k = 1 - f.age / FLASH_SEC, size = (4.2 + f.level * 1) * (0.6 + 0.4 * k), { x, y } = f.p;
      // Light on the ground, then the star: long ahead, short to the sides.
      disc(g.fillStyle(0xffecb3, 0.4 * k), x, y, size * 2.4);
      const star = (scale: number) => Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2, spike = i % 2 === 0, ahead = Math.max(0, Math.cos(a));
        const r = size * scale * (spike ? 0.55 + 1.25 * ahead * ahead : 0.3);
        return { x: x + Math.cos(f.dir + a) * r, y: y + Math.sin(f.dir + a) * r };
      });
      // Solid while it lasts: orange rim, yellow, then a white heart.
      const a = Math.min(1, k * 2);
      g.fillStyle(0xff8f00, a).fillPoints(star(1), true);
      g.fillStyle(0xffeb3b, a).fillPoints(star(0.78), true);
      g.fillStyle(0xffffff, a).fillPoints(star(0.45), true);
    }
    const b = this.ground.clear();
    this.dots = this.dots.filter(o => (o.age += dt) < DOT_SEC);
    for (const o of this.dots) disc(b.fillStyle(0x33401f, 0.55 * Math.min(1, (DOT_SEC - o.age) / 2)), o.p.x, o.p.y, o.r);
    this.cases = this.cases.filter(c => (c.age += dt) < FX.caseSec);
    for (const c of this.cases) {
      const slow = Math.max(0, 1 - c.age * 2.2);
      c.p = { x: c.p.x + c.v.x * slow * dt, y: c.p.y + c.v.y * slow * dt };
      c.rot += c.spin * slow * dt;
      const a = Math.min(1, (FX.caseSec - c.age) / 0.3), dx = Math.cos(c.rot) * 0.6, dy = Math.sin(c.rot) * 0.6;
      b.lineStyle(0.75, 0x7a5200, a).lineBetween(c.p.x - dx, c.p.y - dy, c.p.x + dx, c.p.y + dy);
      b.lineStyle(0.45, 0xffca28, a).lineBetween(c.p.x - dx, c.p.y - dy, c.p.x + dx, c.p.y + dy);
    }
  }

}
