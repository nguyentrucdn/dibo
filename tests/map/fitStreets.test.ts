import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CITIES } from '../../src/map/cities';
import { chunkGrid, parseChunk } from '../../src/map/chunks';
import { fitStreets } from '../../src/map/fitStreets';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import { roadGraph } from '../../src/game/quests/roadGraph';
import { makeProjection } from '../../src/map/project';
import type { Area, MapData, Road, Vec2 } from '../../src/map/types';

const box = (id: string, x: number, y: number, w = 10, h = 10): Area => ({ id, kind: 'building', ring: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }] });
const road = (id: string, pts: Vec2[], more: Partial<Road> = {}): Road => ({ id, cls: 'minor', pts, widthM: 7, roundabout: false, ...more });
const map = (roads: Road[], areas: Area[], houses?: number[][]): MapData => ({ center: { lat: 10.8, lon: 106.7 }, bounds: { w: 400, h: 400 }, roads, areas, pois: [], ...(houses ? { houses } : {}) });
const walk = (r: Road, f: (p: Vec2) => void) => { for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)); for (let k = 0; k <= n; k++) f({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }); } };

describe('one set of streets, for the rules, the flat map and 3D', () => {
  it('a street that runs into a house is moved beside it: you can drive its middle, and stay on the road', () => {
    for (const m of [map([road('a', [{ x: -100, y: 0 }, { x: 100, y: 0 }])], [box('h', 0, -0.5)]), map([road('a', [{ x: -100, y: 0 }, { x: 100, y: 0 }])], [], [[0, -0.5, 10, -0.5, 10, 10, 0, 10]])]) {
      const f = fitStreets(m), idx = createSpatialIndex(f); expect(f.roads[0].pts.length).toBeGreaterThan(2); expect(f.roads[0].widthM).toBe(7); walk(f.roads[0], p => { expect(surfaceAt(idx, p)).toBe('road'); if (p.x > 0 && p.x < 10) expect(p.y).toBeLessThan(-2); });
      expect(m.roads[0].pts).toHaveLength(2);
    }
  });
  it('streets that meet still do, and nothing else changes', () => {
    const m = map([road('a', [{ x: -100, y: 0 }, { x: 5, y: 0 }, { x: 100, y: 0 }]), road('b', [{ x: 5, y: 0 }, { x: 5, y: -90 }]), road('far', [{ x: -100, y: 60 }, { x: 100, y: 60 }])], [box('h', 0, 1)]), f = fitStreets(m);
    expect(f.roads[1].pts[0].y).toBeLessThan(-1); expect(f.roads[0].pts).toContainEqual(f.roads[1].pts[0]); expect(f.roads[2]).toEqual(m.roads[2]); expect(f.areas).toBe(m.areas);
  });
  it('fitting it again hardly changes it', () => { const f = fitStreets(map([road('a', [{ x: -100, y: 0 }, { x: 100, y: 0 }])], [box('h', 0, 1)])), g = fitStreets(f), low = (m: MapData) => Math.min(...m.roads[0].pts.map(p => p.y)); expect(Math.abs(low(g) - low(f))).toBeLessThan(0.3); });
  it('a square that loads on the way: fitted, but its streets still end where the next square’s begin', () => {
    const base = map([road('a', [{ x: -260, y: 0 }, { x: 260, y: 0 }])], []), g = chunkGrid(base), cx = g.nx, p = makeProjection(base.center), x0 = g.x0 + g.cw * cx, at = (id: number, x: number, y: number) => ({ type: 'node', id, ...p.toLatLon(x, y) });
    const mid = x0 + g.cw / 2, json = { elements: [at(1, x0 - 40, 10), at(2, x0 + g.cw + 40, 10), at(3, mid, 10.5), at(4, mid + 12, 10.5), at(5, mid + 12, 22), at(6, mid, 22), { type: 'way', id: 7, nodes: [1, 2], tags: { highway: 'residential' } }, { type: 'way', id: 8, nodes: [3, 4, 5, 6, 3], tags: { building: 'yes' } }] };
    const part = parseChunk(json, base, cx, Math.floor((10 - g.y0) / g.ch), g), [r] = part.roads; expect(r.pts.length).toBeGreaterThan(2); expect(r.pts[0].y).toBeCloseTo(10, 0); expect(r.pts[0].x).toBeCloseTo(x0, 0); expect(r.pts[r.pts.length - 1].y).toBeCloseTo(10, 0); expect(Math.min(...r.pts.map(q => q.y))).toBeLessThan(8.5); expect(Math.min(...part.draw.roads[0].pts.map(q => q.y))).toBeLessThan(8.5);
  });
  it('the built-in cities’ streets run clear of their houses, and are still one network', () => {
    for (const c of CITIES) {
      const m = JSON.parse(readFileSync(`public/${c.dataUrl}`, 'utf8')) as MapData, idx = createSpatialIndex({ ...m, roads: [] }); let all = 0, bad = 0;
      for (const r of m.roads) walk(r, p => { all++; if (surfaceAt(idx, p) === 'building') bad++; });
      expect(bad / all, c.id).toBeLessThan(0.015); expect(roadGraph(m).nodes.length).toBeGreaterThan(500);
    }
  });
});
