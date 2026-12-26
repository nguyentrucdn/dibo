import { describe, it, expect } from 'vitest';
import { alongStreet, driveAlong, facing, fillLots, isSparse, inTown, lanesOf, needsHouses, squaresOf } from '../../src/render/sky/cityMesh';
import { FLY_M, TALLEST_M, buildingMeshes, heightOf } from '../../src/render/sky/houses';
import { sceneryOf } from '../../src/render/sky/scenery';
import { asWide, betweenHouses, clearOf, mediansOf, roadsAt } from '../../src/render/sky/avenues';
import { decksOf, onDeck, railsOf } from '../../src/render/sky/bridges';
import { STYLE, type CityStyle } from '../../src/render/sky/cityStyle';
import { FAMOUS } from '../../src/render/sky/famous';
import { readFileSync } from 'node:fs';
import { insideRing } from '../../src/render/mapStyle';
import type { Area, MapData, Vec2 } from '../../src/map/types';

const box = (id: string, x: number, y: number, w: number, h: number, flip = false): Area => {
  const ring = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  return { id, kind: 'building', ring: flip ? ring.reverse() : ring };
};
const fan = (r: Vec2[]) => r.slice(2).map((_, i) => [0, i + 1, i + 2]);

describe('the 3D city', () => {
  it('heights are guessed: always the same for a building, bigger ones taller, none near your flying height', () => {
    const hs = Array.from({ length: 200 }, (_, i) => heightOf(box(`b${i}`, 0, 0, 12, 12), STYLE.plain));
    expect(heightOf(box('b7', 0, 0, 12, 12), STYLE.plain)).toBe(hs[7]);
    expect(new Set(hs).size).toBeGreaterThan(150);
    const avg = (w: number) => Array.from({ length: 100 }, (_, i) => heightOf(box(`b${i}`, 0, 0, w, w), STYLE.plain)).reduce((a, b) => a + b) / 100;
    expect(avg(30)).toBeGreaterThan(avg(8));
    expect(heightOf(box('huge', 0, 0, 500, 500), STYLE.plain)).toBeLessThanOrEqual(TALLEST_M); expect(TALLEST_M).toBeLessThan(FLY_M - 8);
  });
  type M = { pos: number[]; normal: number[]; index: number[] };
  const faces = (m: M) => Array.from({ length: m.index.length / 3 }, (_, t) => {
    const at = (i: number) => m.pos.slice(i * 3, i * 3 + 3), [a, b, c] = [0, 1, 2].map(k => at(m.index[t * 3 + k])), u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]), k = m.index[t * 3] * 3;
    return { n: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], mid: a.map((x, i) => (x + b[i] + c[i]) / 3), normal: m.normal.slice(k, k + 3) };
  });
  it('walls face out and roofs face up, whichever way round the outline was drawn, and nothing reaches your flying height', () => {
    for (const flip of [false, true]) for (let i = 0; i < 40; i++) {
      const m = buildingMeshes([box(`h${i}`, 0, 0, 10, 14, flip)], fan, STYLE.plain), upright = [...m.walls, ...m.shops].flatMap(faces), roofs = m.roofs.flatMap(faces);
      expect(upright.length).toBeGreaterThanOrEqual(8);
      for (const { n, mid } of upright) expect(n[0] * (mid[0] - 5) + n[2] * (mid[2] - 7)).toBeGreaterThan(0);
      for (const f of [...upright, ...roofs]) expect(f.n[0] * f.normal[0] + f.n[1] * f.normal[1] + f.n[2] * f.normal[2]).toBeGreaterThan(0);
      expect(roofs.filter(f => f.n[1] > 0).length).toBeGreaterThanOrEqual(2); expect(roofs.every(f => f.n[1] > -1e-9)).toBe(true);
      for (const r of m.roofs) for (let k = 1; k < r.pos.length; k += 3) expect(r.pos[k]).toBeLessThan(FLY_M - 6);
    }
  });
  it('street trees stand along both sides, evenly; cars keep to their side and turn round at the end', () => {
    const road = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }], t = alongStreet(road, 20, 5);
    expect(t).toEqual([{ x: 10, y: 5 }, { x: 30, y: -5 }, { x: 50, y: 5 }, { x: 55, y: 20 }, { x: 45, y: 40 }].map(p => ({ x: expect.closeTo(p.x, 6), y: expect.closeTo(p.y, 6) })));
    expect(driveAlong(road, 100, 20, 2)).toMatchObject({ x: expect.closeTo(20, 6), y: expect.closeTo(2, 6) });
    expect(driveAlong(road, 100, 180, 2)).toMatchObject({ x: expect.closeTo(20, 6), y: expect.closeTo(-2, 6) });
    expect(driveAlong(road, 100, 70, 0)).toMatchObject({ x: expect.closeTo(50, 6), y: expect.closeTo(20, 6) });
  });
  it('every building is in exactly one square, even across a line; a park is in all it touches', () => {
    const b = [box('a', 10, 10, 20, 20), box('b', 240, 100, 20, 20), box('c', 490, 490, 30, 30)], park: Area = { id: 'p', kind: 'park', ring: box('p', 200, 0, 100, 100).ring };
    const sq = squaresOf({ areas: [...b, park], roads: [] }, { x0: 0, y0: 0, x1: 500, y1: 500 });
    expect(sq).toHaveLength(4); expect(sq.flatMap(s => s.buildings.map(x => x.id)).sort()).toEqual(['a', 'b', 'c']);
    expect(sq.filter(s => s.areas.length)).toHaveLength(2);
  });
});

describe('streets with no houses on the map', () => {
  const road = (pts: Vec2[], cls: 'minor' | 'alley' = 'minor') => ({ id: 'r', cls, pts, widthM: 6, roundabout: false });
  it('get a row on both sides, facing the street, off the road and never on top of each other', () => {
    const lots = fillLots([road([{ x: 0, y: 0 }, { x: 200, y: 0 }]), road([{ x: 100, y: -80 }, { x: 100, y: 80 }])], p => Math.abs(p.y) > 3.5 && Math.abs(p.x - 100) > 3.5, []);
    expect(lots.length).toBeGreaterThan(40);
    for (const l of lots) for (const p of l.ring) { expect(Math.abs(p.y)).toBeGreaterThan(3.4); expect(Math.abs(p.x - 100)).toBeGreaterThan(3.4); }
    const mid = (a: Area) => ({ x: a.ring.reduce((s, p) => s + p.x, 0) / 4, y: a.ring.reduce((s, p) => s + p.y, 0) / 4 });
    const c = lots.map(mid); c.forEach((a, i) => c.slice(i + 1).forEach(b => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(4.2)));
    expect(c.filter(p => p.y > 0).length).toBeGreaterThan(12); expect(c.filter(p => p.y < 0).length).toBeGreaterThan(12);
    expect(fillLots([road([{ x: 0, y: 0 }, { x: 200, y: 0 }])], () => true, [])).toEqual(fillLots([road([{ x: 0, y: 0 }, { x: 200, y: 0 }])], () => true, []));
  });
  it('in a crowded town the land behind is built on too: more rows, none on a street or on another house', () => {
    const roads = [road([{ x: 0, y: 0 }, { x: 200, y: 0 }]), road([{ x: 100, y: -80 }, { x: 125, y: 80 }]), road([{ x: 0, y: 60 }, { x: 200, y: 75 }], 'alley')];
    const off = (p: Vec2) => roads.every(r => { const [a, b] = r.pts, l = Math.hypot(b.x - a.x, b.y - a.y); return Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / l > 3.4; });
    const one = fillLots(roads, off, []), many = fillLots(roads, off, [], 3);
    expect(many.length).toBeGreaterThan(one.length * 1.8); expect(many.slice(0, one.length)).toEqual(one); expect(fillLots(roads, off, [], 3)).toEqual(many);
    expect(many.flatMap(l => l.ring).filter(p => !off(p))).toEqual([]);
    // A house behind overlaps no other (tried at points all over it).
    const within = (p: Vec2, r: Vec2[]) => { const s = r.map((a, i) => { const b = r[(i + 1) % 4]; return Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)); }); return s.every(v => v === s[0]); };
    const spots = (r: Vec2[]) => [0.02, 0.35, 0.65, 0.98].flatMap(u => [0.02, 0.35, 0.65, 0.98].map(v => ({ x: r[0].x + (r[1].x - r[0].x) * u + (r[3].x - r[0].x) * v, y: r[0].y + (r[1].y - r[0].y) * u + (r[3].y - r[0].y) * v })));
    const clash = many.slice(one.length).filter(a => many.some(b => b !== a && (spots(a.ring).some(p => within(p, b.ring)) || spots(b.ring).some(p => within(p, a.ring)))));
    expect(clash.map(a => a.id)).toEqual([]);
  });
  it('Hồ Chí Minh City’s map has its big buildings but few of its houses: they are added all the same, by the thousand', () => {
    const map = JSON.parse(readFileSync('public/cities/saigon-district-1.json', 'utf8')) as MapData;
    expect(isSparse(map)).toBe(false); expect(needsHouses(map, STYLE.saigon)).toBe(true); expect(needsHouses(map, STYLE.hoian as CityStyle)).toBe(false);
    const near = map.areas.filter(x => x.kind === 'building').length;
    expect(fillLots(map.roads, () => true, [], (STYLE.saigon as CityStyle).packed).length).toBeGreaterThan(near * 4);
  }, 60_000);   // (a whole city: slow on a busy or small machine)
  it('the same for the rest of Vietnam, but not where the map knows the houses: old Hanoi, and Hội An with its fields', () => {
    const mapOf = (id: string) => JSON.parse(readFileSync(`public/cities/${id}.json`, 'utf8')) as MapData, need = (id: string, st: CityStyle) => needsHouses(mapOf(id), st);
    for (const st of [STYLE.cantho, STYLE.hagiang, STYLE.vietnam, STYLE.hanoi, FAMOUS.hue.style, FAMOUS.danang.style] as CityStyle[]) expect(st.packed).toBeGreaterThan(0);
    expect(need('can-tho-ninh-kieu', STYLE.cantho)).toBe(true); expect(need('ha-giang-town', STYLE.hagiang)).toBe(true);
    expect(need('hanoi-old-quarter', STYLE.hanoi)).toBe(false); expect(need('hoi-an-ancient-town', STYLE.hoian)).toBe(false);
  });
  it('no house stands on the island of a roundabout, whether it is one ring on the map or several arcs', () => {
    const at = (k: number) => ({ x: Math.cos((k / 24) * 2 * Math.PI) * 32, y: Math.sin((k / 24) * 2 * Math.PI) * 32 }), arc = (from: number, to: number) => ({ ...road(Array.from({ length: to - from + 1 }, (_, i) => at(from + i))), roundabout: true });
    const arms = [road([{ x: 32, y: 0 }, { x: 150, y: 0 }]), road([{ x: -150, y: 10 }, { x: -30, y: 10 }])], off = (p: Vec2) => Math.abs(Math.hypot(p.x, p.y) - 32) > 3.4 && !(Math.abs(p.x) > 30 && (Math.abs(p.y) < 3.4 || Math.abs(p.y - 10) < 3.4));
    for (const ring of [[arc(0, 24)], [arc(0, 7), arc(7, 13), arc(13, 24)]]) {
      const lots = fillLots([...ring, ...arms], off, [], 3);
      expect(lots.length).toBeGreaterThan(20); expect(lots.filter(l => l.ring.some(p => Math.hypot(p.x, p.y) < 32)).map(l => l.id)).toEqual([]);
    }
  });
  it('crowded countries with patchy maps get rows behind their streets, well-mapped ones and spread-out cities do not', () => {
    const rows = (st: CityStyle) => st.packed ?? 0;
    for (const id of ['nepal', 'india', 'southeastAsia', 'eastAsia', 'desert', 'africa', 'latin'] as const) expect(rows(STYLE[id]), id).toBeGreaterThan(1);
    for (const id of ['france', 'mediterranean', 'japan', 'britain', 'centralEurope', 'nordic', 'northAmerica', 'australia'] as const) expect(rows(STYLE[id]), id).toBe(0);
    expect(rows(FAMOUS.fez.style)).toBeGreaterThan(1); expect(rows(FAMOUS.jaipur.style)).toBeGreaterThan(1); expect(rows(FAMOUS.dubai.style)).toBe(0);
    // Only Vietnam's are taken for patchy while a quarter is built on: elsewhere that is a city with real squares (Bangkok, Cusco, Marrakesh).
    const third = { bounds: { w: 100, h: 100 }, areas: [box('a', 0, 0, 100, 30)] };
    for (const st of [FAMOUS.bangkok.style, FAMOUS.cusco.style, FAMOUS.marrakesh.style]) expect(needsHouses(third, st)).toBe(false); expect(needsHouses(third, STYLE.saigon)).toBe(true);
  });
  it('rows behind only in a town, not along a lone road through the country', () => {
    const rect = { x0: 0, y0: 0, x1: 250, y1: 250 }, lone = [road([{ x: -900, y: 100 }, { x: 900, y: 100 }])], town = [50, 120, 200].flatMap(k => [road([{ x: 0, y: k }, { x: 250, y: k }]), road([{ x: k, y: 0 }, { x: k, y: 250 }])]);
    expect(inTown({ rect, roads: lone })).toBe(false); expect(inTown({ rect, roads: town })).toBe(true);
  });
  it('an old town of footpaths, which the map leaves out, is filled along lanes of its own', () => {
    const rect = { x0: 500, y0: -250, x1: 750, y1: 0 }, lanes = lanesOf(rect), inside = (p: Vec2) => p.x > rect.x0 && p.x < rect.x1 && p.y > rect.y0 && p.y < rect.y1;
    expect(lanesOf(rect)).toEqual(lanes); expect(inTown({ rect, roads: lanes })).toBe(true);
    const lots = fillLots(lanes, inside, [], 1), m2 = lots.reduce((s, l) => s + Math.hypot(l.ring[1].x - l.ring[0].x, l.ring[1].y - l.ring[0].y) * Math.hypot(l.ring[3].x - l.ring[0].x, l.ring[3].y - l.ring[0].y), 0);
    expect(m2 / 62500).toBeGreaterThan(0.3); expect(FAMOUS.fez.style.medina).toBeDefined(); expect(FAMOUS.marrakesh.style.medina).toBeUndefined();
  });
  it('but nothing where there is no room, and only where the map really is short of houses', () => {
    expect(fillLots([road([{ x: 0, y: 0 }, { x: 200, y: 0 }])], () => false, [])).toEqual([]);
    const full = Array.from({ length: 40 }, (_, i) => box(`f${i}`, (i % 8) * 12 - 45, Math.floor(i / 8) * 18 - 45, 9, 15)), bounds = { w: 100, h: 100 };
    expect(isSparse({ areas: full, bounds })).toBe(false); expect(isSparse({ areas: full.slice(0, 5), bounds })).toBe(true);
  });
});

describe('houses and their street', () => {
  const road = { id: 'r', cls: 'minor' as const, pts: [{ x: -50, y: 0 }, { x: 50, y: 0 }], widthM: 6, roundabout: false };
  it('only the wall that looks onto a street close by is a front', () => {
    const f = facing([road]);
    expect(f({ x: 0, y: 6 }, { x: 0, y: -1 })).toBe(true); expect(f({ x: 0, y: 20 }, { x: 0, y: 1 })).toBe(false);
    expect(f({ x: 3, y: 12 }, { x: 1, y: 0 })).toBe(false); expect(f({ x: 0, y: 40 }, { x: 0, y: -1 })).toBe(false);
  });
  it('in a row: shops on the street side only, and side walls without windows', () => {
    const list = Array.from({ length: 30 }, (_, i) => box(`t${i}`, i * 5 - 75, 6, 4.8, 15)), m = buildingMeshes(list, fan, STYLE.saigon, { street: (_mid, n) => n.y < -0.9 });
    const sign = m.shops[1]; expect(sign.index.length).toBeGreaterThan(30); for (let k = 2; k < sign.normal.length; k += 3) expect(sign.normal[k]).toBeLessThan(-0.9);
    const side = m.walls[m.walls.length - 1]; expect(side.index.length).toBeGreaterThan(100); for (let k = 0; k < side.normal.length; k += 3) expect(Math.abs(side.normal[k])).toBeGreaterThan(0.9);
  });
  it('trees and street things: always the same, off the houses, and boats only on water', () => {
    const house = box('h', 0, 4, 40, 20), lake: Area = { id: 'w', kind: 'water', ring: box('w', 60, 60, 120, 120).ring }, sq = { key: 'a', rect: { x0: -50, y0: -50, x1: 200, y1: 200 }, buildings: [house], areas: [lake], roads: [road] };
    const on = (p: Vec2) => p.x > 0 && p.x < 40 && p.y > 4 && p.y < 24, wet = (p: Vec2) => p.x > 60 && p.x < 180 && p.y > 60 && p.y < 180;
    const look = { clear: (p: Vec2) => !on(p), open: (p: Vec2) => !on(p) && !wet(p) && Math.abs(p.y) > 3 }, a = sceneryOf(sq, STYLE.hoian, look);
    expect(sceneryOf(sq, STYLE.hoian, look)).toEqual(a); expect(a.trees.length).toBeGreaterThan(20);
    for (const t of a.trees) expect(on(t)).toBe(false);
    for (const s of a.stands) expect(wet(s)).toBe(s.kind === 'sampan'); expect(a.stands.some(s => s.kind === 'sampan')).toBe(true); expect(a.stands.some(s => s.kind === 'lantern' && s.up! > 4)).toBe(true);
  });
  describe('avenues', () => {
    // Four one-way roads side by side, as Mai Chí Thọ is mapped: two main ones, and one along each side.
    const rect = { x0: 0, y0: -125, x1: 250, y1: 125 }, one = (id: string, y: number, name = 'Mai Chí Thọ', back = false): MapData['roads'][number] => ({ id, name, cls: 'major', pts: [{ x: back ? 300 : -50, y }, { x: back ? -50 : 300, y }], widthM: 10, roundabout: false, oneway: true, lanes: 3 });
    const avenue = asWide([one('a', -45), one('b', -15), one('c', 15, undefined, true), one('d', 45, undefined, true)]), all = { clear: () => true, open: () => true };
    it('roads are as wide as their lanes, never narrower than before; the map’s own stay as they were', () => {
      const r = one('a', 0), w = (more: object) => asWide([{ ...r, ...more }])[0].widthM;
      expect(w({})).toBeGreaterThanOrEqual(11.5); expect(w({ lanes: 6 })).toBeGreaterThanOrEqual(21); expect(w({ lanes: 1 })).toBe(10); expect(w({ lanes: undefined })).toBe(10); expect(r.widthM).toBe(10);
    });
    it('a small street narrows to fit between its real houses; big roads, streets with room and houses built over a street change nothing', () => {
      const street = (id: string, cls: 'minor' | 'major' | 'alley', widthM: number): MapData['roads'][number] => ({ id, cls, pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }], widthM, roundabout: false }), w = (r: MapData['roads'][number], ...houses: Area[]) => betweenHouses([r], houses)[0].widthM;
      const s = street('s', 'minor', 7), close = w(s, box('h', 40, 2.6, 10, 10)); expect(close).toBeLessThanOrEqual(5.2); expect(close).toBeGreaterThan(4); expect(s.widthM).toBe(7);
      expect(w(s, box('h', 40, 5, 10, 10))).toBe(7); expect(w(s, box('h', 40, -5, 10, 10))).toBe(7); expect(w(s, box('h', 40, 1.7, 10, 10))).toBe(4);
      expect(w(street('m', 'major', 10), box('h', 40, 3, 10, 10))).toBe(10); expect(w({ ...s, lanes: 2 }, box('h', 40, 2.6, 10, 10))).toBeLessThan(6);
    });
    it('what lies between the halves of an avenue is a green strip, however the roads run; different streets have none', () => {
      const ms = mediansOf(avenue, rect), at = (p: Vec2) => ms.some(m => insideRing(m.ring, p));
      for (const y of [-30, 0, 30]) for (const x of [20, 125, 230]) expect(at({ x, y })).toBe(true);
      for (const y of [-60, -45, -15, 15, 45, 60]) expect(at({ x: 125, y })).toBe(false);
      expect(mediansOf(asWide([one('a', 0), one('b', 30, 'Khác')]), rect)).toEqual([]); expect(mediansOf(asWide([one('a', 0), one('b', 200)]), rect)).toEqual([]);
      const two = one('a', 0); delete two.oneway; expect(mediansOf(asWide([two, { ...two, id: 'b', pts: two.pts.map(p => ({ ...p, y: 30 })) }]), rect)).toEqual([]);
    });
    it('no made-up house stands in an avenue or on any road, even one slipping between its corners', () => {
      const lane: MapData['roads'][number] = { id: 'l', cls: 'alley', pts: [{ x: -50, y: 66 }, { x: 300, y: 70 }], widthM: 4, roundabout: false }, roads = [...avenue, lane], ms = mediansOf(roads, rect), on = roadsAt(roads);
      const lots = fillLots(roads, () => true, [], 3, clearOf(roads, ms)); expect(lots.length).toBeGreaterThan(20);
      for (const l of lots) { l.ring.forEach((p, i) => { const e = l.ring[(i + 1) % 4]; for (let k = 0; k <= 1; k += 0.05) expect(on({ x: p.x + (e.x - p.x) * k, y: p.y + (e.y - p.y) * k })).toBe(false); }); expect(l.ring.some(p => Math.abs(p.y) < 45)).toBe(false); }
    });
    it('nothing stands on another road; no stalls, scooters or poles in the green strip', () => {
      const ms = mediansOf(avenue, rect), sq = { key: 'a', rect, buildings: [], areas: ms, roads: avenue }, on = roadsAt(avenue);
      for (const style of Object.values(STYLE)) { const { trees, stands } = sceneryOf(sq, style, all); expect(trees.some(t => Math.abs(t.y) < 40)).toBe(true); for (const t of [...trees, ...stands.filter(s => s.kind !== 'lantern')]) expect(on(t)).toBe(false); for (const s of stands) if (['stall', 'parked', 'pole'].includes(s.kind)) expect(Math.abs(s.y)).toBeGreaterThan(45); }
    });
  });
  describe('bridges', () => {
    const river: Area = { id: 'r', kind: 'water', ring: box('r', 0, -200, 200, 400).ring }, rect = { x0: -200, y0: -200, x1: 400, y1: 200 };
    const way = (id: string, y: number, more = {}): MapData['roads'][number] => ({ id, cls: 'major', pts: [{ x: -200, y }, { x: 400, y }], widthM: 10, roundabout: false, ...more });
    const sq = (roads: MapData['roads'], areas = [river]) => ({ key: 'a', rect, buildings: [], areas, roads }), all = { clear: () => true, open: () => false };
    const over = (p: Vec2) => p.x > 0 && p.x < 200;
    it('a road over water is a bridge even if the map doesn’t say so; a marked one is a bridge all along', () => {
      const guessed = decksOf(sq([way('a', 0)])); expect(guessed.length).toBeGreaterThan(10); for (const d of guessed) expect(over({ x: (d.a.x + d.b.x) / 2, y: 0 })).toBe(true);
      expect(decksOf(sq([way('a', 0)], []))).toEqual([]);
      expect(onDeck(decksOf(sq([way('a', 0, { bridge: true })], [])))({ x: -100, y: 4 })).toBe(true);
    });
    it('no trees, stalls, parked scooters, poles or hanging wires on one, only lamps; the streets at both ends keep theirs', () => {
      for (const style of Object.values(STYLE)) {
        const { trees, stands, wires } = sceneryOf(sq([way('a', 0), way('b', 13)]), style, all);
        expect(trees.filter(over)).toEqual([]); expect(trees.some(t => t.x < 0) && trees.some(t => t.x > 200)).toBe(true);
        expect(new Set(stands.filter(p => over(p) && !['sampan', 'swan', 'rowboat'].includes(p.kind)).map(p => p.kind))).toEqual(new Set(['lamp']));
        for (const w of wires) expect(over({ x: w.a[0], y: 0 }) || over({ x: w.b[0], y: 0 })).toBe(false);
      }
    });
    it('boats keep off the bridge', () => {
      const boats = (roads: MapData['roads']) => sceneryOf(sq(roads), STYLE.hoian, all).stands.filter(p => p.kind === 'sampan'), roads = [-150, -100, -50, 0, 50, 100, 150].map(y => way(`r${y}`, y));
      expect(boats([]).length).toBeGreaterThan(5); expect(boats([]).some(b => roads.some(r => Math.abs(b.y - r.pts[0].y) < 9))).toBe(true);
      for (const b of boats(roads)) for (const r of roads) expect(Math.abs(b.y - r.pts[0].y)).toBeGreaterThan(9);
    });
    it('no trees by a marked flyover on land', () => { expect(sceneryOf(sq([way('a', 0, { bridge: true })], []), STYLE.saigon ?? STYLE.plain, all).trees).toEqual([]); });
    it('railings run along both edges, but not across a road beside or joining it', () => {
      const one = railsOf(sq([way('a', 0)])); expect(one.some(r => r.y > 5) && one.some(r => r.y < -5)).toBe(true); for (const r of one) expect(Math.abs(r.y)).toBeGreaterThan(5);
      const roads = [way('a', 0), way('b', 10), { ...way('c', 0), pts: [{ x: 100, y: 0 }, { x: 100, y: 200 }] }], two = railsOf(sq(roads));
      for (const r of two) { expect(r.y < -5 || r.y > 15 || Math.abs(r.x - 100) > 5).toBe(true); expect(Math.abs(r.y) > 5 || Math.abs(r.x - 100) > 5).toBe(true); expect(Math.abs(r.y - 10) > 5).toBe(true); }
      expect(two.length).toBeGreaterThan(20);
    });
  });
});
