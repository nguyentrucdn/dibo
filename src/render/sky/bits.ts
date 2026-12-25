import * as THREE from 'three';

/** Many small things drawn at once: shots, beams, rings. Fill it again every frame: `clear`, `add`…, `done`. */
export class Pool {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private color = new THREE.Color();
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private most: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, most);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.setColorAt(0, this.color);
  }
  clear() { this.n = 0; }
  add(m: THREE.Matrix4, color: number) {
    if (this.n >= this.most) return;
    this.mesh.setMatrixAt(this.n, m); this.mesh.setColorAt(this.n++, this.color.set(color));
  }
  done() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}

export type Puff = { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; sec: number; size: number; grow?: number; color: number; alpha?: number; fall?: number };
/** Sparks, fire and smoke: soft round dots, all in one draw. `glow`: they light up what's behind them. */
export class Puffs {
  readonly points: THREE.Points;
  private list: (Required<Puff> & { age: number })[] = [];
  private pos: Float32Array; private look: Float32Array; private col: Float32Array;
  private c = new THREE.Color();
  readonly scale = { value: 500 };
  constructor(private most: number, glow: boolean) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(most * 3); this.look = new Float32Array(most * 2); this.col = new Float32Array(most * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(this.look, 2)); g.setAttribute('tone', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { scale: this.scale },
      vertexShader: 'attribute vec2 look; attribute vec3 tone; uniform float scale; varying float a; varying vec3 c; void main(){ a = look.y; c = tone; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(look.x * scale / max(1.0, -p.z), 300.0); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float a; varying vec3 c; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(c, a * (1.0 - d * d));\n#include <colorspace_fragment>\n}',
    }));
    this.points.frustumCulled = false;
  }
  add(p: Puff) { if (this.list.length >= this.most - 220) this.list.shift(); this.list.push({ vx: 0, vy: 0, vz: 0, grow: 0, alpha: 1, fall: 0, ...p, age: 0 }); }
  private now: { x: number; y: number; z: number; size: number; color: number; alpha: number }[] = [];
  /** A glow for this frame only. */
  flash(x: number, y: number, z: number, size: number, color: number, alpha = 1) { if (this.now.length < 220) this.now.push({ x, y, z, size, color, alpha }); }
  step(dt: number) {
    this.list = this.list.filter(p => (p.age += dt) < p.sec);
    this.list.forEach((p, i) => {
      p.vy -= p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.age / p.sec;
      this.pos.set([p.x, p.y, p.z], i * 3); this.look.set([p.size + p.grow * k, p.alpha * (1 - k)], i * 2); this.c.set(p.color).toArray(this.col, i * 3);
    });
    const from = this.list.length, extra = this.now.splice(0).slice(0, this.most - from);
    extra.forEach((p, k) => { const i = from + k; this.pos.set([p.x, p.y, p.z], i * 3); this.look.set([p.size, p.alpha], i * 2); this.c.set(p.color).toArray(this.col, i * 3); });
    const g = this.points.geometry; g.setDrawRange(0, from + extra.length);
    for (const k of ['position', 'look', 'tone']) g.attributes[k].needsUpdate = true;
  }
}

/** How much finer small pictures are drawn (street level comes close to them). */
export const DETAIL = { k: 1 };
/** A picture drawn once on a canvas, as a texture. */
export function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas'), k = Math.max(w, h) <= 256 && w > 8 ? DETAIL.k : 1; el.width = w * k; el.height = h * k; const c = el.getContext('2d')!; if (k > 1) c.scale(k, k); draw(c);
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
