import * as THREE from 'three';
import { ABILITY, dashing, deflecting } from '../../game/abilities';
import { rideAt, tierDef, type Arsenal, type ArsItemKind } from '../../game/arsenal';
import { bodyR } from '../../game/bosses';
import { UFO } from '../../game/flight';
import { outOfReach } from '../../game/monsterTricks';
import { MELON_SEC, ZAP_HALF_W, type Enemy } from '../../game/enemies';
import type { Fx } from '../../game/fx';
import { skinOf } from '../../game/looks';
import { MONSTERS, MONSTER_HIT_R } from '../../game/battle/battle';
import type { MonsterKind } from '../../game/quests/types';
import { SKY, isSkyKind } from '../../game/skyMonsters';
import type { StreetMonster } from '../../game/streetMonsters';
import type { RunState } from '../../game/run';
import { WEAPON } from '../../game/weaponData';
import { dronesAt } from '../../game/weapons';
import { pointInRing } from '../../map/spatial';
import type { Vec2 } from '../../map/types';
import { drawGround } from '../drawMap';
import type { LatLon } from '../../map/types';
import { MAP_COLORS } from '../mapStyle';
import { monsterColor } from '../monsterArt';
import { Aircraft, freeAircraft } from './aircraft';
import { Pool, Puffs, picture } from './bits';
import { BOLT, boltShape } from '../fight/boltArt';
import { alongStreet, driveAlong, facing, fillLots, inTown, lanesOf, type Square } from './cityMesh';
import { FLY_M, buildingMeshes, type Green, type Mesh } from './houses';
import { MONSTER_LOOKS, Monster3D, freeMonsters, partsOf } from './monsters3d';
import { bikeShape, carShape, leafLook, propShape, treeShape, walkerShape } from './nature';
import { sceneryOf, type Tree } from './scenery';
import { around, type CityStyle } from './cityStyle';
import { LIGHT, cityLook, groundLook, hills, skyBall, type CityLook, type Hour, type Light } from './look';
import { Sights, type Landmark } from './landmarks';
import { PAINT, TOWER_M, machine, muzzleY, type Model } from './models';

/** Squares are drawn this near, and dropped a little farther out; the haze hides both. */
const SEE_M = 560, DROP_M = 700;
/** Shadows: this far round the point ahead of you. */
const SHADE_M = 150;
const SHIRTS = [0xf4f4f4, 0xe5483a, 0x2f7fc4, 0xf2b632, 0x3f9a5a, 0xe98ab0, 0x5b4a8a];
/** Trees have all their leaves this near; poles, stalls and other small things are drawn out to here. */
const FINE_M = 70, SMALL_M = 110;
const CAR_COLORS = [0xe53935, 0xfdd835, 0xeceff1, 0x1e88e5, 0x43a047, 0xfb8c00, 0x37474f];
/** Camera: how far behind and above you, and the point ahead it looks at. */
const CAM = { back: 24, up: 12.5, ahead: 60, down: 4 };
const AIM_RAD = 0.16;
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
/** How big each monster is drawn, times its size in the rules (3 if not here): the winged ones are mostly wings. */
const HEFT: Partial<Record<MonsterKind, number>> = { dragon: 2.3, phoenix: 2.3, gargoyle: 2.7, bat: 2.7, jelly: 2.8 };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const gap = (r: Square['rect'], p: Vec2) => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.y0 - p.y, 0, p.y - r.y1));
const pointer = (v: Vec2, heading: number) => Math.abs(wrap(Math.atan2(v.y, v.x) - heading));

type Car = { key: string; pts: Vec2[]; len: number; at: number; speed: number; color: number; lane: number; kind: 'car' | 'bike' | 'walk' };
type Shown = { model: Model; last: Vec2; dir: number };

/** A cone 1 m long from the origin back along -x, where it comes to a point. */
const TAIL = new THREE.ConeGeometry(1, 1, 8, 1, true).rotateZ(Math.PI / 2).translate(-0.5, 0, 0);
/** The 3D picture of a 3D Survival run. It only reads the run's state; what happens is decided by the game's rules. */
export class SkyView {
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(60, 1, 0.5, 1500);
  private craft = new Aircraft();
  private me = this.craft.root;
  private shadow: THREE.Mesh;
  private shield: THREE.Mesh;
  private squares: Square[] = [];
  private drawn = new Map<string, THREE.Group>();
  private filled = new Set<string>();
  private look: CityLook;
  private light0: Light;
  private sun: THREE.DirectionalLight;
  private time = { value: 0 };
  private cars: Car[] = [];
  private carPool = new Pool(carShape(), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x556066 }), 90);
  private bikePool = new Pool(bikeShape(), new THREE.MeshLambertMaterial({ vertexColors: true }), 130);
  private walkPool = new Pool(walkerShape(), new THREE.MeshLambertMaterial({ vertexColors: true }), 120);
  private chunkPool = new Pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 90);
  private chunks: { p: THREE.Vector3; v: THREE.Vector3; spin: number; size: number; age: number; color: number }[] = [];
  private machines = new Map<number, Shown>();
  private monsters = new Map<number, { body: Monster3D; y: number; dir: number; hp: number; hurt: number; lean: number; /** How high its head has been, for a Serpent's body. */ ys: number[]; color: number }>();
  private items = new Map<number, THREE.Sprite>();
  /** The aircraft on offer: the real thing, turning, with its name. */
  private offers = new Map<number, { craft: Aircraft; name: THREE.Sprite }>();
  private names = new Map<string, THREE.Texture>();
  private itemTex = new Map<ArsItemKind, THREE.Texture>();
  private fake = new Aircraft();
  private decoy = this.fake.root;
  private reticle: THREE.Sprite;
  private balls = new Pool(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), 400);
  private beams = new Pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.82, depthWrite: false }), 200);
  private faint = new Pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false }), 80);
  /** Your bolts' tails: long cones, their point at the back; one solid, one of light inside it. */
  private tails = new Pool(TAIL, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }), 200);
  private trails = new Pool(TAIL, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }), 200);
  private rings = new Pool(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }), 80);
  private domes = new Pool(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false }), 20);
  private glow = new Puffs(700, true);
  private smoke = new Puffs(260, false);
  private waves: { x: number; y: number; z: number; r: number; age: number; sec: number; color: number }[] = [];
  private arcs: { pts: Vec2[]; age: number }[] = [];
  /** How far a shot is from what it was meant for, worked out when it is first seen, so it climbs or dives to it. */
  private paths = new WeakMap<object, { y0: number; y1: number; m: number }>();
  private flown = new WeakMap<object, { last: Vec2; m: number }>();
  private camH = 0; private bank = 0; private lastH = 0; private roll = 0; private shakeM = 0; private kick = 0; private t = 0; private dead = 0;
  private W = 1; private H = 1;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private w = new THREE.Vector3();
  /** Fewer sparks and no shaking (slow phones, or people who asked for less movement). */
  light = false; calm = false;

  constructor(host: HTMLElement, heading: number, private icon: (k: ArsItemKind) => { icon: string; color: number }, hour: Hour, private style: CityStyle, /** What is known of the place: which spots are bare ground, whether the map has too few houses, and where the old town is. */ private place: { open: (p: Vec2) => boolean; sparse: boolean; old?: (p: Vec2) => boolean; center: LatLon; /** What stands on its horizon, and where. */ sights: [Landmark, number, number][] }) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const el = this.gl.domElement;
    el.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none'; el.dataset.sky = '1';
    host.prepend(el);
    this.camH = this.lastH = heading;
    const light = this.light0 = LIGHT[hour];
    this.skyBall = skyBall(light); this.mirrorSky(light); this.scene.add(this.skyBall);
    this.scene.fog = new THREE.Fog(light.haze, 170, light.far);
    this.scene.add(new THREE.HemisphereLight(light.air, light.ground, light.airK));
    this.sun = new THREE.DirectionalLight(light.sun, light.sunK); this.scene.add(this.sun, this.sun.target);
    // Real shadows; a slow device does without (see `resize`).
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -SHADE_M, right: SHADE_M, top: SHADE_M, bottom: -SHADE_M, near: 10, far: 700 }); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.6;
    const land = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: style.ground ?? MAP_COLORS.ground }));
    land.position.y = -0.4; this.scene.add(land);
    this.look = cityLook(light, style); if (light.lit) { this.silk.emissive.set(0xffffff); this.silk.emissiveIntensity = 0.45; this.silk.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * 1.6;'); }; }
    const soft = picture(64, 64, c => { const g = c.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }));
    this.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(5.6, 2), new THREE.MeshBasicMaterial({ color: 0x40c4ff, transparent: true, opacity: 0.3, depthWrite: false }));
    this.reticle = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true, map: picture(128, 128, c => { c.lineWidth = 9; c.strokeStyle = '#ffffff'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(64, 64, 50, i * Math.PI / 2 + 0.35, (i + 1) * Math.PI / 2 - 0.35); c.stroke(); } c.fillStyle = '#ffffff'; c.beginPath(); c.arc(64, 64, 6, 0, 7); c.fill(); }) }));
    this.reticle.renderOrder = 9;
    this.decoy.visible = false;
    this.scene.add(this.me, this.decoy, this.shadow, this.shield, this.reticle, this.balls.mesh, this.beams.mesh, this.faint.mesh, this.tails.mesh, this.trails.mesh, this.rings.mesh, this.domes.mesh, this.carPool.mesh, this.bikePool.mesh, this.walkPool.mesh, this.chunkPool.mesh, this.smoke.points, this.glow.points);
    this.addClouds();
    if (style.hills) this.scene.add((this.range = hills(light, ...style.hills)));
    if (place.sights.length) { this.sights = new Sights(place.sights, place.center, light); this.scene.add(this.sights.root); }
  }

  private skyBall: THREE.Group;
  private range: THREE.Group | null = null;
  private sights: Sights | null = null;
  private mirror: THREE.WebGLRenderTarget | null = null;
  /** The jets' paint and glass mirror this run's sky, and the ground's colour below. */
  private mirrorSky(light: Light) {
    const s = new THREE.Scene(), land = new THREE.Mesh(new THREE.CircleGeometry(1250, 24).rotateX(-Math.PI / 2).translate(0, -60, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.style.ground ?? MAP_COLORS.ground).multiplyScalar(light.lit ? 0.35 : 0.75) })), pm = new THREE.PMREMGenerator(this.gl);
    s.add(this.skyBall, land); this.mirror = pm.fromScene(s, 0.02, 1, 3000);
    this.craft.mirror(this.mirror.texture); this.fake.mirror(this.mirror.texture);
    pm.dispose(); land.geometry.dispose(); land.material.dispose();
  }
  private clouds: THREE.Sprite[] = [];
  private addClouds() {
    const map = picture(256, 128, c => { for (const [x, y, r] of [[70, 80, 34], [110, 60, 44], [160, 66, 40], [195, 84, 28]]) { const g = c.createRadialGradient(x, y, 4, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 128); } });
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: 0.85, color: this.light0.cloud });
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(mat); s.scale.set(190 + (i % 4) * 50, 85 + (i % 3) * 20, 1); this.clouds.push(s); this.scene.add(s); }
  }

  resize(w: number, h: number) {
    this.W = w; this.H = h;
    this.gl.setPixelRatio(this.light ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    if (this.light) this.sun.castShadow = false;
    this.shadow.visible = !this.sun.castShadow;
    this.gl.setSize(w, h);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  /** Upright phones see less to the sides, so they get a taller view. */
  private fov() { const a = this.W / this.H; return a >= 1.1 ? 60 : Math.min(86, (2 * Math.atan(Math.tan(0.52) / Math.max(0.4, a) * 0.8) * 180) / Math.PI); }

  add(squares: Square[]) { this.squares.push(...squares); }

  private warm: Monster3D[] = [];
  /** Makes every monster ready while the game is loading, so that none makes it stutter when it first turns up. */
  warmUp() {
    for (const k of MONSTER_LOOKS) partsOf(k);
    // (Kept until the view closes: throwing them away would throw their shaders away too.)
    this.warm = [new Monster3D('slime', 0), new Monster3D('dragon', 0)]; for (const m of this.warm) this.scene.add(m.root);
    this.gl.compile(this.scene, this.cam); for (const m of this.warm) this.scene.remove(m.root);
  }

  /** Draws the nearest missing square (one a frame, so flying stays smooth) and drops the far ones. `all`: everything in sight, before you start. */
  grow(pos: Vec2, all = false) {
    for (const s of this.squares) if (this.drawn.has(s.key) && gap(s.rect, pos) > DROP_M) this.drop(s.key);
    const near = this.squares.filter(s => !this.drawn.has(s.key) && gap(s.rect, pos) < SEE_M).sort((a, b) => gap(a.rect, pos) - gap(b.rect, pos));
    // (Placing made-up houses and drawing them each take a while: one a frame.)
    if (all) for (const s of near) this.build(s); else if (near.length && !this.fill(near[0])) this.build(near[0]);
    for (const p of this.greens.values()) { const m = gap(p.rect, pos), close = m < FINE_M && !this.light; p.fine.visible = close; p.far.visible = !close; p.small.visible = m < (this.light ? 50 : SMALL_M); }
  }

  /** Houses where the map has none, once for each square: coming back finds the same ones. Whether there was anything to do. */
  private fill(s: Square): boolean {
    if (!this.place.sparse || this.filled.has(s.key)) return false;
    const { medina, packed } = this.style, q = s.rect, old = medina && around(medina, this.place.center)({ x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 }), roads = old ? [...s.roads, ...lanesOf(q)] : s.roads;
    this.filled.add(s.key); s.buildings = [...s.buildings, ...fillLots(roads, p => p.x > q.x0 && p.x < q.x1 && p.y > q.y0 && p.y < q.y1 && this.place.open(p), [], inTown({ rect: q, roads }) ? packed : 0)];
    return true;
  }

  private build(s: Square) {
    const g = new THREE.Group(), w = s.rect.x1 - s.rect.x0, h = s.rect.y1 - s.rect.y0, px = Math.min(1024, Math.round(Math.max(w, h) * (this.light ? 1.5 : 2.4)));
    const map = picture(px, px, c => drawGround(c, s.rect, s.areas, s.roads, px, px, this.style.ground));
    map.anisotropy = 8;
    const lamps = s.roads.filter(r => r.cls !== 'alley').flatMap(r => alongStreet(r.pts, 26, r.widthM / 2 + 1.4)).filter(p => p.x >= s.rect.x0 && p.x < s.rect.x1 && p.y >= s.rect.y0 && p.y < s.rect.y1);
    // Lamplight in pools along the streets.
    const glow = this.light0.lit ? picture(256, 256, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'lighter'; for (const p of lamps) { const x = ((p.x - s.rect.x0) / w) * 256, y = ((p.y - s.rect.y0) / h) * 256, d = c.createRadialGradient(x, y, 0, x, y, 13); d.addColorStop(0, 'rgba(255,190,105,0.6)'); d.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = d; c.fillRect(x - 13, y - 13, 26, 26); } }) : undefined;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), groundLook(map, this.time, this.light0, glow)); floor.receiveShadow = true;
    floor.position.set((s.rect.x0 + s.rect.x1) / 2, 0, (s.rect.y0 + s.rect.y1) / 2); floor.userData.own = true;
    g.add(floor);
    this.fill(s);
    const { walls, shops, roofs, greens } = buildingMeshes(s.buildings, ring => THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(p.x, p.y)), []), this.style, { street: facing(s.roads), old: this.place.old });
    const mesh = (m: Mesh, mat: THREE.Material) => {
      if (!m.index.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(m.color.map(v => v ** 2.2), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2)); geo.setIndex(m.index);
      const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; g.add(o);
    };
    walls.forEach((m, i) => mesh(m, this.look.walls[i])); shops.forEach((m, i) => mesh(m, this.look.shops[i])); roofs.forEach((m, i) => mesh(m, this.look.roofs[i]));
    this.plant(s, g, greens);
    const mine = (p: Vec2) => p.x >= s.rect.x0 && p.x < s.rect.x1 && p.y >= s.rect.y0 && p.y < s.rect.y1;
    for (const r of s.roads) {
      const len = r.pts.slice(1).reduce((m, p, i) => m + Math.hypot(p.x - r.pts[i].x, p.y - r.pts[i].y), 0);
      if (r.cls === 'alley' || len < 60 || !mine(r.pts[0])) continue;
      // Streets full of motorbikes hold more of them than of cars.
      for (let i = 0; i < Math.min(8, (len / 70) * (1 + this.style.bikes * 1.5)); i++) { const bike = Math.random() < this.style.bikes; this.cars.push({ key: s.key, pts: r.pts, len, at: Math.random() * len * 2, speed: 7 + Math.random() * 6, color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)], lane: Math.max(1.2, r.widthM / 4) + (bike ? Math.random() * 1.6 - 0.4 : 0), kind: bike ? 'bike' : 'car' }); }
      for (let i = 0; i < Math.min(6, len / 45); i++) this.cars.push({ key: s.key, pts: r.pts, len, at: Math.random() * len * 2, speed: 1 + Math.random() * 0.7, color: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], lane: r.widthM / 2 + 0.6 + Math.random(), kind: 'walk' });
    }
    this.scene.add(g); this.drawn.set(s.key, g);
  }

  private shapes = new Map<string, THREE.BufferGeometry>();
  private shape(key: string, make: () => THREE.BufferGeometry) { let g = this.shapes.get(key); if (!g) this.shapes.set(key, (g = make())); return g; }
  /** Trees and everything else standing about: each kind in one draw. Trees are finer close by, and small things are only drawn there. */
  private plant(s: Square, g: THREE.Group, greens: Green[]) {
    const near = new Map<string, Vec2[][]>(), cell = (p: Vec2) => `${Math.floor(p.x / 20)},${Math.floor(p.y / 20)}`;
    for (const b of s.buildings) { const xs = b.ring.map(p => p.x), ys = b.ring.map(p => p.y); for (let x = Math.floor(Math.min(...xs) / 20); x <= Math.floor(Math.max(...xs) / 20); x++) for (let y = Math.floor(Math.min(...ys) / 20); y <= Math.floor(Math.max(...ys) / 20); y++) { const k = `${x},${y}`, l = near.get(k); if (l) l.push(b.ring); else near.set(k, [b.ring]); } }
    const { trees, stands, wires } = sceneryOf(s, this.style, { clear: p => !near.get(cell(p))?.some(r => pointInRing(p, r)), open: this.place.open, light: this.light });
    const fine = new THREE.Group(), far = new THREE.Group(), small = new THREE.Group(), c = new THREE.Color();
    const many = <T extends Vec2>(list: T[], geo: THREE.BufferGeometry, mat: THREE.Material, into: THREE.Group, at: (t: T, i: number) => { y?: number; dir: number; size: number; color?: number }, shade = true) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((t, i) => { const a = at(t, i); im.setMatrixAt(i, this.m4.compose(this.v.set(t.x, a.y ?? 0, t.y), this.q.setFromAxisAngle(UP, -a.dir), this.s.setScalar(a.size))); if (a.color !== undefined) im.setColorAt(i, c.set(a.color)); });
      im.castShadow = shade; into.add(im);
    };
    for (const o of greens) stands.push({ kind: o.kind, x: o.x, y: o.z, up: o.y, dir: o.x * 7, size: o.size });
    for (const kind of new Set(trees.map(t => t.kind))) {
      const list = trees.filter(t => t.kind === kind), at = (t: Tree, i: number) => ({ dir: i * 1.7, size: t.size, color: [0xffffff, 0xe6ecd8, 0xfff6e0, 0xdfe8dc][i % 4] });
      if (!this.light) many(list, this.shape(`${kind}+`, () => treeShape(kind, true)), this.leafMat, fine, at);
      many(list, this.shape(kind, () => treeShape(kind, false)), this.leafMat, far, at);
    }
    for (const kind of new Set(stands.map(t => t.kind))) many(stands.filter(t => t.kind === kind), this.shape(`p${kind}`, () => propShape(kind)), kind === 'lantern' ? this.silk : this.propMat, small, t => ({ y: t.up ?? (kind === 'sampan' || kind === 'swan' || kind === 'rowboat' ? 0.05 : 0), dir: t.dir, size: t.size, color: t.color ?? 0xffffff }), ['lamp', 'pole', 'stall', 'parked', 'sampan', 'swan'].includes(kind));
    if (wires.length) {
      const p: number[] = [], N = 6, at = (w: (typeof wires)[number], k: number) => { const t = k / N; return [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t - w.sag * 4 * t * (1 - t), w.a[2] + (w.b[2] - w.a[2]) * t]; };
      for (const w of wires) for (let k = 0; k < N; k++) p.push(...at(w, k), ...at(w, k + 1));
      small.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), this.wireMat));
    }
    g.add(fine, far, small); this.greens.set(s.key, { rect: s.rect, fine, far, small });
  }
  private greens = new Map<string, { rect: Square['rect']; fine: THREE.Group; far: THREE.Group; small: THREE.Group }>();
  private leafMat = leafLook(this.time);
  private propMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private silk = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a1a08 });
  private wireMat = new THREE.LineBasicMaterial({ color: 0x1f2326, transparent: true, opacity: 0.75 });

  private drop(key: string) {
    const g = this.drawn.get(key);
    if (!g) return;
    g.traverse(o => {
      if (o instanceof THREE.InstancedMesh) { o.dispose(); return; }
      if (o instanceof THREE.LineSegments) { o.geometry.dispose(); return; }
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      if (o.userData.own) { const m = o.material as THREE.MeshLambertMaterial; m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
    });
    this.scene.remove(g); this.drawn.delete(key); this.greens.delete(key); this.cars = this.cars.filter(c => c.key !== key);
  }

  // ── Each frame ────────────────────────────────────────────────────────────────────────────────────────────────

  frame(run: RunState, dt: number, realDt: number) {
    this.t += dt; this.time.value = this.t;
    const q = run.quest, v = run.vehicle, f = q.enemies!, a = q.arsenal!, ab = q.abilities;
    for (const p of [this.balls, this.beams, this.faint, this.tails, this.trails, this.rings, this.domes, this.carPool, this.bikePool, this.walkPool, this.chunkPool]) p.clear();
    this.fly(run, dt, realDt);
    const target = this.target(run);
    this.showMachines(f.enemies, v.pos, dt, a);
    this.showMonsters(a.monsters, v.pos, dt, a);
    this.showItems(a.items, a); this.showBeam(a, v.pos);
    this.traffic(v.pos, dt); this.debris(dt);
    // Their shots climb to you; yours dive to whatever is in front of you.
    for (const b of f.bullets) {
      // A monster's own: fire, sparks, or a ray, all at your height.
      if (b.look) { const c = { fire: 0xff6d00, spark: 0xfff176, ray: 0xff1744, slime: 0x76ff03 }[b.look]; if (b.look === 'ray') this.dart(b.pos, FLY_M, Math.atan2(b.vel.y, b.vel.x), 11, 0.5, c); else { this.dot(b.pos.x, FLY_M, b.pos.y, b.look === 'fire' ? 1.25 + Math.sin(this.t * 25) * 0.15 : 0.6, b.look === 'fire' ? 0xffc107 : 0xffffff); this.glow.flash(b.pos.x, FLY_M, b.pos.y, b.look === 'fire' ? 7.5 : 4.5, c, 0.85); if (b.look === 'fire' && dt > 0 && !this.light) this.glow.add({ x: b.pos.x, y: FLY_M, z: b.pos.y, vy: 1, sec: 0.35, size: 2.4, color: 0xff3d00, alpha: 0.6 }); } continue; }
      const p = this.path(b, () => ({ y0: TOWER_M + 2, y1: FLY_M, m: Math.max(12, Math.hypot(b.pos.x - v.pos.x, b.pos.y - v.pos.y)) }));
      const y = this.yAt(p, b.flownM), c = b.kind === 'bolt' ? 0xff3d00 : b.kind === 'pellet' ? 0x00b8d4 : 0xaa00ff, len = b.kind === 'pellet' ? 1.4 : 3.6;
      this.dart(b.pos, y, Math.atan2(b.vel.y, b.vel.x), len, b.kind === 'pellet' ? 0.8 : 0.6, c);
    }
    for (const s of a.shots) {
      const p = this.path(s, () => ({ y0: FLY_M - 0.6, y1: target ? target.y : TOWER_M * 0.6, m: target ? Math.max(8, target.m) : tierDef(a).rangeM }));
      this.comet(s.pos, this.yAt(p, s.flownM ?? 0), Math.atan2(s.dir.y, s.dir.x), s.big ? 4 : Math.min(3, a.gun));
    }
    for (const m of a.missileList) { const y = this.follow(m, m.pos, target ? target.y : TOWER_M, 60); this.dart(m.pos, y, Math.atan2(m.dir.y, m.dir.x), 3.4, 0.7, 0xff6d00); this.puffTrail(m.pos, y); }
    for (const r of f.rockets) { const y = this.follow(r, r.pos, FLY_M, 45, TOWER_M + 2); this.dart(r.pos, y, r.dir, 3.6, 0.8, 0xd50000); this.puffTrail(r.pos, y); }
    for (const m of f.melons) {
      const k = 1 - m.leftSec / MELON_SEC, y = TOWER_M + 2 + (FLY_M - TOWER_M - 2) * k + Math.sin(k * Math.PI) * 13;
      this.dot(m.from.x + (m.to.x - m.from.x) * k, y, m.from.y + (m.to.y - m.from.y) * k, 1.3, 0x33691e);
      this.warn(m.to, 4, k);
    }
    for (const b of a.bombList) this.dot(b.pos.x, Math.max(1, FLY_M * Math.min(1, b.fuse / 1.5) ** 0.5), b.pos.y, 1.2, 0x263238);
    for (const m of f.mines) this.dot(m.pos.x, 0.5, m.pos.y, 0.9, 0xb71c1c);
    for (const h of a.holeList) {
      if (h.flySec > 0) { const k = 1 - h.flySec / WEAPON.holes.flySec; this.dot(h.from.x + (h.pos.x - h.from.x) * k, FLY_M - 8 * k, h.from.y + (h.pos.y - h.from.y) * k, 1, 0x4a148c); continue; }
      const y = FLY_M - 8; this.dot(h.pos.x, y, h.pos.y, 3.6, 0x120024);
      for (let i = 0; i < 3; i++) this.ring(h.pos.x, y, h.pos.y, WEAPON.holes.r * (((1 - (this.t * 1.4 + i / 3) % 1)) || 0.01), i % 2 ? 0x7c4dff : 0xd500f9, 0.35 * Math.sin(this.t * 3 + i));
    }
    this.showWeapons(run, target);
    if (ab) for (const b of ab.bounces) this.dot(b.pos.x, FLY_M - 4, b.pos.y, 1, 0x00b0ff);
    this.decoy.visible = !!ab?.decoy;
    if (ab?.decoy) { this.decoy.position.set(ab.decoy.pos.x, FLY_M, ab.decoy.pos.y); this.decoy.rotation.y = -ab.decoy.heading; this.fake.show(tierDef(a).look!); this.fake.pose({ bank: 0, push: 1, missiles: 0, t: this.t }); this.decoy.visible = ab.decoy.leftSec > 1 || Math.floor(this.t * 10) % 2 === 0; }
    this.shield.visible = (deflecting(ab) || a.boosts.armour > 0) && this.dead === 0;
    this.shield.position.copy(this.me.position);
    (this.shield.material as THREE.MeshBasicMaterial).color.set(deflecting(ab) ? 0x40c4ff : 0xffd54f);
    this.waves = this.waves.filter(w => (w.age += dt) < w.sec);
    for (const w of this.waves) { const k = w.age / w.sec; this.ring(w.x, w.y, w.z, w.r * (1 - (1 - k) ** 2), w.color); }
    this.arcs = this.arcs.filter(x => (x.age += dt) < 0.18);
    for (const x of this.arcs) for (let i = 0; i + 1 < x.pts.length; i++) this.bolt(x.pts[i], i ? TOWER_M + 3 : FLY_M, x.pts[i + 1], this.aimY(run, x.pts[i + 1]));
    for (const p of [this.balls, this.beams, this.faint, this.tails, this.trails, this.rings, this.domes, this.carPool, this.bikePool, this.walkPool, this.chunkPool]) p.done();
    this.glow.step(dt); this.smoke.step(dt);
    this.gl.render(this.scene, this.cam);
  }

  /** Cars about their business below. */
  private traffic(me: Vec2, dt: number) {
    for (const c of this.cars) {
      c.at += c.speed * dt;
      const p = driveAlong(c.pts, c.len, c.at, c.lane), m = Math.hypot(p.x - me.x, p.y - me.y);
      if (m > { walk: 120, bike: 230, car: 330 }[c.kind]) continue;
      ({ walk: this.walkPool, bike: this.bikePool, car: this.carPool })[c.kind].add(this.m4.compose(this.v.set(p.x, 0.05, p.y), this.q.setFromAxisAngle(UP, -p.dir), this.s.setScalar(1.15)), c.color);
      if (this.light0.lit && c.kind !== 'walk' && m < 170 && !this.light) { const x = Math.cos(p.dir), z = Math.sin(p.dir); this.glow.flash(p.x + x * 3.2, 1, p.y + z * 3.2, 3.4, 0xfff0c0, 0.7); this.glow.flash(p.x - x * 2.9, 1.1, p.y - z * 2.9, 1.7, 0xff1744, 0.8); }
    }
  }
  /** Bits of what blew up, tumbling down. */
  private debris(dt: number) {
    this.chunks = this.chunks.filter(c => (c.age += dt) < 1.8 && c.p.y > 0);
    for (const c of this.chunks) { c.v.y -= 26 * dt; c.p.addScaledVector(c.v, dt); this.chunkPool.add(this.m4.compose(c.p, this.q.setFromAxisAngle(this.w.set(0.6, 0.5, 0.62), c.age * c.spin), this.s.set(c.size, c.size * 0.5, c.size * 0.8)), c.color); }
  }

  /** You and the camera behind you. */
  private fly(run: RunState, dt: number, realDt: number) {
    const v = run.vehicle, ab = run.quest.abilities, roll = dashing(ab), side = { x: -Math.sin(v.heading), z: Math.cos(v.heading) };
    const rate = dt > 0 ? wrap(v.heading - this.lastH) / dt : 0; this.lastH = v.heading;
    this.bank += (Math.max(-1.05, Math.min(1.05, rate * 0.5)) - this.bank) * Math.min(1, dt * 7);
    // A dash is a barrel roll, the way you were turning.
    this.roll = roll ? (1 - ab!.dashSec / ABILITY.dash.sec) * Math.PI * 2 * (this.bank < 0 ? -1 : 1) : 0;
    const bob = Math.sin(this.t * 1.7) * 0.35 + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.6 : 0);
    this.me.position.set(v.pos.x, FLY_M + bob - this.dead * 14, v.pos.y);
    this.me.rotation.set(this.bank + this.roll + this.dead * 5, -v.heading, 0.03 - this.dead * 0.5);
    const safe = (run.quest.enemies?.invulnSec ?? 0) > 0;
    this.me.visible = !(safe && !roll && this.dead === 0 && Math.floor(performance.now() / 90) % 2);
    const push = 0.7 + v.speed / 40 + (roll ? 1.6 : 0);
    const a0 = run.quest.arsenal!;
    this.craft.show(tierDef(a0).look!);
    this.craft.pose({ bank: this.dead ? 0 : this.bank, push, missiles: a0.missiles, t: this.t, grab: !!a0.grab });
    // Glowing engines, and the air rushing by when you dash.
    const c0 = Math.cos(v.heading), s0 = Math.sin(v.heading);
    const { look, engines, tip, light } = this.craft, burns = look !== 'heli' && look !== 'racer', lean = this.bank + this.roll;
    if (this.me.visible && burns) for (const [x, y, s] of engines) this.glow.flash(v.pos.x + c0 * x + side.x * s * Math.cos(lean), FLY_M + bob + y - Math.sin(lean) * s, v.pos.y + s0 * x + side.z * s * Math.cos(lean), (1 + push * 0.35) * (engines.length > 1 ? 1 : 1.3), light, 0.6);
    if (!this.calm && (roll || run.quest.arsenal!.boosts.speed > 0)) for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = 9 + (i % 4) * 4, m = 40 - ((this.t * 150 + i * 23) % 80), x = v.pos.x + c0 * m + side.x * Math.cos(a) * r, z = v.pos.y + s0 * m + side.z * Math.cos(a) * r, y = FLY_M + 2 + Math.sin(a) * r * 0.7;
      this.beam({ x, y: z }, y, { x: x - c0 * 11, y: z - s0 * 11 }, y, 0.12, 0xffffff, this.faint);
    }
    // The light (and so the shadows) comes along, in whole steps so that shadow edges don't shimmer.
    const snap = (n: number) => Math.round(n / 4) * 4, sx = snap(v.pos.x + c0 * 85), sz = snap(v.pos.y + s0 * 85), sun = this.light0.sunAt;
    this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx, 0, sz).addScaledVector(this.w.set(...sun).normalize(), 330);
    this.shadow.position.set(v.pos.x + 5, 0.25, v.pos.y + 4);
    // Streaks off the wing tips when it turns hard or dashes.
    if (!this.light && dt > 0 && look !== 'heli' && (Math.abs(this.bank) > 0.55 || roll)) for (const s of [-tip[1], tip[1]]) this.glow.add({ x: v.pos.x + c0 * tip[0] + side.x * s * Math.cos(this.bank), y: FLY_M + bob - Math.sin(this.bank) * s, z: v.pos.y + s0 * tip[0] + side.z * s * Math.cos(this.bank), sec: 0.45, size: 0.5, color: burns ? light : 0xffffff, alpha: 0.35 });
    this.camH += wrap(v.heading - this.camH) * (1 - Math.exp(-realDt * 5.5));
    this.kick += ((roll ? 12 : Math.max(0, v.speed - 24) * 0.5) - this.kick) * Math.min(1, realDt * 6);
    this.shakeM = Math.max(0, this.shakeM - realDt * 2.6);
    const c = { x: Math.cos(this.camH), z: Math.sin(this.camH) }, j = () => (this.calm ? 0 : (Math.random() - 0.5) * this.shakeM);
    this.cam.position.set(v.pos.x - c.x * CAM.back + j(), FLY_M + CAM.up + j(), v.pos.y - c.z * CAM.back + j());
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(v.pos.x + c.x * CAM.ahead, FLY_M - CAM.down, v.pos.y + c.z * CAM.ahead);
    if (!this.calm) this.cam.rotateZ(-this.bank * 0.16);
    const fov = this.fov() + (this.calm ? 0 : this.kick);
    if (Math.abs(fov - this.cam.fov) > 0.05) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    this.cam.updateMatrixWorld();
    const px = this.H * this.gl.getPixelRatio() / (2 * Math.tan((this.cam.fov * Math.PI) / 360));
    this.glow.scale.value = this.smoke.scale.value = px;
    this.skyBall.position.copy(this.cam.position); this.range?.position.set(v.pos.x, 0, v.pos.y); this.sights?.follow(v.pos);
    this.clouds.forEach((s, i) => { const at = i * 0.4488 + 0.2, far = 760 + (i % 3) * 90; s.position.set(v.pos.x + Math.cos(at) * far, 135 + (i % 5) * 38, v.pos.y + Math.sin(at) * far); });
  }

  /** What your gun is pointing at: the nearest one almost straight ahead, in range. */
  private target(run: RunState): { pos: Vec2; y: number; m: number } | null {
    const v = run.vehicle, a = run.quest.arsenal!; let best: { pos: Vec2; y: number; m: number } | null = null;
    const reach = tierDef(a).rangeM + 3;
    const see = (pos: Vec2, y: number, r: number) => {
      const d = { x: pos.x - v.pos.x, y: pos.y - v.pos.y }, m = Math.hypot(d.x, d.y);
      if (m > reach || m < 1 || pointer(d, v.heading) > Math.max(AIM_RAD, Math.atan(r / m)) || (best && best.m < m)) return;
      best = { pos, y, m };
    };
    for (const e of run.quest.enemies!.enemies) see(e.pos, muzzleY(e.kind, FLY_M), bodyR(e));
    for (const m of a.monsters) if (!outOfReach(m)) see(m.pos, this.monsters.get(m.id)?.y ?? FLY_M, MONSTER_HIT_R * MONSTERS[m.kind].size);
    const t = best as { pos: Vec2; y: number; m: number } | null, r = this.reticle;
    r.visible = this.dead === 0;
    if (t) r.position.set(t.pos.x, t.y, t.pos.y); else r.position.set(v.pos.x + Math.cos(v.heading) * 48, FLY_M - 9, v.pos.y + Math.sin(v.heading) * 48);
    const far = r.position.distanceTo(this.cam.position); r.scale.setScalar(far * (t ? 0.13 + Math.sin(this.t * 9) * 0.008 : 0.055));
    r.material.color.set(t ? 0xff1744 : 0xffffff); r.material.opacity = t ? 1 : 0.65;
    return t;
  }
  private aimY(run: RunState, p: Vec2) { const e = run.quest.enemies!.enemies.find(x => Math.hypot(x.pos.x - p.x, x.pos.y - p.y) < 4); return e ? muzzleY(e.kind, FLY_M) : FLY_M; }

  private showMachines(list: Enemy[], me: Vec2, dt: number, a: Arsenal) {
    const live = new Set(list.map(e => e.id));
    for (const [id, s] of this.machines) if (!live.has(id)) { this.scene.remove(s.model.root); this.machines.delete(id); }
    for (const e of list) {
      let s = this.machines.get(e.id);
      if (!s) { this.machines.set(e.id, (s = { model: machine(e.kind), last: { ...e.pos }, dir: 0 })); this.scene.add(s.model.root); }
      const { root, gun, spin } = s.model, high = muzzleY(e.kind, FLY_M) === FLY_M, moved = Math.hypot(e.pos.x - s.last.x, e.pos.y - s.last.y), to = Math.atan2(me.y - e.pos.y, me.x - e.pos.x), frozen = (e.frozenSec ?? 0) > 0;
      const want = e.boss?.heading ?? e.heli?.heading ?? (e.ram && e.ram.state !== 'drive' ? e.ram.dir : moved > 0.02 ? Math.atan2(e.pos.y - s.last.y, e.pos.x - s.last.x) : s.dir);
      s.dir += wrap(want - s.dir) * Math.min(1, dt * 8); s.last = { ...e.pos };
      root.position.set(e.pos.x + (e.ram?.state === 'rev' ? Math.sin(this.t * 60) * 0.3 : 0), high ? FLY_M + (e.kind === 'airship' ? 3 : 0) + Math.sin(this.t * 2 + e.id) * 0.5 : 0, e.pos.y);
      root.scale.setScalar(e.giant ? 1.5 : 1);
      // The Saucer has it: it hangs below you, shrunk by the beam, then flies off in an arc.
      if (a.grab?.e === e.id) { root.scale.setScalar(0.45); root.position.y = this.heldY(a); root.rotation.y = this.t * 6; }
      if (high) root.rotation.y = e.kind === 'mothership' ? this.t * 0.7 : -s.dir;
      if (e.kind === 'walker') { root.rotation.y = -s.dir; root.position.y = Math.abs(Math.sin((e.boss?.stride ?? 0) * 0.45)) * 1.3; root.rotation.z = Math.sin((e.boss?.stride ?? 0) * 0.45) * 0.04; }
      if (gun && !frozen) { const m = Math.hypot(me.x - e.pos.x, me.y - e.pos.y); gun.rotation.set(0, -(e.aim?.dir ?? e.wind?.dir ?? to), Math.atan2(FLY_M - TOWER_M - 2, Math.max(6, m))); }
      if (spin && !frozen) spin.rotation.y += dt * (e.kind === 'helicopter' ? 26 : 1.6);
      const y = muzzleY(e.kind, FLY_M);
      if (frozen) this.dome(e.pos, y, 4.5, 0x80d8ff);
      if (e.kind === 'shieldTower' && !frozen) this.dome(e.pos, TOWER_M, 25, 0x2979ff);
      if (e.boss?.spiral && e.boss.spiral.left >= 14) this.ring(e.pos.x, y, e.pos.y, 6 + e.boss.spiral.inSec * 14, 0xe040fb);
      if (e.wind) this.ring(e.pos.x, y, e.pos.y, 3 + e.wind.leftSec * 9, 0xff1744);
      // Warnings: a sniper's line, and a Tesla pylon's strip, drawn at your height because that's where they reach you.
      if (e.aim) this.beam(e.pos, y, { x: e.pos.x + Math.cos(e.aim.dir) * 80, y: e.pos.y + Math.sin(e.aim.dir) * 80 }, FLY_M + (FLY_M - y) * 0.6, 0.35, e.aim.leftSec < 0.25 ? 0xff1744 : 0xd500f9);
      if (e.zap) { const z = e.zap, hot = z.warnSec <= 0; this.beam(z.a, FLY_M, z.b, FLY_M, ZAP_HALF_W * 2, hot ? 0x00e5ff : 0xffea00, hot ? this.beams : this.faint, hot ? 2 : 0.4); this.beam(z.a, TOWER_M + 6, z.a, FLY_M, 0.6, hot ? 0x00e5ff : 0xffea00); if (hot) this.bolt(z.a, FLY_M, z.b, FLY_M); }
      if (e.heli && (e.heli.state === 'mark' || e.heli.state === 'run')) this.beam(e.heli.a, FLY_M - 1, e.heli.b, FLY_M - 1, 4, 0xff5252, this.faint, 0.3);
      for (const m of e.boss?.marks ?? []) { const k = 1 - m.leftSec / m.ofSec; this.warn(m.to, m.r, k); this.dot(m.to.x, FLY_M + 34 * (1 - k), m.to.y, 1.4, 0x3e2723); }
      if (e.giant && Math.random() < dt * 5 && (e.hp ?? 0) < (e.maxHp ?? 1) / 2) this.smoke.add({ x: e.pos.x, y: TOWER_M + 5, z: e.pos.y, vy: 5, sec: 1.4, size: 3, grow: 5, color: 0x424242, alpha: 0.6 });
    }
  }

  private showMonsters(list: StreetMonster[], me: Vec2, dt: number, a: Arsenal) {
    const live = new Set(list.map(m => m.id));
    for (const [id, s] of this.monsters) if (!live.has(id)) {
      const { x, y, z } = s.body.root.position; if (Math.hypot(x - me.x, z - me.y) < 150) { this.burst({ x, y: z }, y, 26, 15, s.color, 1.2, 0.6); this.wave({ x, y: z }, y, 8, s.color, 0.4); }
      this.scene.remove(s.body.root, s.body.tail); s.body.dispose(); this.monsters.delete(id);
    }
    for (const m of list) {
      let s = this.monsters.get(m.id); const skin = skinOf(m), size = (HEFT[m.kind] ?? 3) * MONSTERS[m.kind].size;
      if (!s) { const body = new Monster3D(m.kind, skin); body.root.rotation.order = 'YZX'; this.monsters.set(m.id, (s = { body, y: m.sky || isSkyKind(m.kind) ? FLY_M : 6, dir: Math.atan2(me.y - m.pos.y, me.x - m.pos.x), hp: m.hp, hurt: 9, lean: 0, ys: [], color: monsterColor(m.kind, skin) })); this.scene.add(body.root, body.tail); }
      const { body } = s, k = m.sky, frozen = (m.stunSec ?? 0) > 0, held = a.grab?.m === m.id, t = this.t + m.id * 1.7;
      if (m.hp < s.hp) s.hurt = 0; s.hp = m.hp; s.hurt += dt;
      const to = k ? (k.state === 'wind' && k.aim !== undefined ? k.aim : k.dir) : m.face ?? Math.atan2(me.y - m.pos.y, me.x - m.pos.x), turn = wrap(to - s.dir);
      if (!frozen) s.dir += turn * Math.min(1, dt * (k ? 9 : 5)); s.lean += ((k && k.state !== 'stone' ? Math.max(-0.7, Math.min(0.7, turn * 3)) : 0) - s.lean) * Math.min(1, dt * 5);
      s.y += (FLY_M - s.y) * Math.min(1, dt * 2.5);
      const y = held ? this.heldY(a) : s.y + (frozen ? 0 : Math.sin(t * 2.3) * 0.6), rise = m.dig?.state === 'rise' ? 0.4 : 1, grow = size * rise * (held ? 0.6 : 1);
      body.root.visible = m.dig?.state !== 'under'; body.root.position.set(m.pos.x, y, m.pos.y); body.root.scale.setScalar(grow); body.root.rotation.set(s.lean, -s.dir, k?.state === 'dive' ? -0.12 : 0.05);
      const wind = k?.state === 'wind' ? Math.min(1, k.sec / { jelly: SKY.jelly.chargeSec, eye: SKY.eye.aimSec, phoenix: SKY.phoenix.windSec, dragon: SKY.dragon.windSec }[m.kind as 'jelly']) : 0;
      body.pose({ t, wind, shut: k?.state === 'stone' || k?.state === 'egg', frozen, hurt: s.hurt, busy: m.fuse !== undefined || !!m.brew || k?.state === 'dive', trail: m.trail });
      if (m.trail) { s.ys.unshift(y); s.ys.length = Math.min(s.ys.length, 90); const ys = s.ys; body.follow(m.pos, m.trail, i => (i < 0 ? y : (ys[Math.min(ys.length - 1, (i + 1) * 7)] ?? y) + Math.sin(this.t * 2.4 - i * 0.6) * 0.7), size); }
      if (m.frozenSec > 0 && !frozen) this.dome(m.pos, y, grow * 1.2, 0x80d8ff);
      if (m.fuse !== undefined) this.ring(m.pos.x, y, m.pos.y, 6, Math.floor(this.t * 12) % 2 ? 0xff1744 : 0xffea00);
      // What each is about to do, or trails behind it.
      const at = (f: number, up = 0) => [m.pos.x + Math.cos(s.dir) * f * size, y + up * size, m.pos.y + Math.sin(s.dir) * f * size] as const, puff = (f: number, color: number, z: number, sec: number) => { const [x, py, pz] = at(f), j = () => (Math.random() - 0.5) * size; this.glow.add({ x: x + j(), y: py + j() * 0.5, z: pz + j(), vy: 2, sec, size: z, color, alpha: 0.8 }); };
      if (m.kind === 'eye' && wind) { const [x, , z] = at(1), hot = k!.sec > SKY.eye.aimSec - SKY.eye.lockSec; this.beam({ x, y: z }, y, { x: m.pos.x + Math.cos(k!.aim!) * SKY.eye.rayM, y: m.pos.y + Math.sin(k!.aim!) * SKY.eye.rayM }, FLY_M, hot ? 0.6 : 0.3, 0xff1744, hot ? this.beams : this.faint); }
      if (m.kind === 'jelly') { this.glow.flash(m.pos.x, y, m.pos.y, 6 + wind * 9, 0xff8be0, 0.35 + wind * 0.5); if (wind) this.ring(m.pos.x, y, m.pos.y, 3 + (1 - wind) * 9, 0xfff59d); }
      if (m.kind === 'dragon' && wind) { const [x, py, z] = at(1.75, 0.9); this.glow.flash(x, py, z, 3 + wind * 6, 0xff9100, 0.9); }
      if (m.kind === 'phoenix') { if (k?.state === 'wind') this.beam(m.pos, y, { x: m.pos.x + Math.cos(k.aim!) * 80, y: m.pos.y + Math.sin(k.aim!) * 80 }, FLY_M, 3.2, 0xff6d00, this.faint, 0.3); if (dt > 0 && !this.light) puff(-1.2, Math.random() < 0.5 ? 0xff6d00 : 0xffd54f, 1.5, k?.state === 'dive' ? 0.9 : 0.45); this.glow.flash(m.pos.x, y, m.pos.y, k?.state === 'dive' ? 16 : 10, 0xff7a1f, 0.4); }
      if (m.golden && dt > 0 && Math.random() < 0.25) puff(0, 0xffe082, 0.9, 0.6);
    }
  }

  /** How high up the thing in the Saucer's beam is. */
  private heldY(a: Arsenal) { const g = a.grab!; return g.to ? FLY_M * 0.55 * Math.min(1, Math.max(0, g.sec) / UFO.throwSec) : FLY_M * 0.55 * (1 - Math.max(0, g.sec) / UFO.liftSec); }
  /** The Saucer's beam, and where what it threw comes down. */
  private showBeam(a: Arsenal, me: Vec2) {
    const g = a.grab; if (!g) return;
    if (g.to) { this.ring(g.to.x, 2, g.to.y, UFO.blastR, 0x76ff03); this.dome(g.to, 2, UFO.blastR, 0x76ff03); return; }
    const y = this.heldY(a) + 3;
    this.beam(me, FLY_M - 1, g.at, y, 3.2, 0x76ff03, this.faint); this.beam(me, FLY_M - 1, g.at, y, 1.2, 0xd4ff9a, this.faint);
    for (let i = 0; i < 4; i++) { const k = (this.t * 1.6 + i / 4) % 1; this.ring(g.at.x + (me.x - g.at.x) * k, y + (FLY_M - 1 - y) * k, g.at.y + (me.y - g.at.y) * k, 3.4 - k * 2.2, 0x9cff57); }
  }
  /** An upgrade: the aircraft itself, turning in its ring, with its name above. */
  private showOffer(it: { id: number; kind: ArsItemKind; pos: Vec2 }, a: Arsenal, color: number): boolean {
    const ride = it.kind === 'upgrade' || it.kind === 'scifi' ? rideAt(a.tier + 1, it.kind === 'scifi', true) : undefined;
    let o = this.offers.get(it.id);
    if (!ride) { if (o) this.dropOffer(it.id); return false; }
    if (!o) { this.offers.set(it.id, (o = { craft: new Aircraft().mirror(this.mirror!.texture), name: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })) })); o.name.scale.set(20, 5, 1); o.name.renderOrder = 8; this.scene.add(o.craft.root, o.name); }
    if (o.craft.look !== ride.look) {
      o.craft.show(ride.look!);
      let map = this.names.get(ride.name);
      if (!map) this.names.set(ride.name, (map = picture(512, 128, c => { c.font = 'bold 74px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 16; c.lineJoin = 'round'; c.strokeStyle = '#10202c'; c.strokeText(ride.name, 256, 66); c.fillStyle = '#ffffff'; c.fillText(ride.name, 256, 66); })));
      o.name.material.map = map; o.name.material.needsUpdate = true;
    }
    const y = FLY_M + Math.sin(this.t * 2.5 + it.id) * 0.7;
    o.craft.root.position.set(it.pos.x, y, it.pos.y); o.craft.root.rotation.set(0.5, this.t * 1.3 + it.id, 0); o.craft.root.scale.setScalar(1.6); o.craft.pose({ bank: 0, push: 1, missiles: 0, t: this.t });
    o.name.position.set(it.pos.x, y + 9, it.pos.y);
    this.ring(it.pos.x, FLY_M, it.pos.y, 7, color, 0); this.ring(it.pos.x, FLY_M, it.pos.y, 7.4 + Math.sin(this.t * 4) * 0.5, 0xffffff, 0);
    return true;
  }
  private dropOffer(id: number) { const o = this.offers.get(id)!; this.scene.remove(o.craft.root, o.name); o.craft.dispose(); o.name.material.dispose(); this.offers.delete(id); }

  private showItems(list: { id: number; kind: ArsItemKind; pos: Vec2 }[], a: Arsenal) {
    const live = new Set(list.map(i => i.id));
    for (const [id, s] of this.items) if (!live.has(id)) { this.scene.remove(s); s.material.dispose(); this.items.delete(id); }
    for (const id of [...this.offers.keys()]) if (!live.has(id)) this.dropOffer(id);
    for (const it of list) {
      let s = this.items.get(it.id);
      const { icon, color } = this.icon(it.kind), offer = this.showOffer(it, a, color);
      if (s) s.visible = !offer;
      if (!s) {
        let map = this.itemTex.get(it.kind);
        if (!map) this.itemTex.set(it.kind, (map = picture(128, 128, c => { c.fillStyle = `#${color.toString(16).padStart(6, '0')}`; c.beginPath(); c.arc(64, 64, 56, 0, 7); c.fill(); c.lineWidth = 9; c.strokeStyle = '#ffffff'; c.stroke(); c.font = '62px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, 64, 69); })));
        s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, alphaTest: 0.05 })); this.items.set(it.id, s); this.scene.add(s);
      }
      s.visible = !offer;
      s.position.set(it.pos.x, FLY_M + Math.sin(this.t * 2.5 + it.id) * 0.7, it.pos.y); s.scale.setScalar(7.5);
      if (!offer) this.ring(it.pos.x, FLY_M, it.pos.y, 5.4, color, 0.5);
      this.w.set(it.pos.x, FLY_M / 2, it.pos.y); this.faint.add(this.m4.compose(this.w, this.q.identity(), this.s.set(1.2, FLY_M, 1.2)), color);
    }
  }

  /** Laser, drones. */
  private showWeapons(run: RunState, target: { y: number } | null) {
    const a = run.quest.arsenal!, v = run.vehicle;
    if (a.beam > 0) { const to = { x: v.pos.x + Math.cos(v.heading) * a.beam, y: v.pos.y + Math.sin(v.heading) * a.beam }, y = target ? target.y : TOWER_M; this.beam(v.pos, FLY_M, to, y, 1.5, 0xff4081); this.beam(v.pos, FLY_M, to, y, 0.6, 0xffffff); for (let i = 1; i < 9; i++) this.glow.flash(v.pos.x + (to.x - v.pos.x) * i / 8, FLY_M + (y - FLY_M) * i / 8, v.pos.y + (to.y - v.pos.y) * i / 8, 7, 0xff4081, 0.5); }
    if (a.power?.kind === 'drones') for (const d of dronesAt(a.power, v.pos)) { this.dot(d.x, FLY_M + 1.5, d.y, 1.1, 0xffffff); this.ring(d.x, FLY_M + 1.5, d.y, 2, 0xd5006d); }
  }

  // ── Shapes ────────────────────────────────────────────────────────────────────────────────────────────────────

  private path(o: object, make: () => { y0: number; y1: number; m: number }) { let p = this.paths.get(o); if (!p) this.paths.set(o, (p = make())); return p; }
  private yAt(p: { y0: number; y1: number; m: number }, m: number) { return p.y0 + (p.y1 - p.y0) * Math.min(1, m / p.m); }
  /** Height of something that steers: it levels off after `m` metres. */
  private follow(o: object, pos: Vec2, y1: number, m: number, y0 = FLY_M) {
    const f = this.flown.get(o) ?? { last: { ...pos }, m: 0 };
    f.m += Math.hypot(pos.x - f.last.x, pos.y - f.last.y); f.last = { ...pos }; this.flown.set(o, f);
    return y0 + (y1 - y0) * Math.min(1, f.m / m);
  }
  private dot(x: number, y: number, z: number, r: number, c: number) { this.balls.add(this.m4.compose(this.v.set(x, y, z), this.q.identity(), this.s.setScalar(r)), c); }
  private dart(p: Vec2, y: number, dir: number, len: number, r: number, c: number) {
    this.q.setFromAxisAngle(UP, -dir);
    this.balls.add(this.m4.compose(this.v.set(p.x, y, p.y), this.q, this.s.set(len / 2, r, r)), c);
    this.balls.add(this.m4.compose(this.v, this.q, this.s.set(len / 2.1, r * 0.5, r * 1.25)), 0xffffff);
    this.glow.flash(p.x, y, p.y, r * 7, c, 0.75);
  }
  /** One of your bolts: a ruby gem with a white heart, a tail that thins out behind it, and a glint. */
  private comet(p: Vec2, y: number, dir: number, level: number) {
    const { r, tail } = boltShape(level), k = 0.42, w = r * k, len = tail[tail.length - 1].to * 0.62, x = Math.cos(dir), z = Math.sin(dir);
    this.q.setFromAxisAngle(UP, -dir);
    this.balls.add(this.m4.compose(this.v.set(p.x, y, p.y), this.q, this.s.set(w * 2.6, w, w)), BOLT.body);
    // (You mostly see them from behind, so the light reaches back out of the gem.)
    this.balls.add(this.m4.compose(this.v.set(p.x - x * w * 1.2, y, p.y - z * w * 1.2), this.q, this.s.set(w * 2, w * 0.74, w * 0.74)), BOLT.light);
    this.balls.add(this.m4.compose(this.v.set(p.x - x * w * 2.2, y, p.y - z * w * 2.2), this.q, this.s.set(w * 1.5, w * 0.48, w * 0.48)), BOLT.core);
    this.v.set(p.x, y, p.y); this.tails.add(this.m4.compose(this.v, this.q, this.s.set(len, w * 0.9, w * 0.9)), BOLT.tail); this.trails.add(this.m4.compose(this.v, this.q, this.s.set(len * 0.8, w * 0.5, w * 0.5)), BOLT.light);
    this.glow.flash(p.x, y, p.y, w * 6.5, BOLT.tail, 0.5);
    if (!this.light) this.glow.flash(p.x - x * w * 2.4, y, p.y - z * w * 2.4, w * (2.6 + 0.9 * Math.sin(this.t * 24 + p.x)), BOLT.core, 0.75);
  }
  private ring(x: number, y: number, z: number, r: number, c: number, tilt = 0) { this.rings.add(this.m4.compose(this.v.set(x, y, z), this.q.setFromAxisAngle(X, tilt), this.s.setScalar(Math.max(0.01, r))), c); }
  private dome(p: Vec2, y: number, r: number, c: number) { this.domes.add(this.m4.compose(this.v.set(p.x, y, p.y), this.q.identity(), this.s.setScalar(r)), c); }
  private beam(a: Vec2, ya: number, b: Vec2, yb: number, w: number, c: number, pool = this.beams, tall = w) {
    this.v.set(a.x, ya, a.y); this.w.set(b.x, yb, b.y).sub(this.v); const len = this.w.length();
    if (len < 0.01) return;
    this.v.addScaledVector(this.w, 0.5); this.q.setFromUnitVectors(X, this.w.normalize());
    pool.add(this.m4.compose(this.v, this.q, this.s.set(len, tall, w)), c);
  }
  /** Lightning: a crooked line. */
  private bolt(a: Vec2, ya: number, b: Vec2, yb: number) {
    let px = a.x, py = ya, pz = a.y;
    for (let i = 1; i <= 5; i++) { const k = i / 5, j = i < 5 ? 2.4 : 0, x = a.x + (b.x - a.x) * k + (Math.random() - 0.5) * j, y = ya + (yb - ya) * k + (Math.random() - 0.5) * j, z = a.y + (b.y - a.y) * k + (Math.random() - 0.5) * j; this.beam({ x: px, y: pz }, py, { x, y: z }, y, 0.4, i % 2 ? 0xffffff : 0x40c4ff); px = x; py = y; pz = z; }
  }
  /** Where something is about to go off: the circle, filling as the time runs out. */
  private warn(p: Vec2, r: number, k: number) { this.ring(p.x, FLY_M, p.y, r, 0xff1744); this.ring(p.x, FLY_M, p.y, r * k, 0xff9100); this.dome(p, FLY_M, r, 0xff1744); }
  private puffTrail(p: Vec2, y: number) { this.smoke.add({ x: p.x, y, z: p.y, sec: 0.6, size: 1.2, grow: 2, color: 0xeceff1, alpha: 0.6 }); }

  // ── What just happened ────────────────────────────────────────────────────────────────────────────────────────

  private burst(p: Vec2, y: number, n: number, speed: number, color: number, size = 1, sec = 0.6, fall = 14) {
    for (let i = 0; i < (this.light ? n / 2 : n); i++) { const a = Math.random() * 6.283, up = Math.random() * 1.6 - 0.5, s = speed * (0.4 + Math.random() * 0.8); this.glow.add({ x: p.x, y, z: p.y, vx: Math.cos(a) * s, vy: up * s, vz: Math.sin(a) * s, sec: sec * (0.6 + Math.random() * 0.7), size, color, fall }); }
  }
  /** Fire, smoke, sparks and a ring, `r` metres big. */
  private explode(p: Vec2, y: number, r: number) {
    for (let i = 0; i < (this.light ? 6 : 12); i++) { const a = Math.random() * 6.283, s = r * (0.3 + Math.random()); this.smoke.add({ x: p.x, y, z: p.y, vx: Math.cos(a) * s, vy: (Math.random() - 0.2) * s, vz: Math.sin(a) * s, sec: 0.35 + Math.random() * 0.35, size: r * 0.7, grow: r * 0.6, color: [0xff6d00, 0xffab00, 0xffee58, 0xff3d00][i % 4], alpha: 1 }); }
    for (let i = 0; i < (this.light ? 2 : 6); i++) this.smoke.add({ x: p.x + (Math.random() - 0.5) * r, y, z: p.y + (Math.random() - 0.5) * r, vy: 3 + Math.random() * 4, sec: 1 + Math.random(), size: r * 0.7, grow: r, color: 0x5d5650, alpha: 0.5 });
    this.burst(p, y, 22, r * 4, 0xffc400, r * 0.16, 0.8);
    this.glow.add({ x: p.x, y, z: p.y, sec: 0.28, size: r * 3.4, grow: r * 1.5, color: 0xff9a3d, alpha: 0.55 });
    for (let i = 0; i < (this.light ? 3 : 8) && this.chunks.length < 90; i++) this.chunks.push({ p: new THREE.Vector3(p.x, y, p.y), v: new THREE.Vector3((Math.random() - 0.5) * r * 5, 6 + Math.random() * r * 2, (Math.random() - 0.5) * r * 5), spin: 5 + Math.random() * 9, size: 0.5 + Math.random() * r * 0.16, age: 0, color: [0x37474f, 0x546e7a, 0xe64a19, 0x263238][i % 4] });
    this.wave(p, y, r * 1.7, 0xffffff, 0.4);
  }
  private wave(p: Vec2, y: number, r: number, color: number, sec = 0.5) { this.waves.push({ x: p.x, y, z: p.y, r, age: 0, sec, color }); if (this.waves.length > 24) this.waves.shift(); }
  private shake(m: number, p: Vec2, me: Vec2) { this.shakeM = Math.min(2.2, Math.max(this.shakeM, m * Math.max(0, 1 - Math.hypot(p.x - me.x, p.y - me.y) / 70))); }

  event(e: Fx, run: RunState) {
    const me = run.vehicle.pos;
    // What fell or was hit is where its body was: on a tower, or up here with you.
    const at = (p: Vec2) => { const m = [...this.machines.values()].find(x => Math.hypot(x.last.x - p.x, x.last.y - p.y) < 3); return m ? (m.model.root.position.y > 1 ? m.model.root.position.y : TOWER_M + 2) : FLY_M; };
    switch (e.k) {
      case 'fire': if (e.kind !== 'spinner') this.burst({ x: e.pos.x + Math.cos(e.dir) * 5, y: e.pos.y + Math.sin(e.dir) * 5 }, at(e.pos), 5, 7, 0xffab40, 1.6, 0.18, 0); break;
      case 'land': this.explode(e.pos, FLY_M, 4); this.shake(1, e.pos, me); break;
      case 'hurt': this.burst(e.pos, FLY_M, 24, 18, 0xff8a65, 0.8); this.shakeM = 1.6; break;
      case 'block': case 'bounce': this.wave(e.pos, FLY_M, 11, 0x40c4ff); this.burst(e.pos, FLY_M, 10, 14, 0x80d8ff, 0.7); break;
      case 'shoot': for (const s of tierDef(run.quest.arsenal!).guns ?? [0]) this.glow.add({ x: e.pos.x - Math.sin(e.dir) * s, y: FLY_M - 0.4, z: e.pos.y + Math.cos(e.dir) * s, sec: 0.07, size: 2, color: 0xb2ff59 }); break;
      case 'lift': this.wave(e.pos, TOWER_M, 8, 0x76ff03); break;
      case 'boom': this.explode(e.pos, at(e.pos), 7); this.shake(1.2, e.pos, me); break;
      case 'bigDown': for (let i = 0; i < 5; i++) this.explode({ x: e.pos.x + (Math.random() - 0.5) * 16, y: e.pos.y + (Math.random() - 0.5) * 16 }, at(e.pos) + (Math.random() - 0.5) * 8, e.boss ? 13 : 9); this.wave(e.pos, FLY_M, 45, 0xffd54f, 0.9); this.shakeM = 2.2; break;
      case 'blast': this.explode(e.pos, at(e.pos), e.r); this.shake(1.4, e.pos, me); break;
      case 'bugBlast': this.explode(e.pos, FLY_M, 5); this.shake(1, e.pos, me); break;
      case 'rocketDown': this.explode(e.pos, FLY_M, 3.5); break;
      case 'bossPhase': this.explode(e.pos, FLY_M, 9); this.wave(e.pos, FLY_M, 32, 0xff9100, 0.7); this.shakeM = 1.8; break;
      case 'ding': case 'clonk': this.burst(e.pos, at(e.pos), 7, 12, 0xeeff41, 0.7, 0.35); break;
      case 'shielded': this.wave(e.pos, at(e.pos), 6, 0x2979ff); break;
      case 'pickup': this.wave(e.pos, FLY_M, 9, 0xffd54f); this.burst(e.pos, FLY_M, 16, 12, 0xffe082, 0.9, 0.5, 4); break;
      case 'emp': this.wave(e.pos, FLY_M, e.r, 0x2979ff, 0.6); this.wave(e.pos, FLY_M, e.r * 0.7, 0x80d8ff, 0.5); break;
      case 'arc': this.arcs.push({ pts: e.pts, age: 0 }); break;
      case 'beam': this.burst(e.pos, at(e.pos), 2, 8, 0xff80ab, 0.8, 0.25); break;
      case 'holeOpen': this.wave(e.pos, FLY_M - 8, 20, 0x7c4dff, 0.8); break;
      case 'crunch': this.burst(e.pos, FLY_M, 14, 15, 0xffd180, 0.8); break;
      case 'decoyPop': case 'brewed': case 'splash': this.burst(e.pos, FLY_M, 10, 10, 0xffd54f, 0.8); break;
    }
  }
  /** Into another aircraft: a flash of light going up, or a puff of smoke as you drop back. */
  change(p: Vec2, up: boolean) {
    if (up) { this.wave(p, FLY_M, 16, 0xffd54f, 0.7); this.wave(p, FLY_M, 10, 0xffffff, 0.5); this.burst(p, FLY_M, 40, 17, 0xffe082, 1.1, 0.9, 3); this.glow.add({ x: p.x, y: FLY_M, z: p.y, sec: 0.35, size: 16, grow: 10, color: 0xffffff, alpha: 0.8 }); }
    else { this.explode(p, FLY_M, 5); this.shakeM = 1.8; }
  }
  /** A monster popped. */
  pop(p: Vec2) { this.wave(p, FLY_M, 6, 0xffffff, 0.3); }
  /** The last moments: you spin down (`k`: 0 to 1). */
  fall(k: number, p: Vec2) { if (this.dead === 0) { this.explode(p, FLY_M, 8); this.shakeM = 2; } this.dead = Math.max(0.001, k); if (Math.random() < 0.5) this.smoke.add({ x: p.x, y: FLY_M - k * 14, z: p.y, vy: 4, sec: 1.2, size: 3, grow: 4, color: 0x424242, alpha: 0.7 }); }

  /** Where you are on screen, for the arrows round you. */
  screen(): { x: number; y: number } { this.v.copy(this.me.position).project(this.cam); return { x: ((this.v.x + 1) / 2) * this.W, y: ((1 - this.v.y) / 2) * this.H }; }
  onScreen(p: Vec2): boolean { this.v.set(p.x, FLY_M, p.y).project(this.cam); return this.v.z < 1 && Math.abs(this.v.x) < 1 && Math.abs(this.v.y) < 1; }
  get heading() { return this.camH; }
  get stats() { return this.gl.info.render; }

  dispose() {
    for (const k of [...this.drawn.keys()]) this.drop(k);
    this.scene.traverse(o => { if (o instanceof THREE.Mesh && !(o.material === PAINT)) o.geometry.dispose(); });
    for (const id of [...this.offers.keys()]) this.dropOffer(id);
    for (const t of [...this.itemTex.values(), ...this.names.values()]) t.dispose();
    for (const s of this.monsters.values()) s.body.dispose();
    for (const m of this.warm) m.dispose();
    this.sights?.dispose(); freeAircraft(); freeMonsters(); for (const g of this.shapes.values()) g.dispose(); for (const m of [this.leafMat, this.propMat, this.silk, this.wireMat]) m.dispose();
    this.look.dispose(); this.mirror?.dispose(); this.craft.dispose(); this.fake.dispose(); this.gl.dispose(); this.gl.forceContextLoss(); this.gl.domElement.remove();
  }
}
