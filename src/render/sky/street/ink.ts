import * as THREE from 'three';
import type { Vec2 } from '../../../map/types';

/** The most corners one page of ink holds. */
const MOST = 60000;
const UNIT = new Map<number, Vec2[]>();
const unit = (n: number) => UNIT.get(n) ?? UNIT.set(n, Array.from({ length: n }, (_, i) => ({ x: Math.cos((i / n) * Math.PI * 2), y: Math.sin((i / n) * Math.PI * 2) }))).get(n)!;
const sides = (r: number) => (r < 1.2 ? 10 : r < 5 ? 20 : r < 14 ? 32 : 48);

/**
 * Paint on the street: takes the same orders as Phaser's Graphics (the part of it that the flat map's warnings use), so
 * every warning ring, strip and cone is drawn by the same code in 2D and in 3D. Later strokes lie over earlier ones.
 * Seen through whatever stands in front of it, but fainter: a warning is never hidden by a house.
 */
export class Ink {
  readonly root = new THREE.Group();
  private pos: Float32Array; private col: Float32Array; private n = 0;
  private fill: [number, number, number, number] = [0, 0, 0, 1]; private line: [number, number, number, number] = [0, 0, 0, 1]; private w = 1;
  private geo = new THREE.BufferGeometry(); private mats: THREE.MeshBasicMaterial[] = []; private c = new THREE.Color();
  constructor(private most = MOST, glow = false, order = 4) {
    this.pos = new Float32Array(most * 3); this.col = new Float32Array(most * 4);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); this.geo.setDrawRange(0, 0);
    for (const hidden of [false, true]) {
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: hidden ? 0.3 : 1, depthWrite: false, depthFunc: hidden ? THREE.GreaterDepth : THREE.LessEqualDepth, side: THREE.DoubleSide, toneMapped: false, fog: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -30 });
      const o = new THREE.Mesh(this.geo, m); o.frustumCulled = false; o.renderOrder = order + (hidden ? 0 : 0.1); this.mats.push(m); this.root.add(o);
    }
  }
  /** What has been painted (for tests). */
  get data() { return { pos: this.pos, col: this.col, n: this.n }; }
  private rgba(c: number, a: number): [number, number, number, number] { this.c.set(c); return [this.c.r, this.c.g, this.c.b, a]; }
  private tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, k: readonly number[]) {
    if (this.n + 3 > this.most) return;
    const { pos: p, col: q } = this; let i = this.n * 3, j = this.n * 4; this.n += 3;
    p[i] = ax; p[i + 1] = 0; p[i + 2] = ay; p[i + 3] = bx; p[i + 4] = 0; p[i + 5] = by; p[i + 6] = cx; p[i + 7] = 0; p[i + 8] = cy; i = 0;
    for (; i < 3; i++) { q[j++] = k[0]; q[j++] = k[1]; q[j++] = k[2]; q[j++] = k[3]; }
  }
  clear(): this { this.n = 0; return this; }
  fillStyle(c: number, a = 1): this { this.fill = this.rgba(c, a); return this; }
  lineStyle(w: number, c: number, a = 1): this { this.w = w; this.line = this.rgba(c, a); return this; }
  fillTriangle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): this { this.tri(ax, ay, bx, by, cx, cy, this.fill); return this; }
  fillRect(x: number, y: number, w: number, h: number): this { return this.fillTriangle(x, y, x + w, y, x + w, y + h).fillTriangle(x, y, x + w, y + h, x, y + h); }
  fillEllipse(x: number, y: number, w: number, h: number): this { const u = unit(28); u.forEach((p, i) => { const q = u[(i + 1) % u.length]; this.fillTriangle(x, y, x + (p.x * w) / 2, y + (p.y * h) / 2, x + (q.x * w) / 2, y + (q.y * h) / 2); }); return this; }
  fillCircle(x: number, y: number, r: number): this { const u = unit(sides(r)); u.forEach((p, i) => { const q = u[(i + 1) % u.length]; this.fillTriangle(x, y, x + p.x * r, y + p.y * r, x + q.x * r, y + q.y * r); }); return this; }
  /** From the middle out (every shape the warnings use can be seen whole from its middle). */
  fillPoints(pts: readonly Vec2[], _close = true): this {
    const n = pts.length; if (n < 3) return this; let x = 0, y = 0; for (const p of pts) { x += p.x / n; y += p.y / n; }
    if (n < 5) { for (let i = 1; i + 1 < n; i++) this.fillTriangle(pts[0].x, pts[0].y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y); return this; }
    pts.forEach((p, i) => { const q = pts[(i + 1) % n]; this.fillTriangle(x, y, p.x, p.y, q.x, q.y); }); return this;
  }
  lineBetween(ax: number, ay: number, bx: number, by: number): this { return this.strokePoints([{ x: ax, y: ay }, { x: bx, y: by }], false); }
  strokeCircle(x: number, y: number, r: number): this { return this.strokePoints(unit(sides(r)).map(p => ({ x: x + p.x * r, y: y + p.y * r })), true); }
  strokeRect(x: number, y: number, w: number, h: number): this { return this.strokePoints([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], true); }
  strokeTriangle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): this { return this.strokePoints([{ x: ax, y: ay }, { x: bx, y: by }, { x: cx, y: cy }], true); }
  strokePoints(list: readonly Vec2[], close = false): this {
    const pts = list.filter((p, i) => !i || Math.hypot(p.x - list[i - 1].x, p.y - list[i - 1].y) > 1e-4), n = pts.length; if (n < 2) return this;
    const round = close || (n > 3 && Math.hypot(pts[0].x - pts[n - 1].x, pts[0].y - pts[n - 1].y) < 1e-3), h = this.w / 2, dir = (a: Vec2, b: Vec2) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
    const m = round && !close ? n - 1 : n;   // (its last point is its first again)
    const side = Array.from({ length: m }, (_, i) => {
      const prev = i > 0 ? pts[i - 1] : round ? pts[m - 1] : null, next = i < m - 1 ? pts[i + 1] : round ? pts[0] : null, a = prev ? dir(prev, pts[i]) : dir(pts[i], next!), b = next ? dir(pts[i], next) : a;
      const x = -(a.y + b.y), y = a.x + b.x, l = Math.hypot(x, y) || 1, k = h / Math.max(0.35, (x * -b.y + y * b.x) / l); return { x: (x / l) * k, y: (y / l) * k };
    });
    for (let i = 0; i < (round ? m : m - 1); i++) { const j = (i + 1) % m, p = pts[i], q = pts[j], s = side[i], t = side[j]; this.tri(p.x + s.x, p.y + s.y, q.x + t.x, q.y + t.y, q.x - t.x, q.y - t.y, this.line); this.tri(p.x + s.x, p.y + s.y, q.x - t.x, q.y - t.y, p.x - s.x, p.y - s.y, this.line); }
    return this;
  }
  /** To the graphics card, lying at height `y`. */
  done(y: number): void {
    this.root.position.y = y; this.root.updateMatrixWorld(true); this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'color']) { const a = this.geo.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  dispose(): void { this.geo.dispose(); for (const m of this.mats) m.dispose(); }
}
