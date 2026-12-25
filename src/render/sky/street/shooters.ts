import * as THREE from 'three';
import type { Fx } from '../../../game/fx';
import { AIM_LOCK_SEC, MELON_R, MELON_SEC, ZAP_HALF_W, type Enemy, type EnemyField, type EnemyKind } from '../../../game/enemies';
import type { Vec2 } from '../../../map/types';
import { Pool, type Puffs } from '../bits';
import { LIE, box, melt, rod, tint } from '../shapes';

/** The road shooters at street level: machines about as tall as a van, what they fire, and every warning on the ground before it hurts. */
export type StreetShooter = 'turret' | 'catapult' | 'spinner' | 'sniper' | 'zapper';
const STEEL = 0x8a959b, DARK = 0x2f363b, RED = 0xd8352f, GREEN = 0x5f8f3a, ICE = 0x37bccd, VIOLET = 0x6f4fc0, YELLOW = 0xf2b92c;
const orb = (c: number, r: number, p = {}, s: [number, number, number] = [1, 1, 1]) => tint(new THREE.SphereGeometry(r, 22, 16).scale(...s), c, p), ring = (c: number, r: number, t: number, p = {}) => tint(new THREE.TorusGeometry(r, t, 10, 30), c, p);
/** A heavy round foot with a coloured band, bolts and warning stripes. */
const foot = (c: number, h = 1) => [rod(DARK, 1.7, 1.95, 0.3, { y: 0.15 }, 28), rod(STEEL, 1.35, 1.65, 0.4 * h, { y: 0.3 + 0.2 * h }, 28), rod(c, 1.4, 1.4, 0.16, { y: 0.34 + 0.4 * h }, 28), rod(DARK, 0.75, 1, 0.5, { y: 0.62 + 0.4 * h }, 22), ...Array.from({ length: 10 }, (_, i) => rod(0xc9d1d5, 0.07, 0.07, 0.06, { x: Math.cos(i * 0.628) * 1.8, y: 0.32, z: Math.sin(i * 0.628) * 1.8 }, 8)), ...Array.from({ length: 6 }, (_, i) => box(i % 2 ? YELLOW : DARK, 0.5, 0.18, 0.05, { x: Math.sin(i * 1.047) * 1.6, y: 0.44, z: Math.cos(i * 1.047) * 1.6, ry: i * 1.047, rx: -0.6 }))];
const barrel = (x: number, y: number, z: number, l: number, r: number) => [rod(DARK, r, r * 1.15, l, { x: x + l / 2, y, z, rz: LIE }, 16), rod(STEEL, r * 1.4, r * 1.4, 0.24, { x: x + l - 0.1, y, z, rz: LIE }, 16)];
type Parts = { body: THREE.BufferGeometry; top: THREE.BufferGeometry; /** How high the top sits, and where its shots leave (ahead, up). */ y: number; muzzle: [number, number]; /** It turns by itself. */ spins?: true };
export const SHOOTERS: Record<StreetShooter, () => Parts> = {
  turret: () => ({ y: 1.55, muzzle: [2.6, 1.9], body: melt(foot(RED), true), top: melt([orb(RED, 1.05, { y: 0.25 }, [1.1, 0.85, 1]), box(0xa8221d, 1.2, 0.5, 1.7, { x: -0.45, y: 0.25 }), ...[-0.42, 0.42].flatMap(z => barrel(0.7, 0.3, z, 1.9, 0.15)), orb(0x9fe8ff, 0.2, { x: 0.95, y: 0.72 }), rod(DARK, 0.02, 0.02, 1.1, { x: -0.7, y: 1.3, z: 0.5 }, 6), orb(0xff5252, 0.07, { x: -0.7, y: 1.86, z: 0.5 })], true) }),
  catapult: () => ({ y: 1.45, muzzle: [1.3, 3.2], body: melt(foot(GREEN), true), top: melt([box(GREEN, 1.7, 0.6, 1.9, { y: 0.2 }), ...[-1, 1].map(z => box(0x466d29, 0.9, 1.1, 0.16, { x: 0.1, y: 0.75, z: z * 0.82 })), rod(DARK, 0.5, 0.62, 2, { x: 0.55, y: 1.25, rz: -0.6 }, 22), rod(STEEL, 0.58, 0.58, 0.2, { x: 1.08, y: 2.03, rz: -0.6 }, 22), ...[0, 1, 2].map(i => orb(0x33511f, 0.27, { x: -0.65, y: 0.72, z: (i - 1) * 0.55 }))], true) }),
  spinner: () => ({ y: 1.75, muzzle: [1.6, 2], spins: true, body: melt(foot(ICE, 1.3), true), top: melt([orb(ICE, 0.95, { y: 0.25 }, [1, 0.8, 1]), ring(DARK, 0.98, 0.1, { y: 0.25, rx: LIE }), orb(0xe6fbff, 0.4, { y: 0.95 }), ...Array.from({ length: 8 }, (_, i) => [rod(DARK, 0.12, 0.15, 0.8, { x: 1.25, y: 0.25, rz: LIE }, 10).rotateY(-i * 0.785), orb(0x80f0ff, 0.14, { x: Math.cos(i * 0.785) * 1.62, y: 0.25, z: Math.sin(i * 0.785) * 1.62 })]).flat()], true) }),
  sniper: () => ({ y: 1.95, muzzle: [4, 2.3], body: melt([...foot(VIOLET), rod(STEEL, 0.4, 0.55, 0.9, { y: 1.45 }, 18)], true), top: melt([box(VIOLET, 1.8, 0.75, 1, { x: -0.1, y: 0.3 }), box(0x4c3391, 0.9, 0.5, 1.2, { x: -0.7, y: 0.25 }), ...barrel(0.75, 0.35, 0, 3.2, 0.1), ...[1.4, 2, 2.6].map(x => rod(0xb39ddb, 0.17, 0.17, 0.12, { x, y: 0.35, rz: LIE }, 14)), rod(DARK, 0.15, 0.15, 0.9, { x: 0.1, y: 0.86, rz: LIE }, 14), orb(0xff5252, 0.13, { x: 0.58, y: 0.86 })], true) }),
  zapper: () => ({ y: 1.5, muzzle: [0, 3.9], spins: true, body: melt([...foot(YELLOW), rod(STEEL, 0.22, 0.5, 2.6, { y: 2.1 }, 18)], true), top: melt([...[0.4, 0.95, 1.5].map((y, i) => ring(i % 2 ? 0xe59a1c : YELLOW, 0.78 - i * 0.16, 0.12, { y, rx: LIE })), orb(0xd6c4ff, 0.42, { y: 2.35 }), ...[0, 1, 2].map(i => rod(DARK, 0.03, 0.05, 0.6, { x: Math.cos(i * 2.09) * 0.5, y: 2.1, z: Math.sin(i * 2.09) * 0.5, rz: -Math.cos(i * 2.09) * 0.5, rx: Math.sin(i * 2.09) * 0.5 }, 8))], true) }),
};
export const isStreetShooter = (k: EnemyKind): k is StreetShooter => k in SHOOTERS;

const LOOKS = { fire: 0xff6d00, spark: 0xe040fb, ray: 0xff1744, slime: 0x76ff03 };
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), HIT_Y = 1.1;
const glow = (o = {}) => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...o }), flat = (opacity: number) => glow({ transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -24 });
export class Shooters {
  readonly root = new THREE.Group();
  private paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.3 });
  private parts = new Map<StreetShooter, Parts>();
  private shown = new Map<number, { root: THREE.Group; top: THREE.Mesh; kick: number; dir: number; parts: Parts }>();
  private balls = new Pool(new THREE.SphereGeometry(1, 14, 10), glow(), 420);
  private beams = new Pool(new THREE.BoxGeometry(1, 1, 1), glow({ transparent: true, opacity: 0.9, depthWrite: false }), 160);
  private bands = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-LIE), flat(0.42), 40);
  private discs = new Pool(new THREE.CircleGeometry(1, 40).rotateX(-LIE), flat(0.32), 240);
  private rings = new Pool(new THREE.RingGeometry(0.88, 1, 48).rotateX(-LIE), flat(0.95), 80);
  private waves: { x: number; y: number; r: number; age: number; color: number }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private w = new THREE.Vector3();
  /** In a battle: where each one's shots leave it, and the height at which things near a spot reach you (the machines themselves are drawn by the battle). */
  battle: { tip: (e: Enemy) => { at: Vec2; up: number }; reach: (p: Vec2, low?: number) => number; lift: number } | null = null;
  constructor(private smoke: Puffs, private sparks: Puffs) { for (const p of this.pools()) { p.mesh.renderOrder = 6; this.root.add(p.mesh); } }
  /** In a battle shots are drawn over the houses they come through. */
  throughHouses() { for (const p of [this.balls, this.beams]) (p.mesh.material as THREE.Material).depthTest = false; }
  private pools() { return [this.balls, this.beams, this.bands, this.discs, this.rings]; }
  private of(k: StreetShooter) { let p = this.parts.get(k); if (!p) this.parts.set(k, (p = SHOOTERS[k]())); return p; }

  private ball(x: number, y: number, z: number, r: number, c: number) { this.balls.add(this.m.compose(this.v.set(x, y, z), this.q.identity(), this.s.setScalar(r)), c); }
  private ring(p: Vec2, r: number, c: number) { this.rings.add(this.m.compose(this.v.set(p.x, 0.2 + this.floor, p.y), this.q.identity(), this.s.set(r, 1, r)), c); }
  private beam(a: Vec2, ya: number, b: Vec2, yb: number, w: number, c: number) { const d = this.w.set(b.x - a.x, yb - ya, b.y - a.y), l = d.length(); if (l < 0.01) return; this.beams.add(this.m.compose(this.v.set((a.x + b.x) / 2, (ya + yb) / 2, (a.y + b.y) / 2), this.q.setFromUnitVectors(X, d.divideScalar(l)), this.s.set(l, w, w)), c); }
  /** How high warnings lie: on the street, or at your height when you fly. */
  private get floor() { return this.battle && this.battle.lift > 1 ? this.battle.lift - 1.6 : 0; }
  private band(a: Vec2, b: Vec2, w: number, c: number) { const l = Math.hypot(b.x - a.x, b.y - a.y); this.bands.add(this.m.compose(this.v.set((a.x + b.x) / 2, 0.19 + this.floor, (a.y + b.y) / 2), this.q.setFromAxisAngle(UP, -Math.atan2(b.y - a.y, b.x - a.x)), this.s.set(l, 1, w)), c); }
  /** Lightning: a crooked line that jumps about. */
  private lightning(a: Vec2, ya: number, b: Vec2, yb: number, c: number, wide = 0.12) { const n = Math.max(3, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2.5)); let p = a, y = ya; for (let i = 1; i <= n; i++) { const k = i / n, j = i === n ? 0 : 0.7, q = { x: a.x + (b.x - a.x) * k + (Math.random() - 0.5) * j * 2, y: a.y + (b.y - a.y) * k + (Math.random() - 0.5) * j * 2 }, z = ya + (yb - ya) * k + (Math.random() - 0.5) * j; this.beam(p, y, q, z, wide, c); p = q; y = z; } }

  /** One of them, and where its shots leave it. */
  private body(e: Enemy, me: Vec2, t: number, dt: number): { at: Vec2; up: number } {
    let s = this.shown.get(e.id);
    if (!s) { const parts = this.of(e.kind as StreetShooter), root = new THREE.Group(), body = new THREE.Mesh(parts.body, this.paint), top = new THREE.Mesh(parts.top, this.paint); top.position.y = parts.y; body.castShadow = top.castShadow = body.receiveShadow = true; root.add(body, top); root.position.set(e.pos.x, 0.06, e.pos.y); this.root.add(root); this.shown.set(e.id, (s = { root, top, kick: 0, dir: 0, parts })); }
    const want = e.aim ? e.aim.dir : Math.atan2(me.y - e.pos.y, me.x - e.pos.x); s.dir += Math.atan2(Math.sin(want - s.dir), Math.cos(want - s.dir)) * Math.min(1, dt * 8); s.kick = Math.max(0, s.kick - dt * 5);
    s.top.rotation.y = s.parts.spins ? t * (e.burst ? 7 : 1.1) : -s.dir; const back = s.parts.spins ? 0 : s.kick * 0.35; s.top.position.set(-Math.cos(s.dir) * back, s.parts.y, -Math.sin(s.dir) * back);
    const [fore, up] = s.parts.muzzle, tip = { x: e.pos.x + Math.cos(s.dir) * fore, y: e.pos.y + Math.sin(s.dir) * fore };
    return { at: tip, up };
  }

  /** `pos` and time `t`; draws everybody within sight. */
  frame(f: EnemyField | undefined, me: Vec2, t: number, dt: number) {
    for (const p of this.pools()) p.clear();
    const live = new Set<number>();
    for (const e of f?.enemies ?? []) if ((this.battle ? !e.idle : isStreetShooter(e.kind)) && Math.hypot(e.pos.x - me.x, e.pos.y - me.y) < 220) {
      const { at: tip, up } = this.battle ? this.battle.tip(e) : this.body(e, me, t, dt), hit = this.battle ? this.battle.reach(e.pos) : HIT_Y; live.add(e.id);
      if (e.aim) { const lock = e.aim.leftSec <= AIM_LOCK_SEC, far = { x: e.pos.x + Math.cos(e.aim.dir) * 80, y: e.pos.y + Math.sin(e.aim.dir) * 80 }; this.beam(tip, up, far, hit, lock ? 0.14 : 0.05, lock ? 0xff8a80 : 0xff1744); this.band(e.pos, far, lock ? 1 : 0.4, 0xff1744); }
      if (e.zap) {
        const z = e.zap, mid = { x: (z.a.x + z.b.x) / 2, y: (z.a.y + z.b.y) / 2 };
        if (z.warnSec > 0) { this.band(z.a, z.b, ZAP_HALF_W * 2, Math.sin(t * 18) > 0 ? 0xffeb3b : 0xffa000); if (Math.random() < 0.4) this.lightning(e.pos, up, mid, 0.4, 0xb388ff, 0.05); this.sparks.flash(e.pos.x, up, e.pos.y, 2.5, 0xb388ff, 0.8); }
        else if (z.beamSec > 0) { const low = 0.7 + this.floor; this.band(z.a, z.b, ZAP_HALF_W * 2, 0xe1f5fe); for (let i = 0; i < 3; i++) this.lightning(z.a, low, z.b, low, i ? 0x82b1ff : 0xffffff, 0.16); this.lightning(e.pos, up, mid, low, 0xd1c4ff, 0.12); this.sparks.flash(mid.x, low, mid.y, 7, 0x82b1ff, 0.7); }
      }
    }
    for (const [id, s] of this.shown) if (!live.has(id)) { this.root.remove(s.root); this.shown.delete(id); }
    for (const b of f?.bullets ?? []) {
      const l = Math.hypot(b.vel.x, b.vel.y) || 1, d = { x: b.vel.x / l, y: b.vel.y / l }, y = (this.battle ? this.battle.reach(b.pos, 1.5) : HIT_Y) + Math.max(0, 1 - b.flownM / 14) * (this.battle ? 2.4 : 0.8), tail = (m: number) => ({ x: b.pos.x - d.x * m, y: b.pos.y - d.y * m });
      if (b.look) {
        // A boss's own: slime, sparks or fire.
        const c = LOOKS[b.look]; this.ball(b.pos.x, y, b.pos.y, 0.62, c); this.ball(b.pos.x, y, b.pos.y, 0.3, 0xffffff); this.sparks.flash(b.pos.x, y, b.pos.y, 3.6, c, 0.9);
      } else if (b.kind === 'pellet') { this.ball(b.pos.x, y, b.pos.y, 0.32, 0xd8fbff); this.sparks.flash(b.pos.x, y, b.pos.y, 1.9, 0x18d7ff, 0.85); }
      else { const c = b.kind === 'bolt' ? 0xff7a1a : 0xa35bff; this.beam(tail(b.kind === 'bolt' ? 2.2 : 5), y, b.pos, y, 0.2, c); this.ball(b.pos.x, y, b.pos.y, 0.3, 0xfff3d6); this.sparks.flash(b.pos.x, y, b.pos.y, 2.6, c, 0.9); }
      this.discs.add(this.m.compose(this.v.set(b.pos.x, 0.18 + this.floor, b.pos.y), this.q.identity(), this.s.set(0.7, 1, 0.7)), 0x000000);
    }
    for (const m of f?.melons ?? []) {
      const k = 1 - m.leftSec / MELON_SEC, y = (this.battle ? 7 : 3) * (1 - k) + Math.sin(k * Math.PI) * 13 + 0.4 + this.floor * k; this.ball(m.from.x + (m.to.x - m.from.x) * k, y, m.from.y + (m.to.y - m.from.y) * k, 0.55, 0x2c4a18);
      this.discs.add(this.m.compose(this.v.set(m.to.x, 0.185 + this.floor, m.to.y), this.q.identity(), this.s.set(MELON_R, 1, MELON_R)), 0xff1744); this.ring(m.to, MELON_R, 0xff1744); this.ring(m.to, Math.max(0.3, MELON_R * (1 - k)), 0xffffff);
    }
    this.waves = this.waves.filter(w => (w.age += dt) < 0.4); for (const w of this.waves) this.ring(w, w.r * Math.sqrt(w.age / 0.4), w.color);
    for (const p of this.pools()) p.done();
  }
  /** What just happened: flashes, blasts, sparks. How hard it shakes you. */
  happened(list: readonly Fx[], me: Vec2): number {
    let shake = 0; const near = (p: Vec2) => Math.hypot(p.x - me.x, p.y - me.y), spray = (p: Vec2, y: number, n: number, c: number, v: number) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (0.4 + Math.random()); this.sparks.add({ x: p.x, y, z: p.y, vx: Math.cos(a) * s, vy: 1.5 + Math.random() * v * 0.7, vz: Math.sin(a) * s, fall: 14, sec: 0.35 + Math.random() * 0.35, size: 0.28, color: c }); } };
    for (const e of list) {
      if (e.k === 'fire') { const s = [...this.shown.values()].find(x => Math.hypot(x.root.position.x - e.pos.x, x.root.position.z - e.pos.y) < 0.5); if (s) { s.kick = 1; const [fore, up] = s.parts.muzzle, x = e.pos.x + Math.cos(e.dir) * fore, z = e.pos.y + Math.sin(e.dir) * fore; this.sparks.add({ x, y: up, z, sec: 0.12, size: 2.6, grow: 1, color: 0xffd180 }); this.smoke.add({ x, y: up, z, vy: 0.8, sec: 0.7, size: 0.7, grow: 1.4, color: 0xcfc9bf, alpha: 0.5 }); } }
      else if (e.k === 'land') { if (near(e.pos) < 14) shake = Math.max(shake, 0.8); this.waves.push({ ...e.pos, r: 6, age: 0, color: 0xffb74d }); this.sparks.add({ x: e.pos.x, y: 0.8, z: e.pos.y, sec: 0.25, size: 5, grow: 4, color: 0xff9100 }); spray(e.pos, 0.4, 16, 0xffab40, 8); for (let i = 0; i < 8; i++) this.smoke.add({ x: e.pos.x + Math.random() * 2 - 1, y: 0.5, z: e.pos.y + Math.random() * 2 - 1, vx: Math.random() * 3 - 1.5, vy: 1.5 + Math.random() * 2, vz: Math.random() * 3 - 1.5, sec: 0.9 + Math.random() * 0.6, size: 1.4, grow: 2.4, color: 0x5d5650, alpha: 0.55 }); }
      else if (e.k === 'hurt') { shake = Math.max(shake, 0.6); spray(e.pos, 1, 14, 0xffd180, 6); }
      else if (e.k === 'zap') spray(e.b, 0.6, 10, 0x80d8ff, 5);
    }
    return shake;
  }
  dispose() { this.paint.dispose(); for (const p of this.parts.values()) { p.body.dispose(); p.top.dispose(); } }
}
