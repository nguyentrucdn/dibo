import type Phaser from 'phaser';
import type { Vec2 } from '../../map/types';
import type { Castle, MonsterKind } from '../../game/quests/types';
import type { Effects } from '../effects';
import type { Blasts } from './blasts';
import { disc } from './disc';
import { FX, pushCapped } from './fxRules';

type Style = 'goo' | 'wisp' | 'puff' | 'rocks' | 'royal';
/** What each monster bursts into (goo, dust or sparkles: never gore). */
export const BURST: Record<MonsterKind, { color: number; style: Style }> = {
  slime: { color: 0x7cb342, style: 'goo' }, frog: { color: 0x43a047, style: 'goo' },
  ghost: { color: 0xcfd8ff, style: 'wisp' }, bat: { color: 0x8e5bd0, style: 'puff' },
  zombie: { color: 0x9e8b6a, style: 'puff' }, spider: { color: 0x6d5a7e, style: 'puff' },
  brute: { color: 0x8d7b68, style: 'rocks' }, king: { color: 0xffca28, style: 'royal' },
  splitter: { color: 0x26c6a6, style: 'goo' }, mini: { color: 0x26c6a6, style: 'goo' },
  boomBug: { color: 0xe53935, style: 'puff' }, beetle: { color: 0x3f6fd8, style: 'puff' },
};

/** Extra scale, lift (m, up on screen) and alpha for a sprite this frame. */
export type Pose = { sx: number; sy: number; lift: number; alpha: number };
const REST: Pose = { sx: 1, sy: 1, lift: 0, alpha: 1 };
const HIT_SEC = 0.16, KING_SEC = 0.7, DROP_SEC = 0.3, SPLAT_SEC = 4, CRACK_SEC = 5, WISP_SEC = 0.9;
/** On the road, under everyone. */
const GROUND_DEPTH = 3.95, AIR_DEPTH = 5.5;

/** How monsters and shooters arrive, flinch and burst, the King's landing, and the castle under threat. */
export class MonsterFx {
  private ground: Phaser.GameObjects.Graphics;
  private air: Phaser.GameObjects.Graphics;
  /** Arriving: 'portal' for monsters, 'king', 'drop' for shooters. By sprite key. */
  private arriving = new Map<string, { how: 'portal' | 'king' | 'drop'; p: Vec2; age: number }>();
  private hits = new Map<string, number>();
  private splats: { p: Vec2; r: number; color: number; age: number }[] = [];
  private cracks: { lines: Vec2[][]; age: number }[] = [];
  private wisps: { p: Vec2; color: number; phase: number; age: number }[] = [];

  /** `onSlam`: the King has just landed. */
  constructor(scene: Phaser.Scene, private readonly fx: Effects, private readonly blasts: Blasts, private readonly onSlam: () => void) {
    this.ground = scene.add.graphics().setDepth(GROUND_DEPTH);
    this.air = scene.add.graphics().setDepth(AIR_DEPTH);
  }

  arrive(key: string, kind: MonsterKind | 'shooter', p: Vec2): void {
    this.arriving.set(key, { how: kind === 'shooter' ? 'drop' : kind === 'king' ? 'king' : 'portal', p: { ...p }, age: 0 });
  }
  hit(key: string): void { this.hits.set(key, HIT_SEC); }

  burst(kind: MonsterKind, p: Vec2): void {
    const { color, style } = BURST[kind];
    if (style === 'royal') { this.blasts.huge(p, 14); this.spread(p, color, 40); this.splat(p, color, 8); return; }
    this.fx.shockwave(p, 7, color, 1.4);
    if (style === 'wisp') { for (let i = 0; i < 6; i++) pushCapped(this.wisps, { p: { x: p.x + (Math.random() - 0.5) * 5, y: p.y + (Math.random() - 0.5) * 5 }, color, phase: i, age: -i * 0.05 }, 40); return; }
    this.spread(p, color, style === 'goo' ? 24 : 16);
    if (style === 'goo') this.splat(p, color, 5);
    if (style === 'puff') this.fx.emit('smoke', 2, p);
    if (style === 'rocks') { this.blasts.wreck(p, 9, [0x8d7b68, 0x6d5f50, 0xa89782]); this.fx.emit('smoke', 6, p); }
  }

  private spread(p: Vec2, color: number, n: number) { for (let i = 0; i < 6; i++) this.fx.spray(p, (i / 6) * Math.PI * 2, color, Math.ceil(n / 6)); }
  private splat(p: Vec2, color: number, n: number) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, r = Math.random() * 5; pushCapped(this.splats, { p: { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }, r: 0.6 + Math.random() * 1.3, color, age: 0 }, FX.maxMarks); }
  }

  pose(key: string): Pose {
    const a = this.arriving.get(key), h = this.hits.get(key);
    if (a?.how === 'portal') { const k = Math.min(1, a.age / FX.portalSec), pop = k < 0.7 ? k / 0.7 : 1 + 0.18 * Math.sin(((k - 0.7) / 0.3) * Math.PI); return { sx: pop, sy: pop, lift: -3 * (1 - k), alpha: Math.min(1, k * 2) }; }
    if (a?.how === 'king') { const k = Math.min(1, a.age / KING_SEC); return { sx: 1, sy: 1 + 0.25 * (1 - k), lift: 90 * (1 - k * k), alpha: 1 }; }
    if (a?.how === 'drop') { const k = Math.min(1, a.age / DROP_SEC); return { sx: 1, sy: 1, lift: 30 * (1 - k * k), alpha: Math.min(1, k * 3) }; }
    if (h) { const k = h / HIT_SEC; return { sx: 1 + 0.3 * k, sy: 1 - 0.28 * k, lift: 0, alpha: 1 }; }
    return REST;
  }

  /** The castle feels it: torches on its towers flare and dust falls as `nearestM` (the closest monster to the wall) shrinks. */
  castle(c: Castle, nearestM: number, dt: number): void {
    if (nearestM > 25) return;
    for (const t of towers(c)) {
      this.blasts.torch(t, 3.4);
      if (Math.random() < dt * 1.5) this.fx.spray(t, Math.random() * 7, 0xbcaaa4, 3);
    }
  }

  /** A monster got in at `from`: the nearest tower goes up. */
  towerFalls(c: Castle, from: Vec2): void {
    const t = towers(c).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
    this.blasts.huge(t, 16); this.blasts.wreck(t, 14, [0x9e9e9e, 0xbdbdbd, 0xe53935]); this.blasts.burn(t);
    this.fx.scorch(t, 24); this.fx.shake(16, 500);
  }

  private slam(p: Vec2) {
    this.fx.shockwave(p, 34, 0xffe082, 4); this.fx.shockwave(p, 20, 0xffffff, 2);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; this.fx.spray({ x: p.x + Math.cos(a) * 8, y: p.y + Math.sin(a) * 8 }, a, 0xbcaaa4, 2); }
    // Cracks running out from where he landed.
    const lines = Array.from({ length: 8 }, (_, i) => {
      let a = (i / 8) * Math.PI * 2 + Math.random() * 0.4, q = { ...p };
      return [q, ...Array.from({ length: 5 }, () => { a += (Math.random() - 0.5) * 0.9; const s = 2 + Math.random() * 2.5; q = { x: q.x + Math.cos(a) * s, y: q.y + Math.sin(a) * s }; return q; })];
    });
    pushCapped(this.cracks, { lines, age: 0 }, 2);
    this.fx.shake(18, 450);
    this.onSlam();
  }

  update(dt: number): void {
    const g = this.ground.clear(), air = this.air.clear(), up = this.fx.up;
    this.splats = this.splats.filter(s => (s.age += dt) < SPLAT_SEC);
    for (const s of this.splats) disc(g.fillStyle(s.color, 0.6 * Math.min(1, SPLAT_SEC - s.age)), s.p.x, s.p.y, s.r);
    this.cracks = this.cracks.filter(c => (c.age += dt) < CRACK_SEC);
    for (const c of this.cracks) for (const l of c.lines) {
      const a = Math.min(1, CRACK_SEC - c.age);
      l.slice(1).forEach((q, i) => g.lineStyle(1.1 - i * 0.18, 0x3e2f23, 0.85 * a).lineBetween(l[i].x, l[i].y, q.x, q.y));
    }
    for (const [key, a] of this.arriving) {
      a.age += dt;
      const { x, y } = a.p;
      if (a.how === 'portal') {
        // Swirling rings that open, then close behind the monster.
        const k = a.age / (FX.portalSec * 1.4), r = 6 * Math.sin(Math.min(1, k) * Math.PI);
        if (k >= 1) { this.arriving.delete(key); continue; }
        disc(g.fillStyle(0x4a148c, 0.75), x, y, r);
        for (let i = 0; i < 3; i++) { const s = a.age * 11 + i * 2.1; g.lineStyle(0.7, i % 2 ? 0xe1bee7 : 0xab47bc, 1).beginPath().arc(x, y, r * (1 - i * 0.25), s, s + 3.6).strokePath(); }
      } else {
        const sec = a.how === 'king' ? KING_SEC : DROP_SEC, k = a.age / sec, r = a.how === 'king' ? 11 : 5;
        if (k >= 1) {
          this.arriving.delete(key);
          if (a.how === 'king') this.slam(a.p); else { this.fx.shockwave(a.p, 9, 0xd7ccc8, 1.6); for (let i = 0; i < 6; i++) this.fx.spray(a.p, i, 0xbcaaa4, 2); }
          continue;
        }
        disc(g.fillStyle(0x000000, 0.4 * k), x, y, r * (0.3 + 0.7 * k));
      }
    }
    for (const [key, left] of this.hits) if (left - dt <= 0) this.hits.delete(key); else this.hits.set(key, left - dt);
    this.wisps = this.wisps.filter(w => (w.age += dt) < WISP_SEC);
    for (const w of this.wisps) {
      if (w.age < 0) continue;
      const k = w.age / WISP_SEC, sway = Math.sin(w.age * 9 + w.phase) * 1.4, at = (b: number) => ({ x: w.p.x + up.x * (k * 12 - b) - up.y * sway, y: w.p.y + up.y * (k * 12 - b) + up.x * sway });
      for (const [b, r] of [[0, 1.4], [1.6, 1], [2.9, 0.6]]) { const q = at(b); disc(air.fillStyle(0x7986cb, 0.35 * (1 - k)), q.x, q.y, r * 1.35); disc(air.fillStyle(w.color, 0.9 * (1 - k)), q.x, q.y, r); }
    }
  }
}

const towers = (c: Castle): Vec2[] => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => ({ x: c.pos.x + sx * c.r * 0.72, y: c.pos.y + sy * c.r * 0.72 }));
