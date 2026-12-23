import Phaser from 'phaser';

type P = { x: number; y: number };
type Ring = { x: number; y: number; t: number; dur: number; r: number; color: number; width: number };
type Scorch = { img: Phaser.GameObjects.Image; age: number };

/** Effects sit over the map and shooters (5.3) but under the vehicle (6); scorch marks lie on the road under everything. */
const FX_DEPTH = 5.5, SMOKE_DEPTH = 5.45, SCORCH_DEPTH = 3.9;
const SCORCH_SEC = 8, MAX_SCORCH = 12, MAX_RINGS = 24;
/** Soft dot textures are 32 px; this many world metres per particle "scale 1". */
const DOT = 32;

/** Make the effect textures once: a soft glowing dot, a hard chip for debris, and a scorch mark. */
function ensureTextures(scene: Phaser.Scene) {
  const tex = scene.textures;
  if (!tex.exists('fx-dot')) {
    const c = tex.createCanvas('fx-dot', DOT, DOT)!, x = c.getContext();
    const g = x.createRadialGradient(DOT / 2, DOT / 2, 0, DOT / 2, DOT / 2, DOT / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, DOT, DOT); c.refresh();
  }
  if (!tex.exists('fx-chip')) {
    const c = tex.createCanvas('fx-chip', 8, 8)!, x = c.getContext();
    x.fillStyle = '#ffffff'; x.fillRect(1, 2, 6, 4); c.refresh();
  }
  if (!tex.exists('fx-scorch')) {
    const S = 64, c = tex.createCanvas('fx-scorch', S, S)!, x = c.getContext();
    const g = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(20,16,12,0.95)'); g.addColorStop(0.55, 'rgba(40,32,24,0.6)'); g.addColorStop(1, 'rgba(40,32,24,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    // A few soot streaks.
    x.strokeStyle = 'rgba(15,12,9,0.5)'; x.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      x.beginPath(); x.moveTo(S / 2, S / 2); x.lineTo(S / 2 + Math.cos(a) * S * 0.46, S / 2 + Math.sin(a) * S * 0.46); x.stroke();
    }
    c.refresh();
  }
}

/** Metres to particle scale for the soft dot. */
const m = (metres: number) => metres / DOT;

/**
 * War & sci-fi effects: muzzle flashes, fireballs, smoke, sparks, debris, shockwaves and scorch marks.
 * Everything comes from a few pooled emitters, so a crowd of shooters stays cheap.
 */
export class Effects {
  private flash: Phaser.GameObjects.Particles.ParticleEmitter;
  private fire: Phaser.GameObjects.Particles.ParticleEmitter;
  private smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparksE: Phaser.GameObjects.Particles.ParticleEmitter;
  private sprayE: Phaser.GameObjects.Particles.ParticleEmitter;
  private debris: Phaser.GameObjects.Particles.ParticleEmitter;
  private g: Phaser.GameObjects.Graphics;
  private rings: Ring[] = [];
  private scorches: Scorch[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    ensureTextures(scene);
    const add = (tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth: number) =>
      scene.add.particles(0, 0, tex, { emitting: false, ...cfg }).setDepth(depth);
    this.flash = add('fx-dot', { lifespan: { min: 70, max: 140 }, speed: { min: 20, max: 60 }, scale: { start: m(3), end: m(0.6) }, alpha: { start: 1, end: 0 }, blendMode: 'ADD', maxParticles: 220 }, FX_DEPTH);
    this.fire = add('fx-dot', {
      lifespan: { min: 380, max: 900 }, speed: { min: 6, max: 34 }, angle: { min: 0, max: 360 }, scale: { start: m(10), end: m(2.5) },
      // Normal blending: glow would wash out to white on the light map.
      alpha: { start: 1, end: 0 }, color: [0xfff59d, 0xffb300, 0xff6d00, 0xd84315, 0x4e342e], colorEase: 'quad.out', maxParticles: 260,
    }, FX_DEPTH);
    this.smoke = add('fx-dot', {
      lifespan: { min: 1200, max: 2400 }, speed: { min: 3, max: 12 }, angle: { min: 0, max: 360 }, scale: { start: m(4), end: m(15) },
      alpha: { start: 0.65, end: 0 }, color: [0x757575, 0x424242, 0x212121], colorEase: 'linear', maxParticles: 420,
    }, SMOKE_DEPTH);
    this.sparksE = add('fx-dot', { lifespan: { min: 150, max: 380 }, speed: { min: 18, max: 55 }, angle: { min: 0, max: 360 }, scale: { start: m(1.4), end: 0 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD', maxParticles: 220 }, FX_DEPTH);
    // Normal blending, so goo and embers keep their colour on the pale map.
    this.sprayE = add('fx-dot', { lifespan: { min: 250, max: 600 }, speed: { min: 6, max: 26 }, scale: { start: m(1.8), end: m(0.4) }, alpha: { start: 1, end: 0.2 }, maxParticles: 260 }, FX_DEPTH);
    this.debris = add('fx-chip', {
      lifespan: { min: 450, max: 900 }, speed: { min: 12, max: 34 }, angle: { min: 0, max: 360 }, rotate: { min: 0, max: 720 },
      scale: { start: 0.25, end: 0.12 }, alpha: { start: 1, end: 0 }, tint: [0x37474f, 0x5d4037, 0x263238, 0x8d6e63], maxParticles: 120,
    }, FX_DEPTH);
    this.g = scene.add.graphics().setDepth(FX_DEPTH).setBlendMode(Phaser.BlendModes.ADD);
  }

  /** A shot leaving the barrel: a bright cone of flash along `dir`, and a wisp of smoke. */
  muzzle(p: P, dir: number, color: number) {
    const deg = Phaser.Math.RadToDeg(dir);
    this.flash.setParticleTint(color).setEmitterAngle({ min: deg - 14, max: deg + 14 });
    this.flash.explode(7, p.x, p.y);
    this.flash.setParticleTint(0xffffff).setEmitterAngle({ min: deg - 4, max: deg + 4 });
    this.flash.explode(2, p.x, p.y);
    this.smoke.explode(1, p.x, p.y);
  }

  /** Fewer particles (slow phones); no shake (reduced motion); the way "up" is on screen, for smoke and flames. */
  light = false;
  reduced = false;
  up: P = { x: 0, y: -1 };
  private n = (count: number) => (this.light ? Math.ceil(count / 2) : count);

  /** Slow motion slows the particles too. */
  setRate(rate: number) { for (const e of [this.flash, this.fire, this.smoke, this.sparksE, this.sprayE, this.debris]) e.timeScale = rate; }

  /** `count` fireball, smoke or debris particles. */
  emit(kind: 'fire' | 'smoke' | 'debris', count: number, p: P) { this[kind].explode(this.n(count), p.x, p.y); }

  /** Drops or embers thrown one way. */
  spray(p: P, dir: number, color: number, count: number) {
    const deg = Phaser.Math.RadToDeg(dir);
    this.sprayE.setParticleTint(color).setEmitterAngle({ min: deg - 40, max: deg + 40 });
    this.sprayE.explode(this.n(count), p.x, p.y);
  }

  /** A burnt patch on the road where something blew up; fades after a few seconds. */
  scorch(p: P, sizeM: number) {
    const img = this.scene.add.image(p.x, p.y, 'fx-scorch').setDepth(SCORCH_DEPTH).setDisplaySize(sizeM, sizeM).setRotation(Math.random() * Math.PI * 2).setAlpha(0.7);
    this.scorches.push({ img, age: 0 });
    while (this.scorches.length > MAX_SCORCH) this.scorches.shift()!.img.destroy();
  }

  /** Sparks flying off a hit (yours or theirs). */
  sparks(p: P, color: number, n = 10) {
    this.sparksE.setParticleTint(color);
    this.sparksE.explode(this.n(n), p.x, p.y);
  }

  /** Your plasma meeting a monster: a green energy burst and ring. */
  plasmaPop(p: P) {
    this.flash.setParticleTint(0x76ff03).setEmitterAngle({ min: 0, max: 360 });
    this.flash.explode(12, p.x, p.y);
    this.sparks(p, 0xb2ff59, 8);
    this.shockwave(p, 7, 0x76ff03);
  }

  /** A puff of smoke (a damaged shooter), with the odd spark. */
  smokeAt(p: P) {
    this.smoke.explode(1, p.x + (Math.random() - 0.5) * 2, p.y + (Math.random() - 0.5) * 2);
    if (Math.random() < 0.3) this.sparks(p, 0xffab40, 2);
  }

  /**
   * Shake the camera by about `px` screen pixels. (Phaser's own intensity is scaled by the zoom twice over, so at
   * this game's close zoom a small number already throws the view hundreds of pixels.)
   */
  shake(px: number, ms: number) {
    if (this.reduced) return;
    const cam = this.scene.cameras.main, z = cam.zoom || 1;
    cam.shake(ms, px / (Math.max(1, cam.width) * z * z));
  }

  /** An expanding ring. */
  shockwave(p: P, r: number, color: number, width = 1.2) {
    this.rings.push({ x: p.x, y: p.y, t: 0, dur: 0.4, r, color, width });
    if (this.rings.length > MAX_RINGS) this.rings.shift();
  }

  update(dt: number) {
    const g = this.g;
    g.clear();
    this.rings = this.rings.filter(r => (r.t += dt) < r.dur);
    for (const r of this.rings) {
      const k = r.t / r.dur;
      g.lineStyle(r.width * (1 - k) + 0.2, r.color, 1 - k).strokeCircle(r.x, r.y, 1 + k * r.r);
    }
    this.scorches = this.scorches.filter(s => {
      s.age += dt;
      if (s.age >= SCORCH_SEC) { s.img.destroy(); return false; }
      s.img.setAlpha(0.7 * Math.min(1, (SCORCH_SEC - s.age) / 2));
      return true;
    });
  }
}
