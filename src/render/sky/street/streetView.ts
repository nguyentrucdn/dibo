import * as THREE from 'three';
import { MAP_COLORS } from '../../mapStyle';
import type { RunState } from '../../../game/run';
import type { RiderKind } from '../../../game/quests/types';
import type { Fx } from '../../../game/fx';
import { SEE_M } from '../../../game/quests/pup';
import { WEATHER } from '../../../game/weather';
import type { Vec2 } from '../../../map/types';
import { Puffs } from '../bits';
import type { Mover, Place } from '../city';
import { driveAlong } from '../cityMesh';
import type { CityStyle } from '../cityStyle';
import type { Hour } from '../look';
import { Stage } from '../stage';
import { Battle } from './battle';
import type { World } from './battleWorld';
import { Corners } from './corners';
import { BIKE_PAINT, CAR_PAINT, COURIER, Folk, shiny, someone, standing, walking, type Body } from './folk';
import { Games } from './games';
import { Garden } from './garden';
import { catShape, duckShape, pin, speech } from './props';
import type { Quality } from './quality';
import { inRoom, type Room } from './rooms';
import { Shooters } from './shooters';
import { blob, finish } from './shops';

/** Behind you, or higher up and farther back. */
type Cam = { back: number; up: number; ahead: number; look: number };
export const CAMS: Cam[] = [{ back: 8.6, up: 4.5, ahead: 15, look: 0.9 }, { back: 14, up: 9.5, ahead: 13, look: 0.5 }];
/** Battles are seen from higher up and farther back, so that you can read the ground; and from the air. */
export const BATTLE_CAMS: Cam[] = [{ back: 16, up: 10.5, ahead: 17, look: 0.4 }, { back: 25, up: 20, ahead: 15, look: 0 }], AIR_CAMS: Cam[] = [{ back: 21, up: 13, ahead: 34, look: 2 }, { back: 30, up: 24, ahead: 26, look: 0 }];
/** Shadows round you (m); how near a block of shopfronts, its upper floors, people and parked scooters are drawn, for each quality. */
const SHADE_M = 48, REACH: Record<Quality, { block: number; floors: number; people: number; ratio: number }> = { full: { block: 170, floors: 115, people: 60, ratio: 1.75 }, medium: { block: 120, floors: 70, people: 45, ratio: 1.4 }, light: { block: 80, floors: 40, people: 28, ratio: 1 } };
const UP = new THREE.Vector3(0, 1, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), TAXI = 0xe8b32c;
const PICKUP = { icon: '📦', color: 0x2e9e4f, css: '#2e7d32' }, DROP = { icon: '🏠', color: 0xe0357a, css: '#d81b60' }, RIDER: Record<RiderKind, string> = { hurry: '⏱️', carsick: '🤢', party: '🎉' };

/** A run at street level, from behind you. It only reads the run's state; what happens is decided by the game's rules. */
export class StreetView extends Stage {
  private folk = new Folk();
  private corners: Corners;
  private blobs = blob(); private under = 0;
  private smoke: Puffs; private sparks: Puffs;
  private shooters: Shooters; private battle: Battle | null = null;
  private games: Games; private start: Vec2 | null = null;
  private who = new Map<object | string, { body: Body; paint: number; kind: number }>();
  private marks = new Map<string, { root: THREE.Group; pin: THREE.Sprite; ring: THREE.Mesh; beam: THREE.Mesh }>();
  private pins = new Map<string, THREE.Texture>();
  private ducks = new THREE.InstancedMesh(duckShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 60);
  private cat = new THREE.Mesh(catShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  private says: { text: string; sprite: THREE.Sprite } | null = null;
  private t = 0; private rolled = 0; private camH: number; private lastH: number; private camM = 7; private camUp = 4; private lean = 0; private cut = 0.8; private shake = 0; private wobble = 0;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private w = new THREE.Vector3();
  /** Which of CAMS. */
  view = 0;

  constructor(host: HTMLElement, heading: number, hour: Hour, style: CityStyle, place: Place, private level: { /** Inside a house. */ solid: (p: Vec2) => boolean; viet: boolean }, private quality: Quality = 'full', /** A battle; `rooms`: where the big things stand. */ fight?: { rooms: Room[] }) {
    const time = { value: 0 }; super(host, hour, style, place, SHADE_M, { ...level, garden: new Garden(time), detail: quality === 'light' ? 2 : 4, tall: !fight }); this.breeze = time;
    this.smoke = new Puffs(fight ? 760 : 260, false); this.sparks = new Puffs(fight ? 1100 : 500, true); this.shooters = new Shooters(this.smoke, this.sparks); this.games = new Games(this.smoke);
    if (fight) { this.gl.localClippingEnabled = true; this.city.rooms = fight.rooms; this.city.battle = true; this.battle = new Battle({ folk: this.folk, smoke: this.smoke, sparks: this.sparks, dark: (...a) => this.dark(...a), sky: this.mirror?.texture ?? null, roof: p => this.city.roofAt(p), solid: level.solid }); this.shooters.battle = this.battle; this.shooters.throughHouses(); this.scene.add(this.battle.root); }
    this.light = quality === 'light';
    this.camH = this.lastH = heading; this.cam.near = 0.25;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.12;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.14; this.sun.shadow.camera.updateProjectionMatrix();
    shiny(this.mirror!.texture); finish(this.mirror!.texture); this.corners = new Corners(this.gl);
    this.blobs.frustumCulled = this.ducks.frustumCulled = false; this.ducks.castShadow = this.cat.castShadow = this.cat.receiveShadow = true; this.ducks.count = 0; this.cat.visible = false;
    this.scene.add(this.folk.root, this.blobs, this.ducks, this.cat, this.shooters.root, this.games.root, this.smoke.points, this.sparks.points);
    (this.scene.fog as THREE.Fog).near = 60;
  }
  /** Leaves move by this clock. */
  private breeze: { value: number };
  /** How far behind you houses begin to be cut away (m). */
  private behind = 40;

  /** Draw less from now on (or more). */
  setQuality(q: Quality) { if (q === this.quality) return; this.quality = q; this.light = q === 'light'; if (this.battle) this.battle.light = q !== 'full'; this.resize(this.W, this.H); }
  resize(w: number, h: number) {
    super.resize(w, h); this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, REACH[this.quality].ratio)); this.gl.setSize(w, h);
    if (this.quality === 'full') this.corners.size(w, h);
  }

  /** The way the camera looks (for steering, and for which way the arrows point). */
  get heading() { return this.camH; }
  /** Where a spot on the street is on the screen. */
  onScreen(p: Vec2, y = 1 + this.lift): { x: number; y: number } { this.w.set(p.x, y, p.y).project(this.cam); return { x: ((this.w.x + 1) / 2) * this.W, y: ((1 - this.w.y) / 2) * this.H }; }

  /** `world`: in a battle, everything that fights. */
  frame(run: RunState, dt: number, realDt: number, world?: World) {
    this.t += dt; this.time.value = this.breeze.value = this.t; this.under = 0; this.folk.clear();
    if (this.battle) { this.knock(run); if (world) this.battle.frame(world, this.t, dt, this.cam); } else { this.you(run, dt); this.stops(run); }
    this.trouble(run, dt); this.traffic(run.vehicle.pos, dt); this.sayings(run); this.shooters.frame(run.quest.enemies, run.vehicle.pos, this.t, dt);
    this.start ??= { ...run.vehicle.pos }; if (run.quest.race) this.games.race(run.quest.race, this.start, this.t); if (run.quest.pup) { this.games.pup(run.quest.pup, run.vehicle.pos, this.t, dt); if (Math.hypot(run.quest.pup.pos.x - run.vehicle.pos.x, run.quest.pup.pos.y - run.vehicle.pos.y) <= SEE_M) this.dark(run.quest.pup.pos.x, run.quest.pup.pos.y, 0, 2.8, 1.8); }
    this.camera(run, realDt); this.air(run);
    this.folk.done(); this.blobs.count = this.under; this.blobs.instanceMatrix.needsUpdate = true; this.smoke.step(dt); this.sparks.step(dt);
    if (this.quality === 'full') this.corners.render(this.scene, this.cam); else this.gl.render(this.scene, this.cam);
  }

  /** What just happened, for flashes and sparks. */
  happened(list: readonly Fx[], me: Vec2) { this.shake = Math.max(this.shake, this.battle ? this.battle.happened(list, me) : this.shooters.happened(list, me)); }
  /** Your vehicle has changed; a shot pinged off or a monster popped; your gun fired; the castle fell. */
  changed(up: boolean) { this.battle?.change(up); }
  popped(p: Vec2, bonk: boolean) { this.battle?.pop(p, bonk); }
  fired(id = 'me') { this.battle?.fired(id); }
  castleFalls() { this.battle?.castleFalls(); this.shake = 2; }
  /** Whether a spot is in the picture. */
  sees(p: Vec2): boolean { this.w.set(p.x, 2 + (this.battle?.lift ?? 0) * 0.5, p.y).project(this.cam); return this.w.z < 1 && Math.abs(this.w.x) < 1 && Math.abs(this.w.y) < 1; }
  /** Where something `up` metres over a spot is on the screen, and how many pixels a metre is there; null: out of the picture. */
  place(p: Vec2, up: number): { x: number; y: number; px: number } | null { const y = up + this.lift; this.w.set(p.x, y, p.y); const m = this.w.distanceTo(this.cam.position), px = this.H / (2 * Math.tan((this.cam.fov * Math.PI) / 360) * m); this.w.project(this.cam); return this.w.z >= 1 || Math.abs(this.w.x) > 1.05 || Math.abs(this.w.y) > 1.05 ? null : { x: ((this.w.x + 1) / 2) * this.W, y: ((1 - this.w.y) / 2) * this.H, px }; }
  /** Where a mark over an enemy or a monster goes on the screen; null: they aren't in the picture. */
  over(who: { id: number; pos: Vec2 }, monster: boolean): { x: number; y: number } | null { if (!this.sees(who.pos)) return null; const at = this.place(who.pos, (this.battle?.topOf(who.id, monster) ?? 8) - this.lift); return at ? { x: Math.max(14, Math.min(this.W - 14, at.x)), y: Math.max(16, at.y) } : (this.w.set(who.pos.x, 2, who.pos.y).project(this.cam), { x: ((this.w.x + 1) / 2) * this.W, y: 16 }); }
  /** How high you are. */
  get lift() { return this.battle?.lift ?? 0; }

  private dark(x: number, y: number, dir: number, l: number, w: number) { if (this.under < 200) this.blobs.setMatrixAt(this.under++, this.m4.compose(this.v.set(x, 0.16, y), this.q.setFromAxisAngle(UP, -dir), this.s.set(l, 1, w))); }
  /** The same person, paint and car for the same somebody every time. */
  private about(key: object | string, seed: number, rider: boolean) {
    let w = this.who.get(key); if (w) return w;
    let s = Math.floor(Math.abs(seed) * 1e6) + 7; const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 2 ** 32; }; rnd();
    this.who.set(key, (w = { body: someone(rnd, rider), paint: Math.floor(rnd() * 997), kind: [0, 0, 1, 2, 0, 1, 2, 3][Math.floor(rnd() * 8)] })); return w;
  }
  private walker(c: Mover) { return this.about(c, c.len * 7.3 + c.at + c.lane, c.kind === 'bike'); }

  private knock(run: RunState) {
    const v = run.vehicle;
    // A crash or a gust: you wobble, bits of dust fly, the camera shakes.
    if (v.wobbleSec > this.wobble + 0.05) { this.shake = 0.5; for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, m = 1.5 + Math.random() * 3; this.smoke.add({ x: v.pos.x + Math.cos(v.heading) * 1.2, y: 0.5, z: v.pos.y + Math.sin(v.heading) * 1.2, vx: Math.cos(a) * m, vy: 1 + Math.random() * 2, vz: Math.sin(a) * m, sec: 0.5 + Math.random() * 0.3, size: 0.5, grow: 1.1, color: 0xd9cfbd, alpha: 0.5 }); } }
    this.wobble = v.wobbleSec;
  }
  private you(run: RunState, dt: number) {
    const v = run.vehicle, k = 1.12, taxi = run.quest.kind === 'taxi', fast = Math.min(1, Math.abs(v.speed) / 8), rate = dt > 0 ? wrap(v.heading - this.lastH) / dt : 0;
    this.lastH = v.heading; this.lean += (Math.max(-1, Math.min(1, rate * 0.45)) - this.lean) * Math.min(1, dt * 8); this.rolled += v.speed * dt;
    this.knock(run); const heading = v.heading + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.12 : 0);
    if (taxi) { this.folk.car(1, TAXI, v.pos.x, 0.1, v.pos.y, heading, this.rolled); this.dark(v.pos.x, v.pos.y, v.heading, 5.8, 2.8); return; }
    this.folk.scooter(0xc62f2b, COURIER, v.pos.x, 0.1 + Math.sin(this.t * 31) * 0.005 * fast, v.pos.y, heading, { roll: this.lean * 0.5 * fast, turn: -this.lean * 0.45, rolled: this.rolled / k, k, box: true });
    this.dark(v.pos.x, v.pos.y, v.heading, 3, 1.4);
  }

  /** Where to go: a ring on the ground, a beam you see over the roofs, and a sign. Those not yet to be done are pale. */
  private stops(run: RunState) {
    const q = run.quest, left = new Set(this.marks.keys());
    // (A race has gates instead.)
    if (!q.race) for (const st of q.stops) {
      if (st.status === 'done') continue;
      const kind = st.role === 'pickup' ? PICKUP : DROP, key = `${st.id}${st.role}`, icon = q.kind === 'taxi' ? (st.role === 'pickup' ? '🙋' : '🏁') : kind.icon; left.delete(key);
      let m = this.marks.get(key);
      if (!m) {
        const tex = `${icon}${kind.css}${st.num}`; let map = this.pins.get(tex); if (!map) this.pins.set(tex, (map = pin(icon, kind.css, st.num)));
        const see = { color: kind.color, transparent: true, depthWrite: false, toneMapped: false } as const, root = new THREE.Group();
        m = { root, pin: new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false, toneMapped: false })), ring: new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...see, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -20 })), beam: new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ ...see, side: THREE.DoubleSide, fog: false })) };
        m.pin.center.set(0.5, 0); m.pin.renderOrder = 8; root.add(m.pin, m.ring, m.beam); this.scene.add(root); this.marks.set(key, m);
      }
      m.root.position.set(st.target.x, 0, st.target.y);
      const on = st.status === 'active', far = Math.hypot(st.target.x - run.vehicle.pos.x, st.target.y - run.vehicle.pos.y), size = 1.7 + Math.min(far, 260) * 0.045, pulse = 1 + 0.05 * Math.sin(this.t * 5);
      m.root.visible = on || far < 160; m.pin.position.y = 4.2 + Math.sin(this.t * 2) * 0.25 + far * 0.03; m.pin.scale.set(size, size * 1.17, 1); m.pin.material.opacity = on ? 1 : 0.45;
      m.ring.position.y = 0.17; m.ring.scale.setScalar(14 * (on ? pulse : 0.6)); (m.ring.material as THREE.MeshBasicMaterial).opacity = on ? 0.95 : 0.35;
      m.beam.scale.set(0.5 + far * 0.004, 70, 0.5 + far * 0.004); (m.beam.material as THREE.MeshBasicMaterial).opacity = on ? 0.34 : 0.1;
      // A passenger waits at the kerb and waves.
      if (q.kind === 'taxi' && st.role === 'pickup' && on && far < 120) { const w = this.about(key, st.target.x + st.target.y, false), p = this.kerb(st.target, run.vehicle.heading), dir = Math.atan2(run.vehicle.pos.y - p.y, run.vehicle.pos.x - p.x), pose = standing(this.t, 1); this.folk.person(w.body, p.x, 0.05, p.y, dir, { ...pose, arms: [pose.arms[0], [2.5 + Math.sin(this.t * 9) * 0.25, 0.35]] }); this.dark(p.x, p.y, dir, 0.9, 0.8); }
    }
    for (const key of left) this.unmark(key);
  }
  /** A little to the side of a stop, off the middle of the street. */
  private kerb(p: Vec2, heading: number): Vec2 { for (const m of [4.2, 3, 2, 1]) for (const s of [1, -1]) { const at = { x: p.x - Math.sin(heading) * m * s, y: p.y + Math.cos(heading) * m * s }; if (!this.level.solid(at)) return at; } return p; }
  private unmark(key: string) { const m = this.marks.get(key)!; this.scene.remove(m.root); m.pin.material.dispose(); for (const x of [m.ring, m.beam]) { x.geometry.dispose(); (x.material as THREE.Material).dispose(); } this.marks.delete(key); }

  /** Rush hour, ducks crossing, the giant cat. */
  private trouble(run: RunState, dt: number) {
    let ducks = 0; this.cat.visible = false;
    for (const ev of run.chaos) if (ev.active) for (const o of ev.obstacles) {
      const dir = o.vel && (o.vel.x || o.vel.y) ? Math.atan2(o.vel.y, o.vel.x) : 0;
      if (o.sprite === 'car') { const w = this.about(o.id, o.id.length * 3.7 + o.id.charCodeAt(o.id.length - 1) * 1.31, false); this.folk.car(w.kind % 3, CAR_PAINT[w.paint % CAR_PAINT.length], o.pos.x, 0.1, o.pos.y, dir, o.vel ? this.t * Math.hypot(o.vel.x, o.vel.y) : 0); this.dark(o.pos.x, o.pos.y, dir, 5.6, 2.7); }
      else if (o.sprite === 'duck') { if (ducks < 60) { const step = this.t * 9 + ducks; this.ducks.setMatrixAt(ducks++, this.m4.compose(this.v.set(o.pos.x, 0.1 + Math.abs(Math.sin(step)) * 0.12, o.pos.y), this.q.setFromEuler(new THREE.Euler(Math.sin(step) * 0.14, -dir, 0, 'YXZ')), this.s.setScalar(1))); this.dark(o.pos.x, o.pos.y, dir, 1.9, 1.4); } }
      else {
        this.cat.visible = true; const k = 1 + 0.025 * Math.sin(this.t * 2); this.cat.position.set(o.pos.x, 0.08, o.pos.y); this.cat.scale.set(o.radiusM, o.radiusM * k, o.radiusM);
        if (dt > 0 && Math.random() < dt * 0.9) this.smoke.add({ x: o.pos.x + o.radiusM, y: o.radiusM * 0.9, z: o.pos.y, vx: 0.4, vy: 1.3, sec: 2, size: 0.5, grow: 1.2, color: 0xffffff, alpha: 0.5 });
      }
    }
    this.ducks.count = ducks; this.ducks.instanceMatrix.needsUpdate = true;
  }

  /** Everybody else: traffic, walkers, people standing about, parked scooters. */
  private traffic(me: Vec2, dt: number) {
    const near = REACH[this.quality];
    for (const c of this.city.cars) {
      c.at += c.speed * dt;
      const p = driveAlong(c.pts, c.len, c.one ? c.at % c.len : c.at, c.lane), m = Math.hypot(p.x - me.x, p.y - me.y);
      // They wait for you rather than drive through you.
      if (m < 11) { const f = (me.x - p.x) * Math.cos(p.dir) + (me.y - p.y) * Math.sin(p.dir), o = Math.abs(-(me.x - p.x) * Math.sin(p.dir) + (me.y - p.y) * Math.cos(p.dir)); if (f > 0 && o < 1.7) c.at -= c.speed * dt; }
      if (m > { walk: near.people + 15, bike: near.block * 0.7, car: near.block * 1.6 }[c.kind]) continue;
      if (inRoom(this.city.rooms, p)) continue;
      const w = this.walker(c); if (m < 90) this.dark(p.x, p.y, p.dir, { car: 5.6, bike: 2.6, walk: 0.9 }[c.kind], { car: 2.7, bike: 1.1, walk: 0.8 }[c.kind]);
      if (c.kind === 'car') this.folk.car(w.kind, w.kind === 1 ? TAXI : CAR_PAINT[w.paint % CAR_PAINT.length], p.x, 0.1, p.y, p.dir, c.at);
      else if (c.kind === 'bike') this.folk.scooter(BIKE_PAINT[w.paint % BIKE_PAINT.length], w.body, p.x, 0.1, p.y, p.dir, { rolled: c.at });
      else this.folk.person(w.body, p.x, 0.05, p.y, p.dir, walking(c.at));
    }
    this.city.resting.forEach((p, i) => { if (Math.hypot(p.x - me.x, p.y - me.y) < near.people) { this.folk.scooter(BIKE_PAINT[i % BIKE_PAINT.length], null, p.x, 0.06, p.y, p.dir, { roll: 0.1, turn: 0.35 }); this.dark(p.x, p.y, p.dir, 2.3, 1); } });
    for (const b of this.city.blocks) {
      const m = Math.hypot(b.x - me.x, b.y - me.y); b.group.visible = m < near.block; if (b.near) b.near.visible = m < near.floors;
      if (b.group.visible) for (const p of b.idle) if (Math.hypot(p.x - me.x, p.y - me.y) < near.people) { const w = this.about(p, p.r, false); this.folk.person(w.body, p.x, 0.05, p.y, p.dir, standing(this.t, w.paint)); }
    }
  }

  /** What your passenger says. */
  private sayings(run: RunState) {
    const b = run.quest.taxi?.bubble, wait = run.quest.taxi && run.quest.stops.find(s => s.role === 'pickup' && s.status === 'active'), text = b?.text ?? (wait ? RIDER[run.quest.taxi!.rider] : null);
    if (this.says && this.says.text !== text) { this.scene.remove(this.says.sprite); this.says.sprite.material.map!.dispose(); this.says.sprite.material.dispose(); this.says = null; }
    if (!text) return;
    if (!this.says) { const { map, wide } = speech(text), sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false, toneMapped: false })); sprite.center.set(0.5, 0); sprite.renderOrder = 9; sprite.scale.set(0.8 * wide, 0.8, 1); this.scene.add(sprite); this.says = { text, sprite }; }
    const at = b ? run.vehicle.pos : this.kerb(wait!.target, run.vehicle.heading); this.says.sprite.position.set(at.x, 2.2, at.y); this.says.sprite.material.opacity = b ? Math.min(1, b.ttl * 2) : 1;
  }

  /** Behind you; closer when a house is in the way, and lower under eaves. */
  private camera(run: RunState, realDt: number) {
    const v = run.vehicle, up = this.lift, k = Math.min(1, up / 12), low = (this.battle ? BATTLE_CAMS : CAMS)[this.view], sky = AIR_CAMS[this.view], mix = (a: number, b: number) => a + (b - a) * k, C: Cam = this.battle ? { back: mix(low.back, sky.back), up: mix(low.up, sky.up), ahead: mix(low.ahead, sky.ahead), look: mix(low.look, sky.look) } : low, solid = this.level.solid; this.camH += wrap(v.heading - this.camH) * (1 - Math.exp(-realDt * 4.5));
    const c = { x: Math.cos(this.camH), z: Math.sin(this.camH) }; let free = 2.2;
    // (With room at both sides, or a corner would stand between you and the camera.)
    const open = (m: number) => [0, -0.9, 0.9].every(o => !solid({ x: v.pos.x - c.x * m - c.z * o, y: v.pos.y - c.z * m + c.x * o }));
    while (free < C.back && (C.up > 6 || open(free + 0.7))) free += 0.3;
    const beside = (m: number) => { const x = v.pos.x - c.x * this.camM, y = v.pos.y - c.z * this.camM; return solid({ x: x - c.z * m, y: y + c.x * m }); }, tight = C.up < 6 && [-2.2, -1.2, 1.2, 2.2].some(beside);
    this.camUp += ((tight ? 2.35 : C.up) - this.camUp) * Math.min(1, realDt * 4); this.camM += (free - this.camM) * Math.min(1, realDt * (free < this.camM ? 14 : 3));
    this.shake = Math.max(0, this.shake - realDt * 1.2); const j = () => (this.calm ? 0 : (Math.random() - 0.5) * this.shake * 0.5);
    // The light comes along in whole steps, so that shadow edges don't shimmer.
    const step = (n: number) => Math.round(n / 4) * 4, sx = step(v.pos.x + c.x * 28), sz = step(v.pos.y + c.z * 28); this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx, 0, sz).addScaledVector(this.w.set(...this.light0.sunAt).normalize(), 330);
    this.cam.position.set(v.pos.x - c.x * this.camM + j(), 0.1 + up + this.camUp * (0.55 + 0.45 * Math.min(1, this.camM / C.back)) + j(), v.pos.y - c.z * this.camM + j()); this.cam.up.set(0, 1, 0); this.cam.lookAt(v.pos.x + c.x * C.ahead, C.look, v.pos.y + c.z * C.ahead);
    const fov = this.fov() + (this.calm ? 0 : Math.max(0, Math.abs(v.speed) - 8) * (this.battle ? 0.35 : 0.8)); if (Math.abs(fov - this.cam.fov) > 0.05) this.cam.fov = fov; 
    // When a house is in the way, whatever comes between the camera and you is cut away.
    let blocked = up < 6 && this.camM < C.back * 0.85; if (up < 6) for (let m = 2; m < this.camM && !blocked; m += 1.5) blocked = !open(m);
    // (In a battle, from higher up, houses behind you go instead: the street round you stays whole.)
    if (this.battle) { this.behind += ((blocked ? 0.8 : C.back + 12) - this.behind) * Math.min(1, realDt * 7); this.city.cut.normal.set(c.x, 0, c.z); this.city.cut.constant = -(v.pos.x * c.x + v.pos.y * c.z) + this.behind; blocked = false; }
    this.cut += ((blocked ? Math.min(this.camM * 0.55, (this.cam.position.y - up) * 1.15) : 0.8) - this.cut) * Math.min(1, realDt * 6); this.cam.near = Math.max(0.25, this.cut); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    this.smoke.scale.value = this.sparks.scale.value = this.dotPx(); this.faraway(v.pos);
  }
  /** How far you see, and how bright it is, by the weather. (Rain and snow themselves fall in front of everything, drawn by the HUD.) */
  private air(run: RunState) {
    const k = run.weather.kind, fog = this.scene.fog as THREE.Fog, see = WEATHER[k].seeM, grey = k === 'sunny' || k === 'heat' ? 0 : k === 'snow' || k === 'fog' ? 0.75 : 0.55;
    fog.near = see ? see * 0.2 : grey ? 30 : 60; fog.far = see ? see * 1.5 : grey ? this.light0.far * 0.6 : this.light0.far;
    // (In a battle you must see at least as far as they shoot.)
    if (this.battle) { fog.near = Math.max(fog.near, 55); fog.far = Math.max(fog.far, 190); }
    fog.color.set(this.light0.haze).lerp(this.tone.set(k === 'storm' ? 0x5a646c : k === 'rain' ? 0x8d989f : 0xd3d9dc), grey);
    this.sun.intensity = this.light0.sunK * (1 - grey); this.gl.toneMappingExposure = k === 'storm' ? 0.9 : k === 'heat' ? 1.25 : 1.12;
    // Under a grey sky you see grey, not blue.
    if (grey) this.scene.background = fog.color; this.skyBall.visible = !grey; for (const s of this.clouds) s.visible = !grey;
  }
  private tone = new THREE.Color(MAP_COLORS.ground);

  dispose() {
    for (const k of [...this.marks.keys()]) this.unmark(k); for (const t of this.pins.values()) t.dispose();
    this.scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.shooters.dispose(); this.games.dispose(); this.battle?.dispose(); this.corners.dispose(); this.disposeStage();
  }
}
