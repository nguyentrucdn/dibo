import { describe, it, expect } from 'vitest';
import { loadFixtureMap, FIXTURE_BBOX } from '../fixtures';
import { clipRoads, parseOverpass } from '../../src/map/parseOverpass';
import { onMap } from '../../src/map/spatial';
import { CITIES } from '../../src/map/cities';
import type { MapData } from '../../src/map/types';
import { readFileSync } from 'node:fs';

describe('parseOverpass', () => {
  const map = loadFixtureMap();
  const areas = (k: string) => map.areas.filter(a => a.kind === k);

  it('keeps drivable roads, drops footways and ways with missing nodes', () => {
    expect(map.roads.map(r => r.id).sort()).toEqual(['w100', 'w101', 'w103', 'w105', 'w106']);
  });
  it('maps road classes and widths', () => {
    const byId = Object.fromEntries(map.roads.map(r => [r.id, r]));
    expect(byId.w100).toMatchObject({ cls: 'major', widthM: 10 });
    expect(byId.w101).toMatchObject({ cls: 'minor', widthM: 7 });
    expect(byId.w105).toMatchObject({ cls: 'alley', widthM: 4 });
  });
  it('keeps what the map says of a building’s looks, and nothing it can’t use', () => {
    const at = [[0, 0], [0, 0.0002], [0.0002, 0.0002], [0.0002, 0]], node = at.map(([lat, lon], i) => ({ type: 'node', id: i + 1, lat, lon }));
    const of = (tags: Record<string, string>) => parseOverpass({ elements: [...node, { type: 'way', id: 9, nodes: [1, 2, 3, 4, 1], tags: { building: 'yes', ...tags } }] }, { south: -0.001, west: -0.001, north: 0.001, east: 0.001 }).areas[0];
    expect(of({ 'building:levels': '5', 'roof:shape': 'hipped', 'building:colour': '#aabbcc' })).toMatchObject({ floors: 5, roof: 'hip', paint: '#aabbcc' });
    expect(of({ height: '16 m' })).toMatchObject({ floors: 5, tallM: 16 }); expect(of({ height: '61.5', 'building:levels': '20' })).toMatchObject({ floors: 20, tallM: 61.5 });
    expect(Object.keys(of({ 'building:levels': 'lots', 'roof:shape': 'odd', 'building:colour': 'red' })).sort()).toEqual(['id', 'kind', 'ring']);
  });
  it('keeps the trees it knows, single ones and rows, each once, with what sort they are', () => {
    const n = (id: number, lat: number, lon: number, tags?: Record<string, string>) => ({ type: 'node', id, lat, lon, ...(tags ? { tags } : {}) }), box = { south: -0.002, west: -0.002, north: 0.002, east: 0.002 };
    const m = parseOverpass({ elements: [n(1, 0, 0, { natural: 'tree' }), n(2, 0.0005, 0, { natural: 'tree', genus: 'Phoenix' }), n(3, 0.001, 0, { natural: 'tree', leaf_type: 'needleleaved' }), n(4, 0.02, 0, { natural: 'tree' }), n(5, -0.001, 0), n(6, -0.001, 0.0004), { type: 'way', id: 7, nodes: [5, 6], tags: { natural: 'tree_row' } }] }, box);
    expect(m.trees!.slice(0, 3).map(t => t.kind)).toEqual([undefined, 'palm', 'needle']); expect(m.trees!.length).toBeGreaterThanOrEqual(3 + 5); expect(m.trees!.length).toBeLessThan(3 + 9); expect(m.trees!.every(t => Math.abs(t.y) < 300)).toBe(true);
    expect('trees' in parseOverpass({ elements: [] }, box)).toBe(false);
  });
  it('marks bridges, and leaves other roads as they were', () => {
    const node = [0, 0.0005].map((lon, i) => ({ type: 'node', id: i + 1, lat: 0, lon })), of = (tags: Record<string, string>) => parseOverpass({ elements: [...node, { type: 'way', id: 9, nodes: [1, 2], tags: { highway: 'primary', ...tags } }] }, { south: -0.001, west: -0.001, north: 0.001, east: 0.001 }).roads[0];
    expect(of({ bridge: 'yes' }).bridge).toBe(true); expect(of({ bridge: 'viaduct' }).bridge).toBe(true);
    expect(of({ oneway: 'yes', lanes: '3' })).toMatchObject({ oneway: true, lanes: 3, widthM: 10 }); expect(of({ oneway: '-1' }).oneway).toBe(true); expect(Object.keys(of({ oneway: 'no', lanes: 'many' })).some(k => k === 'oneway' || k === 'lanes')).toBe(false);
    expect('bridge' in of({ bridge: 'no' })).toBe(false); expect('bridge' in of({})).toBe(false);
  });
  it('flags roundabouts', () => {
    expect(map.roads.find(r => r.id === 'w103')!.roundabout).toBe(true);
    expect(map.roads.find(r => r.id === 'w100')!.roundabout).toBe(false);
  });
  it('builds areas incl. a water multipolygon from joined outer ways', () => {
    expect(areas('building')).toHaveLength(1);
    expect(areas('park')).toHaveLength(1);
    const water = areas('water');
    expect(water).toHaveLength(1);
    expect(water[0].id).toBe('r300');
    expect(water[0].ring).toHaveLength(4);
  });
  it('keeps named POIs only, with kinds', () => {
    const kinds = Object.fromEntries(map.pois.map(p => [p.name, p.kind]));
    expect(kinds).toEqual({ 'Shop A': 'shop', 'Cafe B': 'food', 'Market C': 'market', 'Temple D': 'landmark', 'Bench E': 'other', 'Pagoda G': 'landmark' });
    expect(map.pois.find(p => p.name === 'Shop A')!.id).toBe('n60');
  });
  it('turns named POI-tagged areas into POIs at their centroid', () => {
    const g = map.pois.find(p => p.name === 'Pagoda G')!;
    expect(g.id).toBe('w120');
    const b = map.areas.find(a => a.id === 'w120')!;
    const cx = b.ring.reduce((s, p) => s + p.x, 0) / b.ring.length;
    expect(g.pos.x).toBeCloseTo(cx);
  });
  it('sets center and bounds from bbox', () => {
    expect(map.center.lat).toBeCloseTo(21.0305);
    expect(map.bounds.w).toBeGreaterThan(1100); expect(map.bounds.w).toBeLessThan(1160);
    expect(map.bounds.h).toBeGreaterThan(1200); expect(map.bounds.h).toBeLessThan(1230);
  });
  it('does not throw on garbage input', () => {
    expect(parseOverpass(null, FIXTURE_BBOX).roads).toEqual([]);
    expect(parseOverpass({ elements: [{ type: 'way', id: 1 }, 42, { type: 'relation', id: 2, tags: { type: 'multipolygon', natural: 'water' }, members: [{ type: 'way', ref: 777, role: 'outer' }] }] }, FIXTURE_BBOX).areas).toEqual([]);
  });
  it('skips multipolygons whose outer ways do not close', () => {
    const raw = { elements: [
      { type: 'node', id: 1, lat: 21.03, lon: 105.85 }, { type: 'node', id: 2, lat: 21.031, lon: 105.85 }, { type: 'node', id: 3, lat: 21.031, lon: 105.851 },
      { type: 'way', id: 10, nodes: [1, 2, 3] },
      { type: 'relation', id: 20, tags: { type: 'multipolygon', natural: 'water' }, members: [{ type: 'way', ref: 10, role: 'outer' }] },
    ] };
    expect(parseOverpass(raw, FIXTURE_BBOX).areas).toEqual([]);
  });
});

import { clipRing, AREA_CLIP_MARGIN_M } from '../../src/map/parseOverpass';
describe('clipping huge areas', () => {
  const rect = { x0: 0, y0: 0, x1: 10, y1: 10 };
  it('clips a ring to a rectangle', () => {
    const r = clipRing([{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5 }, { x: -5, y: 5 }], rect);
    for (const p of r) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(5); expect(p.y).toBeLessThanOrEqual(5); }
    let area = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) area += (r[j].x + r[i].x) * (r[j].y - r[i].y);
    expect(Math.abs(area / 2)).toBeCloseTo(25);
  });
  it('drops rings fully outside', () => {
    expect(clipRing([{ x: 20, y: 20 }, { x: 30, y: 20 }, { x: 30, y: 30 }], rect).length).toBe(0);
  });
  it('a river far bigger than the map is cut down to the map plus a margin', () => {
    const bbox = { south: 0, west: 0, north: 0.01, east: 0.01 };
    const corners = [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]];
    const json = {
      elements: [
        ...corners.map(([lat, lon], i) => ({ type: 'node', id: i + 1, lat, lon })),
        { type: 'way', id: 9, nodes: [1, 2, 3, 4, 1], tags: { natural: 'water' } },
      ],
    };
    const m = parseOverpass(json, bbox);
    const ring = m.areas[0].ring;
    const lim = (v: number) => v / 2 + AREA_CLIP_MARGIN_M + 1e-6;
    for (const p of ring) { expect(Math.abs(p.x)).toBeLessThanOrEqual(lim(m.bounds.w)); expect(Math.abs(p.y)).toBeLessThanOrEqual(lim(m.bounds.h)); }
  });
});

describe('clipRoads: roads stop at the edge of the downloaded map', () => {
  const rect = { x0: -100, y0: -100, x1: 100, y1: 100 };
  const road = (pts: { x: number; y: number }[]) => ({ id: 'w1', cls: 'major' as const, pts, widthM: 10, roundabout: false, name: 'Võ Nguyên Giáp' });

  it('cuts a long road where it leaves the map, keeping the inside points exactly', () => {
    const [r, ...rest] = clipRoads([road([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 2000, y: 0 }])], rect);
    expect(rest).toHaveLength(0);
    expect(r.pts).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }]);
    expect(r).toMatchObject({ id: 'w1', name: 'Võ Nguyên Giáp', cls: 'major' });
  });

  it('splits a road that leaves and comes back into separate pieces with their own ids', () => {
    const out = clipRoads([road([{ x: -50, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 50 }, { x: 50, y: 50 }])], rect);
    expect(out.map(r => r.pts)).toEqual([[{ x: -50, y: 0 }, { x: 100, y: 0 }], [{ x: 100, y: 50 }, { x: 50, y: 50 }]]);
    expect(new Set(out.map(r => r.id)).size).toBe(2);
  });

  it('keeps a road that only passes through, and drops one entirely outside', () => {
    const out = clipRoads([road([{ x: -300, y: 10 }, { x: 300, y: 10 }]), { ...road([{ x: 300, y: 300 }, { x: 400, y: 300 }]), id: 'w2' }], rect);
    expect(out.map(r => r.pts)).toEqual([[{ x: -100, y: 10 }, { x: 100, y: 10 }]]);
  });

  it('roads stop at the edge of the drawn map, in parsed maps and every built-in city', () => {
    const maps = [loadFixtureMap(), ...CITIES.map(c => JSON.parse(readFileSync(`public/${c.dataUrl}`, 'utf8')) as MapData)];
    for (const m of maps) for (const r of m.roads) for (const p of r.pts) expect(onMap(m, { x: p.x * 0.999, y: p.y * 0.999 }), r.id).toBe(true);
  });
});
