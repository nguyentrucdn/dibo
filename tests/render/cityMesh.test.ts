import { describe, it, expect } from 'vitest';
import { alongStreet, driveAlong, facing, squaresOf } from '../../src/render/sky/cityMesh';
import { FLY_M, TALLEST_M, buildingMeshes, heightOf } from '../../src/render/sky/houses';
import { sceneryOf } from '../../src/render/sky/scenery';
import { asWide, betweenHouses, mediansOf, roadsAt } from '../../src/render/sky/avenues';
import { decksOf, onDeck, railsOf } from '../../src/render/sky/bridges';
import { STYLE } from '../../src/render/sky/cityStyle';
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
  it('real trees stand where the map has them, and none is made up next to them', () => {
    const rect = { x0: -50, y0: -50, x1: 200, y1: 200 }, trees = [{ x: 20, y: 9 }, { x: 30, y: 1, kind: 'palm' as const }, { x: 40, y: 9, kind: 'needle' as const }, { x: 400, y: 9 }], map = { roads: [road], areas: [], trees };
    const sq = { ...squaresOf(map, rect)[0], areas: [] }; expect(sq.trees).toHaveLength(3); expect(squaresOf({ roads: [], areas: [] }, rect)[0].trees).toBeUndefined();
    const all = { clear: () => true, open: () => true }, got = sceneryOf(sq, STYLE.hoian, all).trees, near = (p: Vec2, t: Vec2) => Math.hypot(p.x - t.x, p.y - t.y), half = road.widthM / 2;
    expect(got.some(t => near(t, trees[0]) < 0.01)).toBe(true); expect(got.find(t => near(t, trees[2]) < 0.01)!.kind).toMatch(/pine|fir|cypress/i);
    const palm = got.find(t => Math.abs(t.x - 30) < 5)!; expect(['palm', 'areca']).toContain(palm.kind); expect(Math.abs(palm.y)).toBeGreaterThan(half);   // (moved off the roadway)
    expect(got.filter(t => t.x > 10 && t.x < 50 && Math.abs(t.y) < 20)).toHaveLength(3); expect(got.length).toBeGreaterThan(3);
    expect(sceneryOf(sq, STYLE.hoian, { ...all, clear: p => near(p, trees[0]) > 1 }).trees.some(t => near(t, trees[0]) < 1)).toBe(false);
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
    describe('streets run between the real houses, not through them', () => {
      type R = MapData['roads'][number];
      const street = (cls: R['cls'], widthM: number, more: Partial<R> = {}): R => ({ id: 's', cls, pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }], widthM, roundabout: false, ...more });
      /** How far any house stands onto the asphalt (m). */
      const over = (roads: R[], houses: Area[]) => { let most = 0; for (const r of roads) for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], m = Math.hypot(b.x - a.x, b.y - a.y); for (let k = 0; k <= m; k += 0.5) for (let o = -r.widthM / 2; o <= r.widthM / 2; o += 0.1) { const p = { x: a.x + ((b.x - a.x) * k - (b.y - a.y) * o) / m, y: a.y + ((b.y - a.y) * k + (b.x - a.x) * o) / m }; if (houses.some(h => insideRing(h.ring, p))) most = Math.max(most, r.widthM / 2 - Math.abs(o)); } } return most; };
      const at = (r: R, x: number) => { const i = r.pts.findIndex((p, k) => k + 1 < r.pts.length && p.x <= x && r.pts[k + 1].x >= x), a = r.pts[i], b = r.pts[i + 1]; return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x); };
      it('a house on one side: the street moves over and stays as wide', () => {
        for (const y of [2.6, 1, -0.5]) { const h = [box('h', 40, y, 10, 10)], s = street('minor', 7), [r] = betweenHouses([s], h); expect(over([s], h)).toBeGreaterThan(0.5); expect(over([r], h), `${y}`).toBeLessThan(0.15); expect(r.widthM).toBeGreaterThan(5.5); expect(at(r, 45)).toBeLessThan(-0.5); expect(s.pts).toHaveLength(2); expect(s.widthM).toBe(7); }
      });
      it('its ends stay where they join other streets, and it bends gently', () => {
        const [r] = betweenHouses([street('minor', 7)], [box('h', 40, 1, 10, 10)]); expect(r.pts[0]).toEqual({ x: 0, y: 0 }); expect(r.pts[r.pts.length - 1]).toEqual({ x: 100, y: 0 });
        for (let x = 1; x < 98; x += 2) expect(Math.abs(at(r, x + 1) - at(r, x))).toBeLessThan(0.6);
      });
      it('houses on both sides: it narrows to fit, but never to nothing', () => {
        const h = [box('a', 40, 2.4, 10, 10), box('b', 40, -13.4, 10, 10)], [r] = betweenHouses([street('minor', 7)], h); expect(r.widthM).toBeLessThanOrEqual(5.6); expect(r.widthM).toBeGreaterThan(4.5); expect(over([r], h)).toBeLessThan(0.15);
        expect(betweenHouses([street('minor', 7)], [box('a', 40, 1, 10, 10), box('b', 40, -11, 10, 10)])[0].widthM).toBe(3.2);
      });
      it('main roads as well', () => { const h = [box('h', 40, 3, 10, 10)], [r] = betweenHouses([street('major', 10)], h); expect(over([r], h)).toBeLessThan(0.15); expect(r.widthM).toBeGreaterThan(7.5); });
      it('nothing changes with room enough, under a house built over the street, or on a bridge', () => {
        for (const [r, ...h] of [[street('minor', 7), box('h', 40, 5, 10, 10), box('i', 40, -15, 10, 10)], [street('minor', 7), box('h', 40, -10, 10, 20)], [street('minor', 7, { bridge: true }), box('h', 40, 1, 10, 10)]] as [R, ...Area[]][]) expect(betweenHouses([r], h)[0]).toEqual(r);
      });
      it('two streets that meet still meet when their corner moves', () => {
        const a = street('minor', 7, { pts: [{ x: 0, y: 0 }, { x: 45, y: 0 }] }), b = street('minor', 7, { id: 'b', pts: [{ x: 45, y: 0 }, { x: 100, y: 0 }] }), h = [box('h', 40, 1, 10, 10)], [p, q] = betweenHouses([a, b], h);
        expect(p.pts[p.pts.length - 1]).toEqual(q.pts[0]); expect(over([p, q], h)).toBeLessThan(0.3);
      });
    });
    it('what lies between the halves of an avenue is a green strip, however the roads run; different streets have none', () => {
      const ms = mediansOf(avenue, rect), at = (p: Vec2) => ms.some(m => insideRing(m.ring, p));
      for (const y of [-30, 0, 30]) for (const x of [20, 125, 230]) expect(at({ x, y })).toBe(true);
      for (const y of [-60, -45, -15, 15, 45, 60]) expect(at({ x: 125, y })).toBe(false);
      expect(mediansOf(asWide([one('a', 0), one('b', 30, 'Khác')]), rect)).toEqual([]); expect(mediansOf(asWide([one('a', 0), one('b', 200)]), rect)).toEqual([]);
      const two = one('a', 0); delete two.oneway; expect(mediansOf(asWide([two, { ...two, id: 'b', pts: two.pts.map(p => ({ ...p, y: 30 })) }]), rect)).toEqual([]);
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
