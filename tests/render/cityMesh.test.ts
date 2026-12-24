import { describe, it, expect } from 'vitest';
import { FLY_M, TALLEST_M, alongStreet, buildingMeshes, driveAlong, fillLots, heightOf, isSparse, squaresOf } from '../../src/render/sky/cityMesh';
import { STYLE } from '../../src/render/sky/cityStyle';
import type { Area, Vec2 } from '../../src/map/types';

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
      const { walls, shops, roofs } = buildingMeshes([box(`h${i}`, 0, 0, 10, 14, flip)], fan, STYLE.plain), upright = [...walls, shops].flatMap(faces);
      expect(upright.length).toBeGreaterThanOrEqual(8);
      for (const { n, mid } of upright) expect(n[0] * (mid[0] - 5) + n[2] * (mid[2] - 7)).toBeGreaterThan(0);
      for (const f of [...upright, ...faces(roofs)]) expect(f.n[0] * f.normal[0] + f.n[1] * f.normal[1] + f.n[2] * f.normal[2]).toBeGreaterThan(0);
      expect(faces(roofs).filter(f => f.n[1] > 0).length).toBeGreaterThanOrEqual(2); expect(faces(roofs).every(f => f.n[1] > -1e-9)).toBe(true);
      for (let k = 1; k < roofs.pos.length; k += 3) expect(roofs.pos[k]).toBeLessThan(FLY_M - 6);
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
  it('but nothing where there is no room, and only where the map really is short of houses', () => {
    expect(fillLots([road([{ x: 0, y: 0 }, { x: 200, y: 0 }])], () => false, [])).toEqual([]);
    const full = Array.from({ length: 40 }, (_, i) => box(`f${i}`, (i % 8) * 12 - 45, Math.floor(i / 8) * 18 - 45, 9, 15)), bounds = { w: 100, h: 100 };
    expect(isSparse({ areas: full, bounds })).toBe(false); expect(isSparse({ areas: full.slice(0, 5), bounds })).toBe(true);
  });
});
