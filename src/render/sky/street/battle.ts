import * as THREE from 'three';
import { ABILITY, dashing, deflecting } from '../../../game/abilities';
import { MONSTERS } from '../../../game/battle/battle';
import { BIG, isBuilding, tookOff } from '../../../game/bosses';
import { KIND, isHq } from '../../../game/bossKinds';
import { ENEMY, type Enemy, type EnemyKind } from '../../../game/enemies';
import { UFO } from '../../../game/flight';
import type { Fx } from '../../../game/fx';
import { lookOf, skinOf } from '../../../game/looks';
import type { MonsterKind } from '../../../game/quests/types';
import { WEAPON } from '../../../game/weaponData';
import { dronesAt } from '../../../game/weapons';
import type { Vec2 } from '../../../map/types';
import { drawAbilities } from '../../abilityArt';
import { BOLT, boltShape } from '../../fight/boltArt';
import { drawBigWarnings } from '../../fight/bossArt';
import { drawMonsterTricks, drawNewEnemies } from '../../fight/enemyArt';
import { drawPuddles, drawSkillCues, drawStuck } from '../../fight/groundArt';
import { drawCraft, drawHoles, drawPower } from '../../fight/weaponArt';
import { monsterColor } from '../../monsterArt';
import { Aircraft } from '../aircraft';
import { Pool, picture, type Puffs } from '../bits';
import { Monster3D, partsOf } from '../monsters3d';
import { LIE } from '../shapes';
import { pipsOf, type Disc, type Fighter, type World } from './battleWorld';
import { castleShape, flagAt } from './castle3d';
import { nudge } from './clearance';
import { COURIER, type Folk } from './folk';
import { Ink } from './ink';
import { machineShape, type MachineShape } from './machines';
import { RIDE_K, Ride3D, muzzleOf } from './rides';

/** How high you fly in a street battle: over the roofs, but near enough to the street to see what's on it. */
export const AIR_M = 24;
/** Your shots' height at street level. */
const SHOT_Y = 2;
/** A monster's middle to its skin, for each metre of `size`: as big as the flat ones (11 m wide pictures, mostly air). */
const MONSTER_M = 2.35;
const HOVERS: Partial<Record<MonsterKind, number>> = { bat: 3.6, ghost: 1.2, witch: 0.6 };
type G = Parameters<typeof drawPuddles>[0];
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), far = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y), lerp = (a: number, b: number, k: number) => a + (b - a) * Math.max(0, Math.min(1, k));
const light = (o = {}) => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...o });
/** How far under its middle a monster's feet are, for each metre of size. */
const feet = new Map<MonsterKind, number>();
export function footOf(kind: MonsterKind): number {
  let y = feet.get(kind);
  if (y === undefined) { y = 0; for (const p of partsOf(kind)) { p.g.computeBoundingBox(); const m = new THREE.Matrix4().compose(new THREE.Vector3(...(p.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.turn ?? [0, 0, 0]))), new THREE.Vector3(1, 1, 1)); y = Math.min(y, p.g.boundingBox!.clone().applyMatrix4(m).min.y); } feet.set(kind, y); }
  return y;
}
type Shown = { kind: EnemyKind; shape: MachineShape; root: THREE.Group; body: THREE.Mesh; top: THREE.Mesh | null; extra: THREE.Mesh[]; yard: THREE.Mesh | null; /** Seen through houses. */ through: THREE.Mesh[]; dir: number; last: Vec2; foot: number; hp: number; hurt: number; age: number; kick: number; spin: number; k: number };
type Walker = { body: Monster3D; through: THREE.Mesh[]; kind: MonsterKind; dir: number; last: Vec2; hp: number; hurt: number; age: number; lift: number; color: number; step: number };
type Driver = { ride: Ride3D; craft: Aircraft | null; name: THREE.Sprite | null; lift: number; rolled: number; last: Vec2; lastH: number; bank: number; kick: number; decoy: Ride3D | null; monster: Walker | null; y: number; off: Vec2 };
type Host = { folk: Folk; smoke: Puffs; sparks: Puffs; dark: (x: number, y: number, dir: number, l: number, w: number) => void; sky: THREE.Texture | null; /** How high the house at a spot is (0: none). */ roof: (p: Vec2) => number; solid: (p: Vec2) => boolean };

/**
 * Enemies behind a house (their shots come through it): their shape in one bright colour, drawn where something stands
 * before them. After the city (0), before themselves (2), so that nobody shines through their own front.
 */
const THROUGH_M = 100, through = (color: number) => new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false, fog: false }), SHOOTER = through(0xff1744), MONSTER = through(0xff9100);
const shine = (o: THREE.Mesh, mat: THREE.Material): THREE.Mesh => { const g = new THREE.Mesh(o.geometry, mat); g.renderOrder = 1; o.renderOrder = 2; o.add(g); return g; };

/** Everything a battle adds to the street: machines, monsters, vehicles, shots, warnings, blasts, the castle. It only draws; the rules decide. */
export class Battle {
  readonly root = new THREE.Group();
  private ink = new Ink(); private glow = new Ink(30000, true, 4.3);
  private paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 }); private hot = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.75 }); private ice = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x9be7ff, emissive: 0x2f7f9f, roughness: 0.2 }); private asleep = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x8b8f92, roughness: 0.8 });
  private machines = new Map<number, Shown>(); private monsters = new Map<number, Walker>(); private drivers = new Map<string, Driver>(); private falling: { s: Shown; age: number; dir: number }[] = [];
  private balls = new Pool(new THREE.SphereGeometry(1, 14, 10), light(), 700); private beams = new Pool(new THREE.BoxGeometry(1, 1, 1), light({ transparent: true, opacity: 0.88, depthWrite: false }), 420); private faint = new Pool(new THREE.BoxGeometry(1, 1, 1), light({ transparent: true, opacity: 0.3, depthWrite: false }), 120);
  private solid = new Pool(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.35 }), 200); private cones = new Pool(new THREE.ConeGeometry(1, 1, 12).rotateZ(-LIE), new THREE.MeshStandardMaterial({ roughness: 0.4 }), 160);
  private tails = new Pool(new THREE.ConeGeometry(1, 1, 8, 1, true).rotateZ(LIE).translate(-0.5, 0, 0), light({ transparent: true, opacity: 0.45, depthWrite: false }), 200);
  private rings = new Pool(new THREE.RingGeometry(0.86, 1, 44).rotateX(-LIE), light({ side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }), 90); private domes = new Pool(new THREE.SphereGeometry(1, 28, 18), light({ transparent: true, opacity: 0.13, depthWrite: false }), 40);
  /** Health and pips: always in front, always facing you. */
  private bars = new Pool(new THREE.PlaneGeometry(1, 1), light({ depthTest: false, transparent: true }), 260);
  private chunks = new Pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 160); private bits: { p: THREE.Vector3; v: THREE.Vector3; spin: number; size: number; age: number; color: number }[] = [];
  private waves: { x: number; y: number; z: number; r: number; age: number; sec: number; color: number }[] = []; private arcs: { pts: Vec2[]; age: number }[] = []; private fires: { x: number; y: number; z: number; sec: number }[] = [];
  private signs = new Map<number, { sprite: THREE.Sprite; name: THREE.Sprite | null; ride: Ride3D | null; craft: Aircraft | null; key: string }>(); private pics = new Map<string, THREE.Texture>();
  private castle: { root: THREE.Group; flag: THREE.Mesh; r: number; fall: number } | null = null; private flag: THREE.Group | null = null; private domeOf: THREE.Mesh | null = null;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private w = new THREE.Vector3();
  /** Where it is seen from; what stands that near is seen through. */
  private eye = new THREE.Vector3(); private inTheWay(p: Vec2) { return Math.hypot(p.x - this.eye.x, p.y - this.eye.z) < 11; }
  private t = 0; private world: World | null = null; private cam = new THREE.Quaternion(); private meY = 0; private mePos: Vec2 = { x: 0, y: 0 }; private shook = 0;
  /** Fewer sparks and lights, for slow devices. */
  light = false;
  constructor(private host: Host) {
    this.paint.envMap = host.sky; this.paint.envMapIntensity = 0.6; for (const p of this.pools()) this.root.add(p.mesh); for (const p of [this.solid, this.cones, this.chunks]) p.mesh.castShadow = true;
    for (const [p, n] of [[this.rings, 5], [this.domes, 6], [this.beams, 6], [this.faint, 6], [this.tails, 6], [this.bars, 9]] as const) p.mesh.renderOrder = n; this.root.add(this.ink.root, this.glow.root);
  }
  private pools() { return [this.balls, this.beams, this.faint, this.solid, this.cones, this.tails, this.rings, this.domes, this.bars, this.chunks]; }
  /** You look from your own seat: your vehicle isn't drawn. */
  seat = false;
  /** How high you are (0 on the street). */
  get lift() { return this.meY; }
  /** Where a shooter's shots leave it. */
  tip(e: Enemy): { at: Vec2; up: number } { const s = this.machines.get(e.id), dir = e.aim?.dir ?? s?.dir ?? 0; if (!s) return { at: e.pos, up: 4 }; const [x, y] = s.shape.muzzle, k = s.k; return { at: { x: e.pos.x + Math.cos(dir) * x * k, y: e.pos.y + Math.sin(dir) * x * k }, up: s.root.position.y + y * k }; }
  /** How high a mark over an enemy or a monster goes. */
  topOf(id: number, monster: boolean): number { if (monster) { const m = this.monsters.get(id); return m ? m.body.root.position.y + m.body.root.scale.y * 1.6 + 2 : 6; } const s = this.machines.get(id); return s ? s.root.position.y + s.shape.tall * s.k + 3 : 8; }
  /** At what height things near `p` reach you: the street's, or yours when you fly. */
  reach(p: Vec2, low = 1.1): number { return this.meY < 1 ? low : lerp(this.meY, low, (far(p, this.mePos) - 6) / 45); }

  frame(w: World, t: number, dt: number, cam: THREE.Camera): void {
    this.world = w; this.t = t; cam.getWorldQuaternion(this.cam); cam.getWorldPosition(this.eye); for (const p of this.pools()) p.clear(); this.ink.clear(); this.glow.clear();
    const g = this.ink as unknown as G, glow = this.glow as unknown as G, me = w.fighters[0]; this.mePos = me?.pos ?? this.mePos;
    // On the ground first, so that every warning lies over it.
    drawPuddles(g, t, w.puddles);
    if (w.castle) this.showCastle(w, g, dt);
    for (const d of w.discs) if (!d.ending || Math.floor(t * 6) % 2) { g.fillStyle(d.color, 0.32).fillCircle(d.pos.x, d.pos.y, (d.big ? 6 : 4.4) * (1 + 0.1 * Math.sin(t * 5 + d.id))); g.lineStyle(0.35, 0xffffff, 0.9).strokeCircle(d.pos.x, d.pos.y, d.big ? 5 : 3.6); }
    for (const f of w.fighters) if (!f.out) this.showFighter(f, g, glow, dt); this.dropFighters(w.fighters);
    if (w.field) { drawNewEnemies(g, t, w.field, null); drawBigWarnings(g, glow, t, w.field, null); }
    drawMonsterTricks(g, t, w.monsters, null); drawSkillCues(g, t, w.players, null); drawHoles(g, glow, t, w.holes);
    this.showMachines(w.field?.enemies ?? [], dt); this.showMonsters(w, dt); this.showDiscs(w.discs); this.showShots(w, dt); this.showFlag(w.flag);
    this.lasting(dt);
    const floor = this.meY > 1 ? this.meY - 1.6 : 0.2; this.ink.done(floor); this.glow.done(floor + 0.02); for (const p of this.pools()) p.done();
  }

  // ── Who fights ────────────────────────────────────────────────────────────────────────────────────────────────

  private showFighter(f: Fighter, g: G, glow: G, dt: number) {
    let d = this.drivers.get(f.id); const { host, t } = this;
    if (!d) { d = { ride: new Ride3D().mirror(host.sky), craft: null, name: f.name ? this.label(f.name, '#1565c0') : null, lift: f.craft ? AIR_M : 0, rolled: 0, last: { ...f.pos }, lastH: f.heading, bank: 0, kick: 0, decoy: null, monster: null, y: 0, off: { x: 0, y: 0 } }; this.root.add(d.ride.root); if (d.name) this.root.add(d.name); this.drivers.set(f.id, d); }
    const moved = far(f.pos, d.last), rate = dt > 0 ? wrap(f.heading - d.lastH) / dt : 0; d.lastH = f.heading; if (moved < 20) d.rolled += f.speed ? f.speed * dt : moved; d.last = { ...f.pos }; d.kick = Math.max(0, d.kick - dt * 7);
    d.bank += (Math.max(-1, Math.min(1, rate * 0.45)) - d.bank) * Math.min(1, dt * 7); d.lift += ((f.craft ? AIR_M : 0) - d.lift) * Math.min(1, dt * 2.6); if (!f.craft && d.lift < 0.3) d.lift = 0;
    // (Drawn out of any wall its nose is in.)
    const to = f.craft || f.monster ? { x: 0, y: 0 } : nudge(f.pos, f.heading, host.solid), ease = Math.min(1, dt * 9); d.off.x += (to.x - d.off.x) * ease; d.off.y += (to.y - d.off.y) * ease;
    const x = f.pos.x + d.off.x, z = f.pos.y + d.off.y, dash = dashing(f.ab), jump = dash && f.ride === 'mech' && !f.craft ? Math.sin((1 - f.ab!.dashSec / ABILITY.dash.sec) * Math.PI) * 4.5 : 0, y = d.y = d.lift + jump, blink = f.safe && !dash && Math.floor(t * 10) % 2 === 0, heading = f.heading + (f.wobble > 0 ? Math.sin(f.wobble * 40) * 0.12 : 0), fly = d.lift > 0.5 && (f.craft || d.craft);
    if (f.me) this.meY = d.lift; if (d.name) { d.name.visible = true; d.name.position.set(x, y + (f.monster ? 7 : 6), z); const s = 1.5 + far(f.pos, this.mePos) * 0.03; d.name.scale.set(s * d.name.userData.wide, s, 1); }
    const hid = blink || (f.me && this.seat); d.ride.root.visible = false; if (d.craft) d.craft.root.visible = false;
    if (f.monster) { this.monsterPlayer(f, d, dt, hid); return; }
    const K = RIDE_K[f.ride], small = f.ride === 'scooter' || f.ride === 'hoverbike'; host.dark(x, z, heading, fly ? 7 : small ? 3 : 8 * K, fly ? 7 : small ? 1.4 : 4 * K);
    if (fly) {
      if (!d.craft) { d.craft = new Aircraft(); if (host.sky) d.craft.mirror(host.sky); this.root.add(d.craft.root); }
      if (f.craft) d.craft.show(f.craft); const c = d.craft, roll = dash && f.craft !== 'heli' ? (1 - f.ab!.dashSec / ABILITY.dash.sec) * Math.PI * 2 * (d.bank < 0 ? -1 : 1) : 0, push = 0.7 + Math.abs(f.speed) / 40 + (dash ? 1.6 : 0);
      c.root.visible = !hid; c.root.position.set(x, y + Math.sin(t * 1.7) * 0.25, z); c.root.rotation.set(d.bank + roll, -heading, 0.03); c.root.scale.setScalar(1.25); c.pose({ bank: d.bank, push, missiles: f.arms?.missiles ?? 0, t, grab: !!f.arms?.grab });
      if (c.look !== 'heli' && c.look !== 'racer') for (const [ex, ey, es] of c.engines) host.sparks.flash(x + (Math.cos(heading) * ex - Math.sin(heading) * es) * 1.25, y + ey * 1.25, z + (Math.sin(heading) * ex + Math.cos(heading) * es) * 1.25, 1.6 + push * 0.5, c.light, 0.6);
    } else {
      const lean = small ? d.bank * 0.5 : -d.bank * 0.05; d.ride.show(f.ride); d.ride.root.visible = !(f.me && this.seat) && (!blink || f.ride !== 'scooter'); d.ride.root.position.set(x, 0.08 + y, z); d.ride.root.rotation.y = -heading; d.ride.pose({ t, rolled: d.rolled, gun: f.gun, kick: d.kick, roll: lean, faint: blink ? 0.35 : 1 });
      if (f.ride === 'scooter' && !hid) host.folk.scooter(f.me ? 0xc62f2b : 0x1565c0, COURIER, x, 0.08, z, heading, { roll: lean, turn: -d.bank * 0.3, rolled: d.rolled, box: f.me });
      if ((f.ride === 'tank' || f.ride === 'mbt' || f.ride === 'truck') && Math.abs(f.speed) > 4 && Math.random() < dt * 12 && !this.light) host.smoke.add({ x: x - Math.cos(heading) * 3.2 * K, y: 0.5, z: z - Math.sin(heading) * 3.2 * K, vy: 0.8, sec: 0.8, size: 1.2, grow: 2, color: 0xb9ad98, alpha: 0.4 });
    }
    // What it has round it.
    const at = { pos: f.pos, heading }; if (f.ab) { drawAbilities(g, t, f.ab, at); for (const b of f.ab.bounces) { this.ball(b.pos.x, SHOT_Y, b.pos.y, 0.5, 0xffffff); host.sparks.flash(b.pos.x, SHOT_Y, b.pos.y, 4, 0x00b0ff, 0.9); } }
    if (dash) for (let i = 0; i < 7; i++) { const a = i * 0.9, sx = -Math.sin(heading) * Math.cos(a) * 1.8, sz = Math.cos(heading) * Math.cos(a) * 1.8, sy = y + 1.6 + Math.sin(a) * 1.3, b = 4 + (i % 3) * 1.5; this.beam({ x: x + sx - Math.cos(heading) * 2.5, y: z + sz - Math.sin(heading) * 2.5 }, sy, { x: x + sx - Math.cos(heading) * (2.5 + b), y: z + sz - Math.sin(heading) * (2.5 + b) }, sy, 0.13, i % 2 ? 0x40c4ff : 0xffffff); }
    if (deflecting(f.ab)) { this.dome(f.pos, y + 1.4, 5 + 0.3 * Math.sin(t * 30), 0x40c4ff); this.ring(x, y + 1.4, z, 5.2, 0xffffff); }
    if ((f.arms?.boosts.armour ?? 0) > 0 && (f.arms!.boosts.armour > 2 || Math.floor(t * 8) % 2)) { this.dome(f.pos, y + 1.2, 4.6, 0xffd54f); this.ring(x, y + 0.3, z, 4.7, 0xffd54f); }
    if (f.stuckSec > 0) { drawStuck(g, f.pos, f.stuckSec); this.dome(f.pos, y + 0.6, 3.6, 0xffffff); } if (f.stunSec > 0) this.stars(f.pos, y + 4.5);
    if (f.arms) {
      const { power, beam, grab } = f.arms, [mx, my] = fly ? [3, 0] : muzzleOf(f.ride);
      drawPower(g, glow, t, f.pos, heading, power?.kind === 'tesla' ? power : null, 0); if (f.craft === 'saucer') drawCraft(g, glow, t, f.pos, heading, 'ufo', f.speed, grab);
      if (beam > 0) { const k = 1 + 0.18 * Math.sin(t * 60), from = { x: x + Math.cos(heading) * mx, y: z + Math.sin(heading) * mx }, to = { x: x + Math.cos(heading) * Math.max(beam, mx + 1), y: z + Math.sin(heading) * Math.max(beam, mx + 1) }, ya = y + my, yb = fly ? 2 : my; this.beam(from, ya, to, yb, 0.75 * k, 0xff2d86); this.beam(from, ya, to, yb, 0.3, 0xffffff); for (let i = 0; i <= 8; i++) host.sparks.flash(lerp(from.x, to.x, i / 8), lerp(ya, yb, i / 8), lerp(from.y, to.y, i / 8), i === 8 ? 5 : 3, 0xff4081, 0.55); }
      if (power?.kind === 'drones' && (power.sec > 2 || Math.floor(t * 8) % 2)) for (const p of dronesAt(power, f.pos)) { const dy = y + 4 + Math.sin(t * 5 + p.x) * 0.15; this.lump(p.x, dy, p.y, 0.62, 0x263238); this.ball(p.x, dy - 0.3, p.y, 0.3, 0x00e5ff); for (let i = 0; i < 4; i++) { const a = LIE * i + 0.78; this.ring(p.x + Math.cos(a) * 1, dy + 0.3, p.y + Math.sin(a) * 1, 0.5, 0xcfd8dc); } }
      if (grab && !grab.to) { this.beam(f.pos, y - 1, grab.at, 3, 2.6, 0x76ff03, this.faint); for (let i = 0; i < 4; i++) { const k = (t * 1.6 + i / 4) % 1; this.ring(lerp(grab.at.x, x, k), lerp(2, y - 1, k), lerp(grab.at.y, z, k), 3.2 - k * 2, 0x9cff57); } }
    }
    const fake = f.ab?.decoy;
    if (fake) { d.decoy ??= (() => { const r = new Ride3D().mirror(host.sky); this.root.add(r.root); return r; })(); d.decoy.show(f.ride === 'scooter' ? 'sports' : f.ride); d.decoy.root.position.set(fake.pos.x, 0.08 + d.lift, fake.pos.y); d.decoy.root.rotation.y = -fake.heading; d.decoy.pose({ t, rolled: 0, gun: f.gun, kick: 0, faint: fake.leftSec < 1 && Math.floor(t * 10) % 2 ? 0.2 : 0.62 }); d.decoy.root.visible = true; this.ring(fake.pos.x, 0.4 + d.lift, fake.pos.y, 4 + Math.sin(t * 5) * 0.3, 0xffd54f); } else if (d.decoy) d.decoy.root.visible = false;
  }
  private dropFighters(list: readonly Fighter[]) {
    for (const [id, d] of this.drivers) { const f = list.find(x => x.id === id); if (f && !f.out) continue; for (const o of [d.ride.root, d.craft?.root, d.name, d.decoy?.root, d.monster?.body.root]) if (o) { o.visible = false; if (!f) this.root.remove(o); } if (!f) { d.ride.dispose(); d.craft?.dispose(); d.decoy?.dispose(); d.monster?.body.dispose(); d.name?.material.dispose(); this.drivers.delete(id); } }
  }
  private monsterPlayer(f: Fighter, d: Driver, dt: number, blink: boolean) {
    const m = (d.monster ??= this.walker(f.monster!, 0, f.pos, 1)); m.body.root.visible = !blink; const moving = far(f.pos, m.last) > 0.01; m.dir = f.heading; m.lift = lerp(m.lift, f.leaps ? 5 : HOVERS[f.monster!] ?? 0, dt * 8); m.last = { ...f.pos };
    this.place(m, f.monster!, f.pos, MONSTERS[f.monster!].size, moving, false, dt); m.body.fade(f.ghost ? 0.35 : 1); for (const o of m.through) o.visible = !f.ghost && !f.me;
    // Players stand out from the rest: a red ring under them.
    this.ink.lineStyle(0.6, f.me ? 0xffffff : 0xff1744, 0.95).strokeCircle(f.pos.x, f.pos.y, 4.6 * MONSTERS[f.monster!].size);
  }

  // ── Monsters ──────────────────────────────────────────────────────────────────────────────────────────────────

  private walker(kind: MonsterKind, skin: ReturnType<typeof skinOf>, pos: Vec2, hp: number): Walker { const body = new Monster3D(kind, skin); body.root.rotation.order = 'YZX'; this.root.add(body.root, body.tail); return { body, through: body.root.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh).map(o => shine(o, MONSTER)), kind, dir: Math.atan2(this.mePos.y - pos.y, this.mePos.x - pos.x), last: { ...pos }, hp, hurt: 9, age: 0, lift: HOVERS[kind] ?? 0, color: monsterColor(kind, skin), step: 0 }; }
  private place(m: Walker, kind: MonsterKind, pos: Vec2, big: number, moving: boolean, frozen: boolean, dt: number, busy = false, held = -1) {
    const born = Math.min(1, m.age / 0.4), k = MONSTER_M * big * (0.2 + 0.8 * born * (2 - born)) * (held >= 0 ? 0.6 : 1), t = this.t + m.color * 0.7; if (moving && !frozen) m.step += dt; m.age += dt; m.hurt += dt;
    // They walk with a bounce and a sway.
    const hop = m.lift > 0.2 ? Math.sin(t * 2.6) * 0.3 : Math.abs(Math.sin(m.step * 7)) * 0.32 * big; m.body.root.position.set(pos.x, held >= 0 ? held : 0.05 - footOf(kind) * k + m.lift + hop, pos.y); m.body.root.scale.setScalar(k); m.body.root.rotation.set(m.lift > 0.2 ? 0 : Math.sin(m.step * 7) * 0.08, -m.dir, 0);
    m.body.pose({ t, wind: 0, shut: false, frozen, hurt: m.hurt, busy }); this.host.dark(pos.x, pos.y, 0, 5 * big, 5 * big);
  }
  private showMonsters(w: World, dt: number) {
    const { host, t } = this, live = new Set(w.monsters.map(m => m.id));
    for (const [id, m] of this.monsters) if (!live.has(id)) { const p = m.body.root.position; if (Math.hypot(p.x - this.mePos.x, p.z - this.mePos.y) < 150) { this.spray({ x: p.x, y: p.z }, p.y, 22, 11, m.color, 0.7, 0.6); this.wave({ x: p.x, y: p.z }, 0.6, 7, m.color, 0.4); for (let i = 0; i < 5; i++) host.smoke.add({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 6, sec: 0.5, size: 1.6, grow: 2, color: m.color, alpha: 0.7 }); } this.root.remove(m.body.root, m.body.tail); m.body.dispose(); this.monsters.delete(id); }
    const grabbed = w.fighters.map(f => f.arms?.grab).find(x => x?.m !== undefined);
    for (const x of w.monsters) {
      if (far(x.pos, this.mePos) > 230) { const m = this.monsters.get(x.id); if (m) m.body.root.visible = false; continue; }
      let m = this.monsters.get(x.id); if (!m) this.monsters.set(x.id, (m = this.walker(x.kind, skinOf(x), x.pos, x.hp))); if (m.age === 0 && !x.dig) this.wave(x.pos, 0.4, 6, m.color, 0.5);
      const size = MONSTERS[x.kind].size, big = size * (x.kind === 'king' ? 1 : lookOf(x.id).scale), moved = far(x.pos, m.last), frozen = (x.stunSec ?? 0) > 0 || ((x as { frozenSec?: number }).frozenSec ?? 0) > 0, near = far(x.pos, this.mePos);
      const to = x.face ?? (moved > 0.015 ? Math.atan2(x.pos.y - m.last.y, x.pos.x - m.last.x) : near < 14 ? Math.atan2(this.mePos.y - x.pos.y, this.mePos.x - x.pos.x) : m.dir); if (!frozen) m.dir += wrap(to - m.dir) * Math.min(1, dt * 8); if (x.hp < m.hp - 0.01) m.hurt = 0; m.hp = x.hp;
      const hop = x.hop ? Math.sin(Math.max(0, Math.min(1, 1 - x.hop.leftSec / 0.6)) * Math.PI) * 5 : 0, want = x.wings ? AIR_M : HOVERS[x.kind] ?? 0; m.lift = x.hop ? hop : m.lift + (want - m.lift) * Math.min(1, dt * 2.5); m.last = { ...x.pos };
      const held = grabbed?.m === x.id ? this.heldY(grabbed) : -1; this.place(m, x.kind, x.pos, big, moved > 0.005, frozen, dt, x.fuse !== undefined || !!x.brew, held); const under = x.dig && x.dig.state !== 'up', y = m.body.root.position.y, close = this.inTheWay(x.pos); m.body.root.visible = !under; m.body.fade(close ? 0.3 : 1); for (const o of m.through) o.visible = !close && near < THROUGH_M;
      if (under) { const j = x.dig!.state === 'rise' ? 0.35 : 0.1; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 1.3 + (i % 3) * 0.5 : 0; this.lump(x.pos.x + Math.cos(a) * r + Math.sin(t * 47 + i) * j, 0.25, x.pos.y + Math.sin(a) * r, i ? 0.75 : 1.7, i % 2 ? 0x795548 : 0x5d4037); } if (Math.random() < dt * 14) this.throwBit(x.pos, 0.6, 0.3, 0x5d4037); }
      if (x.dig?.state === 'up') this.stars(x.pos, y + 3 * big); if (frozen) this.dome(x.pos, y, 3.4 * big, 0x80d8ff);
      if (x.wings && !frozen) { const f = Math.sin(t * 16 + x.id) * 0.9; for (const s of [1, -1]) { const a = m.dir + s * LIE; this.beam({ x: x.pos.x + Math.cos(a) * 2 * big, y: x.pos.y + Math.sin(a) * 2 * big }, y + 1, { x: x.pos.x + Math.cos(a) * 5.4 * big, y: x.pos.y + Math.sin(a) * 5.4 * big }, y + 1.6 + f * 2, 0.9, 0xffffff); } }
      if (x.fuse !== undefined) { this.ball(x.pos.x, y + 2.9 * big, x.pos.y, 0.35 + 0.15 * Math.sin(t * 40), 0xfff59d); host.sparks.flash(x.pos.x, y + 2.9 * big, x.pos.y, 4, 0xff6d00, 1); }
      if (x.golden) { host.sparks.flash(x.pos.x, y, x.pos.y, 9 + Math.sin(t * 5), 0xffd54f, 0.4); if (Math.random() < dt * 6) host.sparks.add({ x: x.pos.x + (Math.random() - 0.5) * 4, y: y + Math.random() * 2, z: x.pos.y + (Math.random() - 0.5) * 4, vy: 1.5, sec: 0.7, size: 0.8, color: 0xffe082 }); }
      const pips = pipsOf(x.kind, w.blaster); if (pips.n && near < 130 && !close) { if (pips.tough) this.ink.lineStyle(0.55, 0xe53935, 0.9).strokeCircle(x.pos.x, x.pos.y, 5 * size); for (let i = 0; i < pips.n; i++) this.bar(x.pos, y + 3.5 * big, (i - (pips.n - 1) / 2) * 0.95, 0.68, 0.68, pips.tough ? 0xff5252 : 0xffd600); }
    }
  }

  // ── Machines ──────────────────────────────────────────────────────────────────────────────────────────────────

  private make(e: Enemy): Shown {
    const shape = machineShape(e.kind), root = new THREE.Group(), add = (g: THREE.BufferGeometry, y = 0) => { const o = new THREE.Mesh(g, this.paint); o.castShadow = o.receiveShadow = true; o.position.y = y; root.add(o); return o; }, body = add(shape.body), top = shape.top ? add(shape.top, shape.y) : null, k = e.giant ? BIG.giant.size : 1;
    let yard: THREE.Mesh | null = null; const extra: THREE.Mesh[] = [];
    if (e.kind === 'carrier') { yard = new THREE.Mesh(shape.extra![0], this.paint); yard.position.set(e.pos.x, 0, e.pos.y); yard.receiveShadow = true; this.root.add(yard); if (tookOff(e)) yard.visible = true; } else for (const g of shape.extra ?? []) extra.push(add(g));
    if (e.kind === 'driller') extra[0].position.set(4.6, 3.7, 0);
    root.scale.setScalar(k); root.rotation.order = 'YZX'; this.root.add(root);
    // One whose place is under a roof stands on it.
    const foot = shape.air || shape.heads || isHq(e.kind) || e.site !== undefined || e.kind === 'eggSac' || e.kind === 'siloHatch' || e.kind === 'fortress' ? 0 : this.host.roof(e.pos);
    const plain = isBuilding(e) || e.kind === 'driller' ? [] : [body, ...(top ? [top] : []), ...extra].map(o => shine(o, SHOOTER));
    return { kind: e.kind, shape, root, body, top, extra, yard, through: plain, dir: Math.atan2(this.mePos.y - e.pos.y, this.mePos.x - e.pos.x), last: { ...e.pos }, foot, hp: e.hp ?? 0, hurt: 9, age: 0, kick: 0, spin: 0, k };
  }
  private showMachines(list: readonly Enemy[], dt: number) {
    const { host, t } = this, live = new Set(list.map(e => e.id)), grabbed = this.world!.fighters.map(f => f.arms?.grab).find(x => x?.e !== undefined);
    for (const [id, s] of this.machines) if (!live.has(id)) { if (!this.falling.some(f => f.s === s)) this.root.remove(s.root); if (s.yard) this.root.remove(s.yard); this.machines.delete(id); }
    for (const e of list) {
      let s = this.machines.get(e.id); if (!s) this.machines.set(e.id, (s = this.make(e))); if (s.age === 0 && !e.idle) { this.wave(e.pos, 0.5 + s.foot, 9, 0xff7043, 0.6); }
      s.age += dt; s.hurt += dt; s.kick = Math.max(0, s.kick - dt * 5); if ((e.hp ?? 0) < s.hp - 0.01) s.hurt = 0; s.hp = e.hp ?? 0; const seen = far(e.pos, this.mePos) < 330; s.root.visible = seen; if (s.yard) s.yard.visible = seen; if (!seen) { s.last = { ...e.pos }; continue; } for (const o of s.through) o.visible = !e.idle && far(e.pos, this.mePos) < THROUGH_M;
      const { shape: p, root } = s, b = e.boss, moved = far(e.pos, s.last), frozen = (e.frozenSec ?? 0) > 0, to = Math.atan2(this.mePos.y - e.pos.y, this.mePos.x - e.pos.x), stride = (b?.stride ?? 0) * 0.45;
      const want = p.heads ? b?.heading ?? e.heli?.heading ?? (e.ram && e.ram.state !== 'drive' ? e.ram.dir : moved > 0.02 ? Math.atan2(e.pos.y - s.last.y, e.pos.x - s.last.x) : s.dir) : e.aim?.dir ?? e.wind?.dir ?? to; if (!frozen && !e.idle) s.dir += wrap(want - s.dir) * Math.min(1, dt * 8); s.last = { ...e.pos };
      const up = tookOff(e), aloft = this.meY > 1 && e.kind === 'rammer', air = p.air !== undefined ? p.air + (this.meY > 1 ? Math.max(0, this.meY - p.air) : 0) + Math.sin(t * 1.8 + e.id) * 0.4 : up ? 12 : aloft ? this.meY : 0, held = grabbed?.e === e.id ? this.heldY(grabbed) : -1;
      const born = Math.min(1, s.age / 0.4), y = held >= 0 ? held : Math.max(s.foot, lerp(root.position.y, air, s.age < 0.1 ? 1 : dt * 2)); root.position.set(e.pos.x + (e.ram?.state === 'rev' ? Math.sin(t * 60) * 0.15 : 0) + (s.hurt < 0.1 ? (Math.random() - 0.5) * 0.25 : 0), y + (e.kind === 'walker' ? Math.abs(Math.sin(stride)) * 0.9 : 0), e.pos.y); root.scale.setScalar(s.k * (e.idle || e.tower || e.site !== undefined ? 1 : 0.3 + 0.7 * born) * (held >= 0 ? 0.45 : 1));
      root.rotation.set(0, p.heads ? (e.kind === 'mothership' ? t * 0.7 : -s.dir) : 0, e.kind === 'walker' ? Math.sin(stride) * 0.04 : e.ram?.state === 'stall' ? Math.sin(t * 9) * 0.05 : 0); if (!frozen && !e.idle) s.spin += dt * (e.burst ? 7 : 1) * (p.spins ?? 0);
      if (s.top) { s.top.rotation.y = p.spins ? s.spin : -s.dir - (p.heads ? root.rotation.y : 0); const back = p.spins ? 0 : s.kick * 0.6; s.top.position.set(-Math.cos(s.dir) * back, p.y!, -Math.sin(s.dir) * back); }
      const mat = s.hurt < 0.07 ? this.hot : frozen ? this.ice : e.idle && !e.locked ? this.asleep : this.paint; for (const o of [s.body, s.top, ...s.extra]) if (o && o.material !== mat) o.material = mat;
      if (p.air || up || aloft) host.dark(e.pos.x, e.pos.y, s.dir, e.kind === 'helicopter' || aloft ? 9 : 26, e.kind === 'airship' ? 13 : e.kind === 'helicopter' || aloft ? 9 : 24); else host.dark(e.pos.x, e.pos.y, 0, isHq(e.kind) ? 36 : 9 * s.k, isHq(e.kind) ? 36 : 9 * s.k);
      this.special(e, s, y, dt); if (frozen) this.dome(e.pos, y + 3, 5 * s.k, 0x80d8ff); if (e.ram?.state === 'stall') this.stars(e.pos, y + 4.5);
      if (b && b.phase > 1 || (e.maxHp ? (e.hp ?? 0) < e.maxHp / 3 : e.hp === 1 && ENEMY[e.kind] && !!this.world!.flag)) { const wide = b ? 6 : 1.5, yy = y + p.tall * 0.55 * s.k; if (Math.random() < dt * (b?.phase === 3 ? 16 : 6)) host.smoke.add({ x: e.pos.x + (Math.random() - 0.5) * wide * 2, y: yy, z: e.pos.y + (Math.random() - 0.5) * wide * 2, vy: 4, sec: 1.4, size: b ? 3 : 1.4, grow: 4, color: 0x3a3a3a, alpha: 0.6 }); if (Math.random() < dt * 9) this.flame({ x: e.pos.x + (Math.random() - 0.5) * wide, y: e.pos.y + (Math.random() - 0.5) * wide }, yy, b ? 2.6 : 1.2); }
      // How much it can still take.
      const over = y + p.tall * s.k + 1.2, near = far(e.pos, this.mePos); if (near < 170 && !this.inTheWay(e.pos) && e.hp !== undefined && !(e.tower && e.idle) && !b && !(e.kind === 'driller' && e.locked)) { if (e.giant || e.maxHp !== undefined) { const W = 7, k = Math.max(0, Math.min(1, e.hp / (e.maxHp ?? e.hp))); this.bar(e.pos, over, 0, W + 0.4, 1.1, 0x1b1b1b); this.bar(e.pos, over, -(W * (1 - k)) / 2, W * k, 0.7, 0xff5252); } else for (let i = 0; i < Math.min(12, e.hp); i++) this.bar(e.pos, over, (i - (Math.ceil(e.hp) - 1) / 2) * 0.9, 0.66, 0.66, 0xff5252); }
    }
  }
  /** What only some of them have. */
  private special(e: Enemy, s: Shown, y: number, dt: number) {
    const { host, t } = this, b = e.boss, k = s.k;
    if (e.kind === 'shieldTower' && !((e.frozenSec ?? 0) > 0)) host.sparks.flash(e.pos.x, y + 6.2, e.pos.y, 7, 0x40c4ff, 0.6);
    if (e.kind === 'zapper' && e.zap) host.sparks.flash(e.pos.x, this.tip(e).up, e.pos.y, 6, 0xb388ff, 0.9);
    if (e.kind === 'siloHatch') { const o = s.extra, open = !e.idle && !!e.open; o[0].position.z = lerp(o[0].position.z, open ? 3 : 0, dt * 6); o[1].position.z = -o[0].position.z; o[0].position.y = o[1].position.y = 1; o[2].position.y = lerp(o[2].position.y, open ? 2.2 : -3, dt * 5); if (open) { host.sparks.flash(e.pos.x, 1.5, e.pos.y, 12, 0xff6d00, 0.8); this.ink.lineStyle(0.6, 0x76ff03, 1).strokePoints(Array.from({ length: 25 }, (_, i) => ({ x: e.pos.x + Math.cos((i / 24) * Math.PI * 2 * Math.min(1, e.open! / KIND.silo.openSec)) * 6.8, y: e.pos.y + Math.sin((i / 24) * Math.PI * 2 * Math.min(1, e.open! / KIND.silo.openSec)) * 6.8 })), false); } }
    if (e.kind === 'eggSac') { const w = e.open ? 1 + 0.16 * (1 - e.open / KIND.hive.swellSec) + Math.sin(t * 24) * 0.03 : 1 + Math.sin(t * 2 + e.id) * 0.015; s.body.scale.set(w, w, w); if (e.open) host.sparks.flash(e.pos.x, 3, e.pos.y, 11, 0xaeea00, 0.7); }
    if (e.kind === 'driller' && b?.dig) {
      s.extra[0].rotation.x = t * 9; const under = b.dig.state === 'under', rise = b.dig.state === 'rise', deep = under ? -9 : rise ? -6 : 0; s.root.position.y = lerp(s.root.userData.deep ?? deep, deep, dt * 6); s.root.userData.deep = s.root.position.y; s.root.visible = !under; s.root.rotation.z = rise ? 0.8 : 0;
      if (under || rise) { for (let i = 0; i < 12; i++) { const a = i * 2.4, r = i ? 2 + (i % 4) * 0.8 : 0; this.lump(e.pos.x - Math.cos(b.heading) * (i % 3) * 2 + Math.cos(a) * r, 0.4, e.pos.y - Math.sin(b.heading) * (i % 3) * 2 + Math.sin(a) * r + Math.sin(t * 40 + i) * 0.15, i ? 1.3 : 2.6, [0x795548, 0x5d4037, 0x8d6e63][i % 3]); } if (Math.random() < dt * 30) this.throwBit(e.pos, 1, 0.5, 0x5d4037); }
    }
    if (isHq(e.kind) && e.idle) { const R = BIG.hq.domeM; if (!this.domeOf) { this.domeOf = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, LIE), new THREE.MeshBasicMaterial({ color: 0x29a8ff, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); const net = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1, 3)), new THREE.LineBasicMaterial({ color: 0xb3e5fc, transparent: true, opacity: 0.4 })); this.domeOf.add(net); this.root.add(this.domeOf); } this.domeOf.visible = true; this.domeOf.position.set(e.pos.x, 0, e.pos.y); this.domeOf.scale.set(R, R * 0.95, R); this.domeOf.rotation.y = t * 0.05; } else if (isHq(e.kind) && this.domeOf) this.domeOf.visible = false;
    if (b?.phase === 3 && isHq(e.kind)) host.sparks.flash(e.pos.x, y + 8, e.pos.y, 16 + Math.sin(t * 12) * 3, 0xff3d00, 0.7);
    if (e.kind === 'walker') host.sparks.flash(e.pos.x + Math.cos(s.dir) * 7, y + 14, e.pos.y + Math.sin(s.dir) * 7, 5, 0xff6d00, 0.8);
    if (tookOff(e)) for (const [x, z] of [[-8.5, 9.6], [-8.5, -9.6], [7, 9.6], [7, -9.6]]) host.sparks.flash(e.pos.x + Math.cos(s.dir) * x - Math.sin(s.dir) * z, y + 3.4, e.pos.y + Math.sin(s.dir) * x + Math.cos(s.dir) * z, 9, 0x18ffff, 0.7);
    if (e.kind === 'mothership') host.sparks.flash(e.pos.x, y - 4, e.pos.y, 12 + (b?.spiral ? 8 : 0), 0xe040fb, 0.7);
    if (b?.beam && b.beam.leftSec > 0) { const p = b.beam, N = BIG.fortress, on = p.warnSec <= 0, up = y + 9 * k, end = { x: e.pos.x + Math.cos(p.dir) * N.beamM, y: e.pos.y + Math.sin(p.dir) * N.beamM }, low = this.meY > 1 ? this.meY : 1; if (on) { this.beam(e.pos, up, end, low, 2.2, 0x7c4dff); this.beam(e.pos, up, end, low, 0.9, 0xffffff); for (let i = 1; i < 9; i++) host.sparks.flash(lerp(e.pos.x, end.x, i / 8), lerp(up, low, i / 8), lerp(e.pos.y, end.y, i / 8), 7, 0x7c4dff, 0.6); if (Math.random() < dt * 30) this.flame(end, low, 1.5); } else this.beam(e.pos, up, end, low, 0.4, 0xff9100, this.faint); }
    for (const m of b?.marks ?? []) { const h = 34 * Math.min(1, m.leftSec / m.ofSec), base = this.meY > 1 ? this.meY : 0; this.lump(m.to.x, base + h + 0.6, m.to.y, Math.min(1.1, 0.4 + m.r * 0.13), 0x23282c); this.cone({ x: m.to.x, y: m.to.y }, base + h + 1.8, 0.55, 1.5, 0xff6d00, true); }
    if (b?.spiral && b.spiral.left === KIND.mothership.spiral) this.ring(e.pos.x, y - 4, e.pos.y, 6 + b.spiral.inSec * 14, 0xe040fb);
  }
  private heldY(g: { sec: number; to?: Vec2 }) { return g.to ? AIR_M * 0.5 * Math.min(1, Math.max(0, g.sec) / UFO.throwSec) : AIR_M * 0.5 * (1 - Math.max(0, g.sec) / UFO.liftSec); }

  // ── Things in the air and on the street ───────────────────────────────────────────────────────────────────────

  private showShots(w: World, dt: number) {
    const { host, t } = this, y0 = this.meY > 1 ? this.meY - 0.6 : SHOT_Y;
    for (const s of w.shots) {
      const y = this.meY > 1 ? lerp(y0, 2.5, far(s.pos, this.mePos) / 50) : SHOT_Y;
      if (s.ball) { const r = 1.35 + 0.18 * Math.sin(t * 30 + s.pos.x); this.ball(s.pos.x, y, s.pos.y, r * 0.55, 0xffffff); this.dome(s.pos, y, r, 0xd500f9); this.dome(s.pos, y, r * 1.25, 0x7c1fa0); host.sparks.flash(s.pos.x, y, s.pos.y, 7, 0xd500f9, 0.8); continue; }
      this.comet(s.pos, y, Math.atan2(s.dir.y, s.dir.x), s.big ? 4 : w.gun ?? s.power ?? 1);
    }
    for (const m of w.missiles) { const y = this.meY > 1 ? lerp(y0, 3, far(m.pos, this.mePos) / 40) : 2.4; this.rocket(m.pos, y, Math.atan2(m.dir.y, m.dir.x), 0xff6d00, dt); }
    for (const r of w.field?.rockets ?? []) { const y = this.reach(r.pos, 2); this.rocket(r.pos, y, r.dir, 0xd50000, dt); this.ring(r.pos.x, y, r.pos.y, 2 + 0.3 * Math.sin(t * 20), 0xff1744); }
    for (const b of w.bombs) { const y = Math.max(0.9, this.meY * Math.min(1, b.fuse / 1.2)); this.lump(b.pos.x, y, b.pos.y, 0.95, 0x20272b); if (Math.floor(t * (b.fuse < 0.6 ? 14 : 6)) % 2 === 0) { this.ball(b.pos.x, y + 1.1, b.pos.y, 0.25, 0xff5722); host.sparks.flash(b.pos.x, y + 1.1, b.pos.y, 3.5, 0xff3d00, 1); } }
    for (const m of w.field?.mines ?? []) { const y = this.meY > 1 ? this.meY - 1.2 : 0.5, on = m.armSec <= 0 ? Math.sin(t * 5 + m.id) > -0.3 : Math.floor(t * 8) % 2 === 0; this.lump(m.pos.x, y, m.pos.y, 0.85, 0x2c353a); for (let i = 0; i < 6; i++) { const a = i * 1.047; this.lump(m.pos.x + Math.cos(a) * 0.95, y, m.pos.y + Math.sin(a) * 0.95, 0.2, 0x90a4ae); } this.ball(m.pos.x, y + 0.85, m.pos.y, 0.24, on ? (m.armSec <= 0 ? 0xff1744 : 0xffab00) : 0x4a1010); if (on) host.sparks.flash(m.pos.x, y + 0.9, m.pos.y, 2.6, m.armSec <= 0 ? 0xff1744 : 0xffab00, 0.9); }
    for (const x of w.webs) { const y = this.reach(x.pos, 1.8), d = Math.atan2(x.dir.y, x.dir.x); this.ball(x.pos.x, y, x.pos.y, 0.6, 0xffffff); for (let i = 0; i < 6; i++) { const a = t * 6 + i * 1.047; this.beam({ x: x.pos.x - Math.sin(d) * Math.cos(a) * 1.5, y: x.pos.y + Math.cos(d) * Math.cos(a) * 1.5 }, y + Math.sin(a) * 1.5, x.pos, y, 0.09, 0xffffff); } this.beam({ x: x.pos.x - x.dir.x * 6, y: x.pos.y - x.dir.y * 6 }, y, x.pos, y, 0.1, 0xffffff); }
    for (const h of w.holes) {
      if (h.flySec > 0) { const k = 1 - h.flySec / WEAPON.holes.flySec; this.lump(lerp(h.from.x, h.pos.x, k), 2 + Math.sin(k * Math.PI) * 3, lerp(h.from.y, h.pos.y, k), 0.8, 0x12002b); continue; }
      const y = this.meY > 1 ? this.meY - 1.5 : 4, r = 2.4 + Math.sin(t * 20) * 0.1; this.ball(h.pos.x, y, h.pos.y, r, 0x07000f); this.dome(h.pos, y, r * 1.35, 0x7c4dff); host.sparks.flash(h.pos.x, y, h.pos.y, 13, 0x7c4dff, 0.6); for (let i = 0; i < 10; i++) { const k = 1 - ((t * 1.3 + i / 10) % 1), a = i * 0.63 - t * 5; this.ball(h.pos.x + Math.cos(a) * (r + k * 11), y - 2.4 * k, h.pos.y + Math.sin(a) * (r + k * 11), 0.22, 0xea80fc); }
    }
  }
  private rocket(p: Vec2, y: number, dir: number, color: number, dt: number) {
    this.q.setFromAxisAngle(UP, -dir); const c = Math.cos(dir), s = Math.sin(dir); this.solid.add(this.m.compose(this.v.set(p.x, y, p.y), this.q, this.s.set(1.5, 0.36, 0.36)), 0xeceff1); this.cones.add(this.m.compose(this.v.set(p.x + c * 1.5, y, p.y + s * 1.5), this.q, this.s.set(0.9, 0.34, 0.34)), color);
    this.tails.add(this.m.compose(this.v.set(p.x - c * 1.2, y, p.y - s * 1.2), this.q, this.s.set(2.6 + Math.sin(this.t * 45) * 0.6, 0.4, 0.4)), 0xffb300); this.host.sparks.flash(p.x - c * 1.6, y, p.y - s * 1.6, 3.2, 0xff6d00, 1); if (Math.random() < dt * 40) this.host.smoke.add({ x: p.x - c * 2.4, y, z: p.y - s * 2.4, vy: 0.5, sec: 0.8, size: 0.7, grow: 1.6, color: 0xe3e6e8, alpha: 0.55 });
  }
  /** One of your bolts: a ruby gem with a white heart and a tail. */
  private comet(p: Vec2, y: number, dir: number, level: number) {
    const { r, tail } = boltShape(level), w = r * 0.21, len = tail[tail.length - 1].to * 0.34, x = Math.cos(dir), z = Math.sin(dir); this.q.setFromAxisAngle(UP, -dir); this.balls.add(this.m.compose(this.v.set(p.x, y, p.y), this.q, this.s.set(w * 2.6, w, w)), BOLT.body); this.balls.add(this.m.compose(this.v.set(p.x - x * w * 1.3, y, p.y - z * w * 1.3), this.q, this.s.set(w * 1.9, w * 0.6, w * 0.6)), BOLT.core);
    this.tails.add(this.m.compose(this.v.set(p.x, y, p.y), this.q, this.s.set(len, w * 0.9, w * 0.9)), BOLT.tail); this.host.sparks.flash(p.x, y, p.y, w * 5.5, BOLT.tail, 0.5);
  }
  private showDiscs(list: readonly Disc[]) {
    const live = new Set(list.map(d => d.id)); for (const [id, s] of this.signs) if (!live.has(id)) this.dropSign(id, s);
    for (const d of list) {
      const key = `${d.icon}${d.name ?? ''}`; let s = this.signs.get(d.id); if (s && s.key !== key) { this.dropSign(d.id, s); s = undefined; }
      if (!s) {
        const css = `#${d.color.toString(16).padStart(6, '0')}`, map = this.pic(`${d.icon}${css}`, () => picture(128, 128, c => { c.fillStyle = css; c.beginPath(); c.arc(64, 64, 56, 0, 7); c.fill(); c.lineWidth = 9; c.strokeStyle = '#ffffff'; c.stroke(); c.font = '62px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d.icon, 64, 69); }));
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, toneMapped: false, fog: false })); s = { sprite, name: d.name ? this.label(d.name, '#263238') : null, ride: null, craft: null, key }; if (d.ride) { s.ride = new Ride3D().mirror(this.host.sky); s.ride.show(d.ride); this.root.add(s.ride.root); } if (d.craft) { s.craft = new Aircraft(); if (this.host.sky) s.craft.mirror(this.host.sky); s.craft.show(d.craft); this.root.add(s.craft.root); } this.root.add(sprite); if (s.name) this.root.add(s.name); this.signs.set(d.id, s);
      }
      const base = this.meY > 1 ? this.meY - 1.5 : 0, bob = Math.sin(this.t * 2.5 + d.id) * 0.25, show = !d.ending || Math.floor(this.t * 6) % 2 === 1, real = s.ride?.root ?? s.craft?.root; s.sprite.visible = show; s.sprite.position.set(d.pos.x, base + (real ? 6.4 : 2.6) + bob, d.pos.y); s.sprite.scale.setScalar(real ? 2 : d.big ? 4.2 : 3.2);
      if (real) { real.position.set(d.pos.x, base + 1.2 + bob, d.pos.y); real.rotation.y = this.t * 1.2; real.scale.setScalar(0.62); s.ride?.pose({ t: this.t, rolled: 0, gun: 1, kick: 0 }); s.craft?.pose({ bank: 0, push: 1, missiles: 0, t: this.t }); if (s.craft) real.position.y += 1.5; } if (s.name) { s.name.position.set(d.pos.x, base + (real ? 7.8 : 4.6) + bob, d.pos.y); s.name.scale.set(1.3 * s.name.userData.wide, 1.3, 1); }
      this.beam(d.pos, base, d.pos, base + 13, 0.22, d.color, this.faint);
    }
  }
  private dropSign(id: number, s: { sprite: THREE.Sprite; name: THREE.Sprite | null; ride: Ride3D | null; craft: Aircraft | null }) { for (const o of [s.sprite, s.name, s.ride?.root, s.craft?.root]) if (o) this.root.remove(o); s.sprite.material.dispose(); s.name?.material.dispose(); s.ride?.dispose(); s.craft?.dispose(); this.signs.delete(id); }
  private pic(key: string, make: () => THREE.Texture) { let p = this.pics.get(key); if (!p) this.pics.set(key, (p = make())); return p; }
  private label(text: string, css: string): THREE.Sprite { const wide = Math.max(2.4, text.length * 0.56 + 0.9), map = this.pic(`l${text}${css}`, () => picture(Math.round(wide * 96), 96, c => { const w = wide * 96; c.fillStyle = css; c.globalAlpha = 0.86; c.beginPath(); c.roundRect(2, 6, w - 4, 84, 24); c.fill(); c.globalAlpha = 1; c.font = 'bold 54px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.fillText(text, w / 2, 51, w - 30); })), s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false, fog: false })); s.renderOrder = 8; s.userData.wide = wide; return s; }

  private showCastle(w: World, g: G, dt: number) {
    const c = w.castle!, { x, y } = c.pos, wall = c.r + 6, nearest = Math.min(...w.monsters.map(m => far(m.pos, c.pos) - wall), ...w.players.filter(p => p.role === 'attacker' && p.respawnSec === 0).map(p => far(p.pos, c.pos) - wall)), alarm = nearest < 25 && Math.sin(this.t * 10) > 0;
    if (!this.castle || this.castle.r !== c.r) { if (this.castle) this.root.remove(this.castle.root); const root = new THREE.Group(), body = new THREE.Mesh(castleShape(c.r), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })), flag = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.6, 10, 1).translate(2.5, 0, 0), new THREE.MeshStandardMaterial({ color: 0x2f9bff, side: THREE.DoubleSide, roughness: 0.8 })); body.castShadow = body.receiveShadow = true; flag.position.y = flagAt(c.r); root.add(body, flag); root.position.set(x, 0, y); this.root.add(root); this.castle = { root, flag, r: c.r, fall: 0 }; }
    g.fillStyle(alarm ? 0xff5252 : 0x42a5f5, alarm ? 0.3 : 0.14).fillCircle(x, y, wall * (1 + 0.01 * Math.sin(this.t * 3))); g.lineStyle(0.9, alarm ? 0xff5252 : 0x42a5f5, 0.95).strokeCircle(x, y, wall);
    const k = this.castle, a = k.flag.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(this.t * 6 - a.getX(i) * 1.5) * a.getX(i) * 0.12); a.needsUpdate = true;
    // Broken into: it comes down.
    if (k.fall > 0) { k.fall += dt; k.root.position.y = -Math.min(1, k.fall / 1.2) * c.r * 0.5; k.root.rotation.z = Math.sin(k.fall * 30) * 0.01; if (Math.random() < dt * 30) this.explode({ x: x + (Math.random() - 0.5) * c.r * 1.4, y: y + (Math.random() - 0.5) * c.r * 1.4 }, 4, 5); }
  }
  /** The castle has fallen. */
  castleFalls(): void { if (this.castle && this.castle.fall === 0) this.castle.fall = 0.001; }
  private showFlag(p?: Vec2) {
    if (!p) { if (this.flag) this.flag.visible = false; return; }
    if (!this.flag) { const g = (this.flag = new THREE.Group()), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 13, 12).translate(0, 6.5, 0), new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.5 })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4, 12, 1).translate(3.1, 0, 0), new THREE.MeshStandardMaterial({ color: 0xe53935, side: THREE.DoubleSide, roughness: 0.8 })); cloth.position.y = 11; pole.castShadow = cloth.castShadow = true; g.add(pole, cloth); this.root.add(g); }
    this.flag.visible = true; this.flag.position.set(p.x, 0, p.y); const a = (this.flag.children[1] as THREE.Mesh).geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(this.t * 6 - a.getX(i) * 1.3) * a.getX(i) * 0.12); a.needsUpdate = true;
  }

  // ── What just happened ────────────────────────────────────────────────────────────────────────────────────────

  /** Waves, lightning, debris, fires and falling giants. */
  private lasting(dt: number) {
    const { host, t } = this; this.waves = this.waves.filter(w => (w.age += dt) < w.sec); for (const w of this.waves) this.ring(w.x, w.y, w.z, w.r * (1 - (1 - w.age / w.sec) ** 2), w.color);
    this.arcs = this.arcs.filter(a => (a.age += dt) < 0.18); for (const a of this.arcs) for (let i = 0; i + 1 < a.pts.length; i++) this.lightning(a.pts[i], i ? 3 : this.meY + 2, a.pts[i + 1], this.reach(a.pts[i + 1], 3));
    this.bits = this.bits.filter(b => (b.age += dt) < 1.6 && b.p.y > -0.5); for (const b of this.bits) { b.v.y -= 24 * dt; b.p.addScaledVector(b.v, dt); this.chunks.add(this.m.compose(b.p, this.q.setFromAxisAngle(this.w.set(0.6, 0.5, 0.62), b.age * b.spin), this.s.set(b.size, b.size * 0.5, b.size * 0.8)), b.color); }
    this.fires = this.fires.filter(f => (f.sec -= dt) > 0); for (const f of this.fires) { host.sparks.flash(f.x, f.y + 0.8, f.z, 4 + Math.sin(t * 20 + f.x), 0xff7a1a, 0.6); if (Math.random() < dt * 9) this.flame({ x: f.x + (Math.random() - 0.5) * 2, y: f.z + (Math.random() - 0.5) * 2 }, f.y + 0.3, 1.1); if (Math.random() < dt * 4) host.smoke.add({ x: f.x, y: f.y + 1.5, z: f.z, vy: 3, sec: 1.6, size: 1.4, grow: 3, color: 0x4a4a4a, alpha: 0.45 }); }
    this.falling = this.falling.filter(f => { const k = (f.age += dt) / 1.5, r = f.s.root, sky = r.position.y > 6; r.rotation.z = -k * (sky ? 0.35 : 0.12); r.position.y += (sky ? -13 : -3.4) * dt; r.position.x += Math.cos(f.dir) * (sky ? 14 : 0) * dt; r.position.z += Math.sin(f.dir) * (sky ? 14 : 0) * dt; r.visible = true; const at = { x: r.position.x + (Math.random() - 0.5) * 16, y: r.position.z + (Math.random() - 0.5) * 12 }; if (Math.random() < dt * 9) this.explode(at, Math.max(1, r.position.y + Math.random() * 8), 4); if (k < 1) return true; this.explode({ x: r.position.x, y: r.position.z }, 4, 16); this.fires.push({ x: r.position.x, y: 0, z: r.position.z, sec: 5 }); this.root.remove(r); this.shook = 2; return false; });
  }
  /** Flashes, blasts and sparks for what the rules say happened. How hard it shakes you. */
  happened(list: readonly Fx[], me: Vec2): number {
    this.mePos = me; const { host } = this, close = (p: Vec2, k: number) => k * Math.max(0, 1 - far(p, me) / 60), base = this.meY > 1 ? this.meY : 0; let shake = this.shook; this.shook = 0;
    const on = (p: Vec2) => { let best: Shown | null = null; for (const s of this.machines.values()) if (far(s.last, p) < 5 && (!best || far(s.last, p) < far(best.last, p))) best = s; return best; }, high = (p: Vec2) => { const s = on(p); return s ? s.root.position.y + s.shape.tall * 0.45 * s.k : base || 1.6; };
    for (const e of list) switch (e.k) {
      case 'fire': { const s = on(e.pos); if (s) s.kick = 1; const [x, y] = s?.shape.muzzle ?? [0, 2], at = { x: e.pos.x + Math.cos(e.dir) * x, y: e.pos.y + Math.sin(e.dir) * x }; if (e.kind === 'helicopter') { this.spray(e.pos, base + 0.4, 6, 8, 0xffab40, 0.5); if (s) this.beam(s.last, s.root.position.y, e.pos, base + 0.4, 0.2, 0xffe082); break; } if (e.kind !== 'spinner') { host.sparks.add({ x: at.x, y: (s?.root.position.y ?? 0) + y, z: at.y, sec: 0.12, size: 4, color: 0xffc46b }); host.smoke.add({ x: at.x, y: (s?.root.position.y ?? 0) + y, z: at.y, vy: 1.4, sec: 0.7, size: 1, grow: 2, color: 0xd8d8d8, alpha: 0.5 }); } break; }
      case 'land': case 'bugBlast': this.explode(e.pos, base || 0.8, 3.6); shake = Math.max(shake, close(e.pos, 1)); break;
      case 'zap': this.spray(e.b, base + 0.8, 10, 7, 0x80d8ff, 0.5); break;
      case 'hurt': this.spray(e.pos, base + 1.5, 20, 9, 0xff8a65, 0.6); shake = Math.max(shake, 0.9); break;
      case 'block': case 'bounce': case 'deflect': this.wave(e.pos, base + 1.2, 9, 0x40c4ff); this.spray(e.pos, base + 1.5, 9, 9, 0x80d8ff, 0.5); break;
      case 'shoot': { const f = this.world?.fighters.filter(x => !x.monster).sort((a, b) => far(a.pos, e.pos) - far(b.pos, e.pos))[0], d = f && this.drivers.get(f.id); if (!f || !d) break; d.kick = 1; const [x, y] = f.craft ? [4, 0] : muzzleOf(f.ride), p = { x: f.pos.x + Math.cos(e.dir) * x, z: f.pos.y + Math.sin(e.dir) * x }; host.sparks.add({ ...p, y: d.y + y, sec: 0.08, size: 2.8 + f.gun * 0.5, color: 0xffb27a }); host.sparks.add({ ...p, y: d.y + y, sec: 0.05, size: 1.4, color: 0xffffff }); break; }
      case 'splash': this.spray(e.pos, SHOT_Y, 8, 8, BOLT.light, 0.45); break; case 'ding': case 'clonk': this.spray(e.pos, high(e.pos), 7, 8, 0xeeff41, 0.5, 0.35); break;
      case 'shielded': this.wave(e.pos, high(e.pos), 5.5, 0x2979ff); break; case 'beam': this.spray(e.pos, high(e.pos), 2, 6, 0xff80ab, 0.5, 0.25); break; case 'arc': this.arcs.push({ pts: e.pts, age: 0 }); if (this.arcs.length > 12) this.arcs.shift(); break;
      case 'droneShot': host.sparks.add({ x: e.pos.x, y: base + 4, z: e.pos.y, sec: 0.08, size: 2, color: 0x18ffff }); break;
      case 'boom': this.explode(e.pos, high(e.pos), 6.5); this.fires.push({ x: e.pos.x, y: Math.max(0, high(e.pos) - 3), z: e.pos.y, sec: 5 }); if (this.fires.length > 8) this.fires.shift(); shake = Math.max(shake, close(e.pos, 1.3)); break;
      case 'blast': this.explode(e.pos, base && far(e.pos, me) < 4 ? base : 1.5, Math.min(13, e.r)); shake = Math.max(shake, close(e.pos, 1.5)); break;
      case 'rocketDown': this.explode(e.pos, this.reach(e.pos, 2), 3); break; case 'rocket': case 'launch': host.sparks.add({ x: e.pos.x, y: base + 3, z: e.pos.y, sec: 0.14, size: 5, color: 0xffb300 }); for (let i = 0; i < 4; i++) host.smoke.add({ x: e.pos.x, y: base + 2.5, z: e.pos.y, vx: (Math.random() - 0.5) * 4, vy: 1.5, vz: (Math.random() - 0.5) * 4, sec: 0.9, size: 1.2, grow: 2.4, color: 0xe3e6e8, alpha: 0.5 }); break;
      case 'bigIn': this.wave(e.pos, 1, 30, 0xff7043, 0.9); shake = Math.max(shake, 1); break; case 'bossPhase': this.explode(e.pos, high(e.pos), 9); this.wave(e.pos, 1, 32, 0xff9100, 0.7); shake = Math.max(shake, 1.4); break;
      case 'domeDown': this.wave(e.pos, 1, 46, 0x40c4ff, 1); this.wave(e.pos, 8, 34, 0xe1f5fe, 0.8); this.spray(e.pos, 12, 50, 22, 0x80d8ff, 1); shake = 1.6; break;
      case 'bigDown': { const s = on(e.pos); if (e.boss && s) { this.falling.push({ s, age: 0, dir: Math.atan2(e.pos.y - me.y, e.pos.x - me.x) }); } else { this.explode(e.pos, high(e.pos), 12); this.fires.push({ x: e.pos.x, y: 0, z: e.pos.y, sec: 5 }); } this.wave(e.pos, 1.5, 40, 0xffd54f, 0.9); shake = 2; break; }
      case 'pickup': this.wave(e.pos, base + 1, 8, 0xffd54f); this.spray(e.pos, base + 1.5, 16, 7, 0xffe082, 0.7, 0.6, 3); break;
      case 'emp': this.wave(e.pos, base + 1, e.r, 0x2979ff, 0.6); this.wave(e.pos, base + 2, e.r * 0.7, 0x80d8ff, 0.5); break; case 'holeOpen': this.wave(e.pos, 3, 18, 0x7c4dff, 0.8); shake = Math.max(shake, close(e.pos, 0.6)); break;
      case 'stomp': this.wave(e.pos, 0.5, 11, 0xffb300, 0.5); for (let i = 0; i < 10; i++) this.throwBit(e.pos, 0.4, 0.4, 0x8d8d86); shake = Math.max(shake, close(e.pos, 1)); break;
      case 'crunch': case 'burstOut': this.spray(e.pos, base + 1, 14, 9, 0xffd180, 0.6); for (let i = 0; i < 7; i++) this.throwBit(e.pos, base + 0.6, 0.4, 0x8d6e63); shake = Math.max(shake, close(e.pos, 0.8)); break;
      case 'spit': this.wave(e.pos, 4, 14, 0x76ff03); this.spray(e.pos, 12, 26, 13, 0xaeea00, 0.9); break; case 'brewed': case 'decoyPop': case 'decoy': this.wave(e.pos, base + 1, 7, e.k === 'brewed' ? 0x76ff03 : 0xffd54f); this.spray(e.pos, base + 1.5, 12, 7, e.k === 'brewed' ? 0xc6ff00 : 0xffd54f, 0.6); break;
      case 'takeOff': case 'touchDown': case 'dash': case 'rev': case 'rumble': case 'mineDown': for (let i = 0; i < (e.k === 'takeOff' ? 14 : 5); i++) { const a = Math.random() * 6.28, m = 2 + Math.random() * 5; host.smoke.add({ x: e.pos.x, y: 0.4, z: e.pos.y, vx: Math.cos(a) * m, vy: 0.8, vz: Math.sin(a) * m, sec: 0.8, size: 1.1, grow: 2.2, color: 0xcfc6b4, alpha: 0.5 }); } if (e.k === 'takeOff') this.wave(e.pos, 0.5, 13, 0xffffff); break;
      case 'lift': this.wave(e.pos, 1, 7, 0x76ff03); break;
    }
    return shake;
  }
  /** Into another vehicle: a burst of light going up, or smoke as you drop back. */
  change(up: boolean): void { const y = this.meY; if (up) { this.wave(this.mePos, y + 1, 13, 0xffd54f, 0.7); this.wave(this.mePos, y + 2, 8, 0xffffff, 0.5); this.spray(this.mePos, y + 1, 34, 9, 0xffe082, 0.9, 1, -2); this.host.sparks.add({ x: this.mePos.x, y: y + 1.5, z: this.mePos.y, sec: 0.35, size: 12, grow: 8, color: 0xffffff, alpha: 0.8 }); } else this.explode(this.mePos, y + 1, 4); }
  /** A shot that pinged off, or a monster that popped. */
  pop(p: Vec2, bonk: boolean): void { if (bonk) this.spray(p, 2.5, 6, 7, 0xb0bec5, 0.5, 0.3); else this.wave(p, 1.5, 5.5, 0xffffff, 0.3); }
  /** Your gun fired (a match tells it itself). */
  fired(id: string): void { const d = this.drivers.get(id); if (d) d.kick = 1; }

  private explode(p: Vec2, y: number, r: number) {
    const { smoke, sparks } = this.host, few = this.light ? 0.5 : 1; for (let i = 0; i < 13 * few; i++) { const a = Math.random() * 6.283, s = r * (0.35 + Math.random()); smoke.add({ x: p.x, y, z: p.y, vx: Math.cos(a) * s, vy: Math.random() * s, vz: Math.sin(a) * s, sec: 0.3 + Math.random() * 0.35, size: r * 0.55, grow: r * 0.55, color: [0xff6d00, 0xffab00, 0xffee58, 0xff3d00][i % 4], alpha: 1 }); }
    for (let i = 0; i < 6 * few; i++) smoke.add({ x: p.x + (Math.random() - 0.5) * r, y: y + r * 0.2, z: p.y + (Math.random() - 0.5) * r, vy: 2 + Math.random() * 3, sec: 1 + Math.random(), size: r * 0.5, grow: r * 0.9, color: 0x55504a, alpha: 0.5 });
    this.spray(p, y, 20, r * 3, 0xffc400, Math.min(1.4, r * 0.14), 0.8); sparks.add({ x: p.x, y, z: p.y, sec: 0.25, size: r * 2.8, grow: r, color: 0xff9a3d, alpha: 0.6 }); for (let i = 0; i < 9 * few; i++) this.throwBit(p, y, 0.3 + r * 0.08, [0x37474f, 0x546e7a, 0xe64a19, 0x263238][i % 4], r); this.wave(p, Math.max(0.4, y * 0.6), r * 1.5, 0xffffff, 0.35);
  }
  private throwBit(p: Vec2, y: number, size: number, color: number, r = 3) { if (this.bits.length < 150) this.bits.push({ p: new THREE.Vector3(p.x, y, p.y), v: new THREE.Vector3((Math.random() - 0.5) * r * 4, 5 + Math.random() * (4 + r), (Math.random() - 0.5) * r * 4), spin: 5 + Math.random() * 9, size: size * (0.6 + Math.random()), age: 0, color }); }
  private flame(p: Vec2, y: number, size: number) { this.host.smoke.add({ x: p.x, y, z: p.y, vy: 3, sec: 0.45, size: size * 1.1, grow: size * 0.3, color: Math.random() < 0.5 ? 0xff6d00 : 0xffb300, alpha: 0.9 }); }
  private spray(p: Vec2, y: number, n: number, speed: number, color: number, size: number, sec = 0.6, fall = 13) { for (let i = 0; i < (this.light ? n / 2 : n); i++) { const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.8); this.host.sparks.add({ x: p.x, y, z: p.y, vx: Math.cos(a) * s, vy: (Math.random() * 1.2 - 0.1) * s, vz: Math.sin(a) * s, sec: sec * (0.6 + Math.random() * 0.7), size, color, fall }); } }
  private wave(p: Vec2, y: number, r: number, color: number, sec = 0.5) { this.waves.push({ x: p.x, y, z: p.y, r, age: 0, sec, color }); if (this.waves.length > 30) this.waves.shift(); }

  // ── Shapes ────────────────────────────────────────────────────────────────────────────────────────────────────

  private ball(x: number, y: number, z: number, r: number, c: number) { this.balls.add(this.m.compose(this.v.set(x, y, z), this.q.identity(), this.s.setScalar(r)), c); }
  private lump(x: number, y: number, z: number, r: number, c: number) { this.solid.add(this.m.compose(this.v.set(x, y, z), this.q.identity(), this.s.setScalar(r)), c); }
  private cone(p: Vec2, y: number, r: number, l: number, c: number, down: boolean) { this.cones.add(this.m.compose(this.v.set(p.x, y, p.y), this.q.setFromUnitVectors(X, this.w.set(0, down ? 1 : -1, 0)), this.s.set(l, r, r)), c); }
  private ring(x: number, y: number, z: number, r: number, c: number) { this.rings.add(this.m.compose(this.v.set(x, y, z), this.q.identity(), this.s.setScalar(Math.max(0.01, r))), c); }
  private dome(p: Vec2, y: number, r: number, c: number) { this.domes.add(this.m.compose(this.v.set(p.x, y, p.y), this.q.identity(), this.s.setScalar(r)), c); }
  private bar(p: Vec2, y: number, side: number, w: number, h: number, c: number) { this.w.set(side, 0, 0).applyQuaternion(this.cam); this.bars.add(this.m.compose(this.v.set(p.x, y, p.y).add(this.w), this.cam, this.s.set(w, h, 1)), c); }
  private beam(a: Vec2, ya: number, b: Vec2, yb: number, w: number, c: number, pool = this.beams) { this.v.set(a.x, ya, a.y); this.w.set(b.x, yb, b.y).sub(this.v); const l = this.w.length(); if (l < 0.01) return; this.v.addScaledVector(this.w, 0.5); pool.add(this.m.compose(this.v, this.q.setFromUnitVectors(X, this.w.normalize()), this.s.set(l, w, w)), c); }
  private lightning(a: Vec2, ya: number, b: Vec2, yb: number) { const n = Math.max(4, Math.ceil(far(a, b) / 2.5)); for (const [c, w] of [[0x40c4ff, 0.26], [0xffffff, 0.12]] as const) { let p = a, y = ya; for (let i = 1; i <= n; i++) { const j = i === n ? 0 : 1.6, q = { x: lerp(a.x, b.x, i / n) + (Math.random() - 0.5) * j, y: lerp(a.y, b.y, i / n) + (Math.random() - 0.5) * j }, u = lerp(ya, yb, i / n) + (Math.random() - 0.5) * j; this.beam(p, y, q, u, w, c); p = q; y = u; } } this.host.sparks.flash(b.x, yb, b.y, 5, 0x80d8ff, 0.9); }
  /** Dizzy: stars going round over its head. */
  private stars(p: Vec2, y: number) { for (let i = 0; i < 3; i++) { const a = this.t * 5 + i * 2.094; this.ball(p.x + Math.cos(a) * 1.7, y, p.y + Math.sin(a) * 1.7, 0.34, 0xffeb3b); } }

  dispose(): void {
    for (const m of this.monsters.values()) m.body.dispose(); for (const d of this.drivers.values()) { d.ride.dispose(); d.craft?.dispose(); d.decoy?.dispose(); d.monster?.body.dispose(); d.name?.material.dispose(); } for (const [id, s] of [...this.signs]) this.dropSign(id, s);
    for (const t of this.pics.values()) t.dispose(); for (const m of [this.paint, this.hot, this.ice, this.asleep]) m.dispose(); this.ink.dispose(); this.glow.dispose(); for (const p of this.pools()) (p.mesh.material as THREE.Material).dispose();
  }
}
