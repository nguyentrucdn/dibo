import * as THREE from 'three';
import { SEE_M } from '../../../game/quests/pup';
import type { PupMode, PupState, RaceState } from '../../../game/quests/types';
import type { Vec2 } from '../../../map/types';
import { STRINGS } from '../../../strings';
import { picture, type Puffs } from '../bits';
import { GATE, PUP, gateShape, gateSign, pupParts, speech } from './props';

/** What only the city challenges have: a race's gates and the runaway pup. */
const NEXT = { c: 0xe0357a, css: '#d81b60' }, AFTER = { c: 0x90a4ae, css: '#78909c' };

/** Which gates are up (the next, and faintly the one after it), and the way through each: from the one before. */
export function gatesUp(r: Pick<RaceState, 'gates' | 'next'>, start: Vec2): { i: number; pos: Vec2; dir: number; last: boolean; now: boolean }[] {
  return r.gates.slice(r.next, r.next + 2).map((pos, k) => { const i = r.next + k, from = i ? r.gates[i - 1] : start; return { i, pos, dir: Math.atan2(pos.y - from.y, pos.x - from.x), last: i === r.gates.length - 1, now: k === 0 }; });
}
/** How a dog's legs, back and tail go: `stride` metres it has run. */
export function pupGait(mode: PupMode, t: number, stride: number): { legs: number[]; hop: number; nose: number; tail: number } {
  const fast = mode === 'flee', swing = mode === 'sniff' ? 0.05 : fast ? 0.95 : 0.55, w = stride * (fast ? 1.5 : 2.4);
  // Running, its front legs go together and so do its back legs; trotting, across.
  const legs = (fast ? [0, 0.35, Math.PI, Math.PI + 0.35] : [0, Math.PI, Math.PI, 0]).map(o => Math.sin(w + o) * swing);
  return { legs, hop: mode === 'sniff' ? 0 : Math.abs(Math.sin(w)) * (fast ? 0.22 : 0.07), nose: mode === 'sniff' ? 0.42 + Math.sin(t * 10) * 0.05 : fast ? Math.sin(w) * 0.12 : 0, tail: Math.sin(t * (mode === 'tired' ? 6 : 15)) * 0.6 };
}
const PUP_K = 2.3;

export class Games {
  readonly root = new THREE.Group();
  private gates = new Map<number, { root: THREE.Group; now: boolean }>();
  private dog: { root: THREE.Group; legs: THREE.Mesh[]; tail: THREE.Mesh } | null = null;
  private woof: THREE.Sprite | null = null; private heart: THREE.Sprite | null = null;
  private last: Vec2 = { x: 0, y: 0 }; private dir = 0; private run = 0; private shownRace = false;
  private rings: THREE.Mesh[] = [];
  private paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  constructor(private smoke: Puffs) {}

  race(r: RaceState, start: Vec2, t: number): void {
    const up = gatesUp(r, start); this.shownRace = true;
    for (const [i, g] of this.gates) if (!up.some(u => u.i === i && u.now === g.now)) { this.root.remove(g.root); this.free(g.root); this.gates.delete(i); }
    for (const u of up) {
      let g = this.gates.get(u.i);
      if (!g) {
        const look = u.now ? NEXT : AFTER, root = new THREE.Group(), sign = new THREE.MeshBasicMaterial({ map: gateSign(u.last ? STRINGS.gateFinish : String(u.i + 1), look.css, u.last), toneMapped: false, side: THREE.FrontSide }), post = new THREE.Mesh(gateShape(look.c), this.paint); post.castShadow = true;
        // Read from both sides.
        for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(GATE.w, GATE.w / 8), sign); m.position.set(s * 0.06, GATE.h + 0.3, 0); m.rotation.y = s * Math.PI / 2; root.add(m); }
        root.add(post); if (!u.now) root.scale.setScalar(0.85); root.position.set(u.pos.x, 0.05, u.pos.y); root.rotation.y = -u.dir; this.root.add(root); this.gates.set(u.i, (g = { root, now: u.now }));
      }
      if (u.now) g.root.scale.setScalar(1 + 0.012 * Math.sin(t * 6));
    }
  }

  pup(p: PupState, me: Vec2, t: number, dt: number): void {
    if (!this.dog) {
      const s = pupParts(), root = new THREE.Group(), body = new THREE.Mesh(s.body, this.paint), legs = PUP.hips.map(([x, z]) => { const m = new THREE.Mesh(s.leg, this.paint); m.position.set(x, PUP.hipY, z); return m; }), tail = new THREE.Mesh(s.tail, this.paint);
      tail.position.set(PUP.tail[0], PUP.tail[1], 0); root.add(body, ...legs, tail); root.scale.setScalar(PUP_K); root.traverse(o => { o.castShadow = o.receiveShadow = true; }); this.root.add(root); this.dog = { root, legs, tail };
    }
    // Seen only when you are near: until then you go by its woofs.
    const near = Math.hypot(p.pos.x - me.x, p.pos.y - me.y) <= SEE_M, dx = p.pos.x - this.last.x, dy = p.pos.y - this.last.y, m = Math.hypot(dx, dy);
    if (m > 0.01 && m < 5) { const to = Math.atan2(dy, dx); this.dir += Math.atan2(Math.sin(to - this.dir), Math.cos(to - this.dir)) * Math.min(1, dt * 10); this.run += m; } this.last = { ...p.pos };
    const g = pupGait(p.mode, t, this.run), d = this.dog; d.root.visible = near; d.root.position.set(p.pos.x, 0.08 + g.hop * PUP_K, p.pos.y); d.root.rotation.set(0, -this.dir, -g.nose * 0.5, 'YZX');
    d.legs.forEach((l, i) => { l.rotation.z = g.legs[i] + g.nose * 0.5; }); d.tail.rotation.x = g.tail;
    if (near && p.mode === 'flee' && Math.random() < dt * 14) this.smoke.add({ x: p.pos.x, y: 0.2, z: p.pos.y, vy: 0.6, sec: 0.5, size: 0.7, grow: 1, color: 0xcabfa8, alpha: 0.5 });
    // A woof: what it says, and rings going out, seen over the roofs.
    if (!this.woof) { const s = speech(STRINGS.woof); this.woof = this.sprite(s.map); this.woof.userData.wide = s.wide; this.rings = [0, 1].map(() => { const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); r.renderOrder = 7; this.root.add(r); return r; }); }
    const w = p.woof; this.woof.visible = !!w; this.rings.forEach((r, i) => { r.visible = !!w; if (!w) return; const k = ((2.5 - w.ttl) * 0.8 + i * 0.5) % 1; r.position.set(w.pos.x, 0.25, w.pos.y); r.scale.setScalar(2 + k * 14); (r.material as THREE.MeshBasicMaterial).opacity = (1 - k) * Math.min(1, w.ttl); });
    if (w) { const far = Math.hypot(w.pos.x - me.x, w.pos.y - me.y), h = 1.4 + far * 0.035; this.woof.position.set(w.pos.x, 3.4 + far * 0.02, w.pos.y); this.woof.scale.set(h * this.woof.userData.wide, h, 1); this.woof.material.opacity = Math.min(1, w.ttl * 2); }
    if (p.poof && !this.heart) this.heart = this.sprite(picture(128, 128, c => { c.font = '96px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('❤️', 64, 70); }));
    if (this.heart) { this.heart.visible = !!p.poof; if (p.poof) { const k = 1 - p.poof.ttl / 0.8; this.heart.position.set(p.poof.pos.x, 2 + k * 2.5, p.poof.pos.y); this.heart.scale.setScalar(1.6 + k * 1.4); this.heart.material.opacity = Math.min(1, (1 - k) * 2); } }
  }
  private sprite(map: THREE.Texture) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.center.set(0.5, 0); s.renderOrder = 9; this.root.add(s); return s; }
  private free(g: THREE.Object3D) { g.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; if (m !== (this.paint as unknown)) { m.map?.dispose(); m.dispose(); } } }); }
  dispose(): void { if (this.shownRace) for (const g of this.gates.values()) this.free(g.root); for (const s of [this.woof, this.heart]) if (s) { s.material.map?.dispose(); s.material.dispose(); } for (const r of this.rings) (r.material as THREE.Material).dispose(); this.paint.dispose(); }
}
