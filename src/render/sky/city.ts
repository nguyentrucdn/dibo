import * as THREE from 'three';
import type { LatLon, MapData, Vec2 } from '../../map/types';
import { pointInRing } from '../../map/spatial';
import { drawGround } from '../drawMap';
import { asWide, betweenHouses, clearOf, isMedian, mediansOf, roadsAt } from './avenues';
import { picture } from './bits';
import { decksOf, onDeck, railings } from './bridges';
import { alongStreet, driveAlong, facing, fillLots, inTown, lanesOf, type Square } from './cityMesh';
import { around, type CityStyle } from './cityStyle';
import { silkLantern, type Garden } from './street/garden';
import { ground } from './street/ground';
import { fronts } from './street/shops';
import { streets } from './street/streets';
import { inRoom, makeRoom, type Room } from './street/rooms';
import { buildingMeshes, heightOf, type Green, type Mesh } from './houses';
import type { Landmark } from './landmarks';
import { cityLook, groundLook, type CityLook, type Light } from './look';
import { leafLook, propShape, treeShape } from './nature';
import { sceneryOf, type Tree } from './scenery';

/** Squares are drawn this near, and dropped a little farther out; the haze hides both. */
const SEE_M = 560, DROP_M = 700;
/** Trees have all their leaves this near; poles, stalls and other small things are drawn out to here. */
const FINE_M = 70, SMALL_M = 110;
const SHIRTS = [0xf4f4f4, 0xe5483a, 0x2f7fc4, 0xf2b632, 0x3f9a5a, 0xe98ab0, 0x5b4a8a], CAR_COLORS = [0xe53935, 0xfdd835, 0xeceff1, 0x1e88e5, 0x43a047, 0xfb8c00, 0x37474f];
const UP = new THREE.Vector3(0, 1, 0);
const gap = (r: Square['rect'], p: Vec2) => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.y0 - p.y, 0, p.y - r.y1));

/** Somebody about their business: `at` metres along a street and back. */
export type Mover = { key: string; pts: Vec2[]; len: number; at: number; speed: number; color: number; lane: number; kind: 'car' | 'bike' | 'walk'; /** On a one-way road nobody comes the other way. */ one?: boolean };
export type Place = { /** Bare ground: no house, street, water or park. */ open: (p: Vec2) => boolean; /** The map has too few houses. */ sparse: boolean; /** Where the old town is. */ old?: (p: Vec2) => boolean; center: LatLon; /** What stands on its horizon, and where. */ sights: [Landmark, number, number][] };
/** What street level adds: shopfronts, paving, leaves. `solid`: inside a house. */
export type StreetLevel = { solid: (p: Vec2) => boolean; viet: boolean; garden: Garden; /** How much finer small pictures are drawn. */ detail: number };

/** The city in 3D, square by square around you: ground, houses, trees and what stands about. Who moves in it is in `cars`; the views draw them. */
export class City {
  private squares: Square[] = [];
  private drawn = new Map<string, THREE.Group>();
  private filled = new Set<string>();
  private look: CityLook;
  cars: Mover[] = [];
  /** Street level: what is drawn only close by, people standing about, and parked scooters. */
  blocks: (ReturnType<typeof fronts>[number] & { key: string })[] = [];
  resting: { x: number; y: number; dir: number; key: string }[] = [];
  /** Fewer things, for slow devices. */
  light = false;
  /** Houses on the far side of this plane (its normal points to what stays) are cut away: see `StreetView`. */
  readonly cut = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e6);
  private cuts(o: THREE.Object3D) { o.traverse(x => { if (x instanceof THREE.Mesh) for (const m of [x.material].flat() as THREE.Material[]) if (!m.clippingPlanes) { m.clippingPlanes = [this.cut]; m.needsUpdate = true; } else m.clippingPlanes[0] = this.cut; }); }
  /** A battle: no lanterns over the street, they'd hang between you and it. */
  battle = false;
  /** Where houses make way for something big. */
  rooms: Room[] = [];
  /** How high the house at a spot is (0: there is none, or it isn't there yet). */
  roofAt(p: Vec2): number {
    if (inRoom(this.rooms, p)) return 0;
    for (const s of this.squares) if (gap(s.rect, p) < 40) for (const b of s.buildings) if (pointInRing(p, b.ring)) return heightOf(b, this.style, this.place.old?.(p) ?? true);
    return 0;
  }
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(private scene: THREE.Scene, private style: CityStyle, private place: Place, private sky: Light, private time: { value: number }, private street: StreetLevel | null = null) {
    // (Street level has its own balconies and awnings.)
    if (street) { const bare = <T extends object>(x: T): T => ({ ...x, balconies: 0, canopy: 0 }); this.style = { ...bare(style), houses: style.houses?.map(bare) }; }
    this.look = cityLook(sky, this.style); this.leafMat = leafLook(time);
    if (sky.lit) { this.silk.emissive.set(0xffffff); this.silk.emissiveIntensity = 0.45; this.silk.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * 1.6;'); }; }
  }

  add(squares: Square[]) { 
    const by = new Map<string, MapData['roads'][number]>(); for (const s of squares) for (const r of s.roads) by.set(r.id, r);
    const fit = new Map(betweenHouses(asWide([...by.values()]), squares.flatMap(s => s.buildings)).map(r => [r.id, r]));
    for (const s of squares) s.roads = s.roads.map(r => fit.get(r.id)!);
    this.squares.push(...squares);
  }
  private laid = new Map<string, MapData['roads']>();
  /** The roads in and around a square; the first time, its avenues get their green strips. */
  private lay(s: Square): MapData['roads'] {
    let all = this.laid.get(s.key); if (all) return all;
    const { x0, y0, x1, y1 } = s.rect, by = new Map<string, MapData['roads'][number]>();
    for (const o of this.squares) if (o.rect.x0 < x1 + 100 && o.rect.x1 > x0 - 100 && o.rect.y0 < y1 + 100 && o.rect.y1 > y0 - 100) for (const r of o.roads) by.set(r.id, r);
    this.laid.set(s.key, (all = [...by.values()])); s.areas = [...s.areas, ...mediansOf(all, s.rect)]; return all;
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
    const all = this.lay(s); if (!this.place.sparse || this.filled.has(s.key)) return false;
    const { medina, packed } = this.style, q = s.rect, old = medina && around(medina, this.place.center)({ x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 }), built = s.roads.filter(r => !r.bridge), roads = old ? [...built, ...lanesOf(q)] : built;
    this.filled.add(s.key); s.buildings = [...s.buildings, ...fillLots(roads, p => p.x > q.x0 && p.x < q.x1 && p.y > q.y0 && p.y < q.y1 && this.place.open(p), [], inTown({ rect: q, roads }) ? packed : 0, clearOf(all, s.areas.filter(isMedian)))];
    return true;
  }

  private build(s: Square) {
    this.lay(s);
    const g = new THREE.Group(), w = s.rect.x1 - s.rect.x0, h = s.rect.y1 - s.rect.y0, px = Math.min(1024, Math.round(Math.max(w, h) * (this.light ? 1.5 : 2.4)));
    const map = picture(px, px, c => drawGround(c, s.rect, s.areas, s.roads, px, px, this.style.ground));
    map.anisotropy = 8;
    const lamps = s.roads.filter(r => r.cls !== 'alley').flatMap(r => alongStreet(r.pts, 26, r.widthM / 2 + 1.4)).filter(p => p.x >= s.rect.x0 && p.x < s.rect.x1 && p.y >= s.rect.y0 && p.y < s.rect.y1);
    // Lamplight in pools along the streets.
    const glow = this.sky.lit ? picture(256, 256, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'lighter'; for (const p of lamps) { const x = ((p.x - s.rect.x0) / w) * 256, y = ((p.y - s.rect.y0) / h) * 256, d = c.createRadialGradient(x, y, 0, x, y, 13); d.addColorStop(0, 'rgba(255,190,105,0.6)'); d.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = d; c.fillRect(x - 13, y - 13, 26, 26); } }) : undefined;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), groundLook(map, this.time, this.sky, glow)); floor.receiveShadow = true;
    floor.position.set((s.rect.x0 + s.rect.x1) / 2, 0, (s.rect.y0 + s.rect.y1) / 2); floor.userData.own = true;
    g.add(floor);
    if (this.street) { const decks = decksOf(s); g.add(streets(s.roads, decks)); const { x0, y0, x1, y1 } = s.rect; for (const b of ground(s.roads, p => p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1, this.street.solid, this.street.garden, onDeck(decks))) { g.add(b.group); this.blocks.push({ ...b, idle: [], key: s.key }); } }
    const rails = railings(s, this.propMat); if (rails) g.add(rails);
    this.fill(s); s.buildings = makeRoom(s.buildings, this.rooms);
    if (this.street) this.blocks.push(...fronts(s, this.style, this.street.viet, this.place.old).map(b => { g.add(b.group); this.cuts(b.group); return { ...b, key: s.key }; }));
    const { walls, shops, roofs, greens } = buildingMeshes(s.buildings, ring => THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(p.x, p.y)), []), this.style, { street: facing(s.roads), old: this.place.old });
    const mesh = (m: Mesh, mat: THREE.Material) => {
      if (!m.index.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(m.color.map(v => v ** 2.2), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2)); geo.setIndex(m.index);
      const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; g.add(o); if (this.street) this.cuts(o);
    };
    walls.forEach((m, i) => mesh(m, this.look.walls[i])); shops.forEach((m, i) => mesh(m, this.look.shops[i])); roofs.forEach((m, i) => mesh(m, this.look.roofs[i]));
    this.plant(s, g, greens);
    const mine = (p: Vec2) => p.x >= s.rect.x0 && p.x < s.rect.x1 && p.y >= s.rect.y0 && p.y < s.rect.y1;
    for (const r of s.roads) {
      const len = r.pts.slice(1).reduce((m, p, i) => m + Math.hypot(p.x - r.pts[i].x, p.y - r.pts[i].y), 0);
      if (r.cls === 'alley' || len < 60 || !mine(r.pts[0])) continue;
      // Streets full of motorbikes hold more of them than of cars.
      for (let i = 0; i < Math.min(8, (len / 70) * (1 + this.style.bikes * 1.5)); i++) { const bike = Math.random() < this.style.bikes; this.cars.push({ key: s.key, pts: r.pts, len, at: Math.random() * len * 2, speed: 7 + Math.random() * 6, color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)], one: r.oneway, lane: r.oneway ? (Math.floor(Math.random() * 3) - 1) * (r.widthM / 3.2) + (bike ? Math.random() - 0.5 : 0) : Math.max(1.2, r.widthM / 4) + (bike ? Math.random() * 1.6 - 0.4 : 0), kind: bike ? 'bike' : 'car' }); }
      // Nobody walks where the pavement would be another street's roadway (two carriageways side by side).
      const n = Math.min(40, Math.ceil(len / 6)), on = roadsAt(s.roads), other = (p: Vec2) => on(p, 0, r.id), spots = Array.from({ length: n }, (_, i) => driveAlong(r.pts, len, ((i + 0.5) / n) * len * 2, r.widthM / 2 + 1.1));
      if (spots.filter(other).length < n * 0.25) for (let i = 0; i < Math.min(6, len / 45); i++) this.cars.push({ key: s.key, pts: r.pts, len, at: Math.random() * len * 2, speed: 1 + Math.random() * 0.7, color: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], lane: r.widthM / 2 + 0.6 + Math.random(), kind: 'walk' });
    }
    this.scene.add(g); this.drawn.set(s.key, g);
  }

  private shapes = new Map<string, THREE.BufferGeometry>();
  private shape(key: string, make: () => THREE.BufferGeometry) { let g = this.shapes.get(key); if (!g) this.shapes.set(key, (g = make())); return g; }
  /** Trees and everything else standing about: each kind in one draw. Trees are finer close by, and small things are only drawn there. */
  private plant(s: Square, g: THREE.Group, greens: Green[]) {
    const near = new Map<string, Vec2[][]>(), cell = (p: Vec2) => `${Math.floor(p.x / 20)},${Math.floor(p.y / 20)}`;
    for (const b of s.buildings) { const xs = b.ring.map(p => p.x), ys = b.ring.map(p => p.y); for (let x = Math.floor(Math.min(...xs) / 20); x <= Math.floor(Math.max(...xs) / 20); x++) for (let y = Math.floor(Math.min(...ys) / 20); y <= Math.floor(Math.max(...ys) / 20); y++) { const k = `${x},${y}`, l = near.get(k); if (l) l.push(b.ring); else near.set(k, [b.ring]); } }
    const { trees, stands, wires } = sceneryOf(s, this.style, { clear: p => !inRoom(this.rooms, p) && !near.get(cell(p))?.some(r => pointInRing(p, r)), open: this.place.open, light: this.light });
    const fine = new THREE.Group(), far = new THREE.Group(), small = new THREE.Group(), c = new THREE.Color();
    const many = <T extends Vec2>(list: T[], geo: THREE.BufferGeometry, mat: THREE.Material, into: THREE.Group, at: (t: T, i: number) => { y?: number; dir: number; size: number; color?: number }, shade = true) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((t, i) => { const a = at(t, i); im.setMatrixAt(i, this.m4.compose(this.v.set(t.x, a.y ?? 0, t.y), this.q.setFromAxisAngle(UP, -a.dir), this.s.setScalar(a.size))); if (a.color !== undefined) im.setColorAt(i, c.set(a.color)); });
      im.castShadow = shade; into.add(im);
    };
    if (this.battle) for (let i = stands.length - 1; i >= 0; i--) if (stands[i].kind === 'lantern') stands.splice(i, 1);
    for (const o of greens) stands.push({ kind: o.kind, x: o.x, y: o.z, up: o.y, dir: o.x * 7, size: o.size });
    for (const kind of new Set(trees.map(t => t.kind))) {
      const list = trees.filter(t => t.kind === kind), at = (t: Tree, i: number) => ({ dir: i * 1.7, size: t.size, color: [0xffffff, 0xe6ecd8, 0xfff6e0, 0xdfe8dc][i % 4] });
      if (this.street) for (const [geo, mat] of this.street.garden.tree(kind)) many(list, geo, mat, fine, at);
      else if (!this.light) many(list, this.shape(`${kind}+`, () => treeShape(kind, true)), this.leafMat, fine, at);
      many(list, this.shape(kind, () => treeShape(kind, false)), this.leafMat, far, at);
    }
    if (this.street) { for (const t of stands) if (t.kind === 'parked') this.resting.push({ x: t.x, y: t.y, dir: t.dir, key: s.key }); for (let i = stands.length - 1; i >= 0; i--) if (stands[i].kind === 'parked') stands.splice(i, 1); }
    for (const kind of new Set(stands.map(t => t.kind))) many(stands.filter(t => t.kind === kind), this.street?.garden.prop(kind)?.[0] ?? this.shape(`p${kind}`, () => (this.street && kind === 'lantern' ? silkLantern() : propShape(kind))), this.street?.garden.prop(kind)?.[1] ?? (kind === 'lantern' ? this.silk : this.propMat), small, t => ({ y: t.up ?? (kind === 'sampan' || kind === 'swan' || kind === 'rowboat' ? 0.05 : 0), dir: t.dir, size: t.size, color: t.color ?? 0xffffff }), ['lamp', 'pole', 'stall', 'parked', 'sampan', 'swan'].includes(kind));
    if (wires.length) {
      const p: number[] = [], N = 6, at = (w: (typeof wires)[number], k: number) => { const t = k / N; return [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t - w.sag * 4 * t * (1 - t), w.a[2] + (w.b[2] - w.a[2]) * t]; };
      for (const w of wires) for (let k = 0; k < N; k++) p.push(...at(w, k), ...at(w, k + 1));
      small.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), this.wireMat));
    }
    g.add(fine, far, small); this.greens.set(s.key, { rect: s.rect, fine, far, small });
  }
  private greens = new Map<string, { rect: Square['rect']; fine: THREE.Group; far: THREE.Group; small: THREE.Group }>();
  private leafMat: THREE.Material;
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
    this.scene.remove(g); this.drawn.delete(key); this.greens.delete(key); this.cars = this.cars.filter(c => c.key !== key); this.blocks = this.blocks.filter(b => b.key !== key); this.resting = this.resting.filter(p => p.key !== key);
  }

  dispose() {
    for (const k of [...this.drawn.keys()]) this.drop(k);
    for (const g of this.shapes.values()) g.dispose(); for (const m of [this.leafMat, this.propMat, this.silk, this.wireMat]) m.dispose();
    this.look.dispose();
  }
}
