import { describe, it, expect } from 'vitest';
import { fixtureJson, loadFixtureMap } from '../fixtures';
import { cellBBox, cellOf, cellRect, cellsNear, chunkGrid, parseChunk, preloadKeys, DRAW_PAD_M } from '../../src/map/chunks';
import { makeProjection } from '../../src/map/project';
import type { MapData } from '../../src/map/types';

const fake = (w: number, h: number): MapData => ({ center: { lat: 10.8, lon: 106.7 }, bounds: { w, h }, roads: [], areas: [], pois: [] });

describe('chunk grid', () => {
  const map = loadFixtureMap();
  const g = chunkGrid(map);

  it('grid fits the drawn preload exactly', () => {
    expect(cellRect(g, 0, 0).x0).toBeCloseTo(-(map.bounds.w / 2 + 60), 6);
    expect(cellRect(g, 0, 0).y0).toBeCloseTo(-(map.bounds.h / 2 + 60), 6);
    expect(cellRect(g, g.nx - 1, g.ny - 1).x1).toBeCloseTo(map.bounds.w / 2 + 60, 6);
    expect(cellRect(g, g.nx - 1, g.ny - 1).y1).toBeCloseTo(map.bounds.h / 2 + 60, 6);
    expect(preloadKeys(g)).toHaveLength(g.nx * g.ny);
  });

  it('cells are about 500 m, and follow a non-square map', () => {
    const h = chunkGrid(fake(2500, 1800));
    expect(h.nx).toBe(5);
    expect(h.ny).toBe(4);
    expect(h.cw).toBeCloseTo(524, 6);
    expect(h.ch).toBeCloseTo(480, 6);
  });

  it('cellOf floors negative coordinates and edges', () => {
    expect(cellOf(g, { x: g.x0 - 1, y: 0 }).cx).toBe(-1);
    expect(cellOf(g, { x: g.x0, y: 0 }).cx).toBe(0);
    expect(cellOf(g, { x: g.x0 + g.cw, y: 0 }).cx).toBe(1);
    expect(cellOf(g, { x: 0, y: g.y0 - 0.001 }).cy).toBe(-1);
  });

  it('cellsNear lists the cells ahead, nearest first', () => {
    const edge = g.x0 + g.nx * g.cw;
    const near = cellsNear(g, { x: edge + 100, y: 0 }, 300);
    expect(near[0]).toMatchObject({ cx: g.nx, d: 0 });
    expect(near.every(c => c.d <= 300)).toBe(true);
    for (let i = 1; i < near.length; i++) expect(near[i].d).toBeGreaterThanOrEqual(near[i - 1].d);
    // And the cell two to the right is too far.
    expect(cellsNear(g, { x: edge + 100, y: 0 }, 300).some(c => c.cx === g.nx + 2 && g.cw > 400)).toBe(false);
  });

  it('toLatLon inverts toLocal', () => {
    const p = makeProjection({ lat: 10.8, lon: 106.7 });
    for (const [la, lo] of [[10.8, 106.7], [10.83, 106.65], [10.75, 106.78]]) {
      const v = p.toLocal(la, lo), back = p.toLatLon(v.x, v.y);
      expect(Math.abs(back.lat - la)).toBeLessThan(1e-9);
      expect(Math.abs(back.lon - lo)).toBeLessThan(1e-9);
    }
  });

  it('cellBBox pads by 50 m', () => {
    const r = cellRect(g, g.nx, 0), b = cellBBox(map, r), p = makeProjection(map.center);
    const nw = p.toLocal(b.north, b.west), se = p.toLocal(b.south, b.east);
    expect(nw.x).toBeCloseTo(r.x0 - 50, 3);
    expect(nw.y).toBeCloseTo(r.y0 - 50, 3);
    expect(se.x).toBeCloseTo(r.x1 + 50, 3);
    expect(se.y).toBeCloseTo(r.y1 + 50, 3);
  });

  it('parseChunk clips to the cell and tags road ids', () => {
    let crossings = 0;
    for (let cx = 0; cx < g.nx; cx++) for (let cy = 0; cy < g.ny; cy++) {
      const r = cellRect(g, cx, cy), part = parseChunk(fixtureJson, map, cx, cy, g);
      for (const road of part.roads) {
        expect(road.id.endsWith(`@${cx},${cy}`)).toBe(true);
        for (const p of road.pts) {
          expect(p.x).toBeGreaterThanOrEqual(r.x0 - 1e-9); expect(p.x).toBeLessThanOrEqual(r.x1 + 1e-9);
          expect(p.y).toBeGreaterThanOrEqual(r.y0 - 1e-9); expect(p.y).toBeLessThanOrEqual(r.y1 + 1e-9);
        }
      }
      for (const a of part.areas) for (const p of a.ring) {
        expect(p.x).toBeGreaterThanOrEqual(r.x0 - 1e-9); expect(p.x).toBeLessThanOrEqual(r.x1 + 1e-9);
      }
      // Roads crossing into the right-hand neighbour end at the same point on both sides.
      if (cx + 1 >= g.nx) continue;
      const right = parseChunk(fixtureJson, map, cx + 1, cy, g);
      const base = (id: string) => id.split('@')[0].split('.')[0];
      for (const a of part.roads) for (const p of [a.pts[0], a.pts[a.pts.length - 1]]) {
        if (Math.abs(p.x - r.x1) > 1e-6) continue;
        const match = right.roads.filter(b => base(b.id) === base(a.id))
          .flatMap(b => [b.pts[0], b.pts[b.pts.length - 1]])
          .some(q => Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6);
        expect(match, a.id).toBe(true);
        crossings++;
      }
    }
    expect(crossings).toBeGreaterThan(0);
  });

  it('parseChunk also keeps a drawing copy that runs a few metres past the cell, so neighbouring tiles overlap with real map, not bare ground', () => {
    let beyond = 0;
    for (let cx = 0; cx < g.nx; cx++) for (let cy = 0; cy < g.ny; cy++) {
      const r = cellRect(g, cx, cy), part = parseChunk(fixtureJson, map, cx, cy, g);
      for (const road of part.draw.roads) for (const p of road.pts) {
        expect(p.x).toBeGreaterThanOrEqual(r.x0 - DRAW_PAD_M - 1e-9); expect(p.x).toBeLessThanOrEqual(r.x1 + DRAW_PAD_M + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(r.y0 - DRAW_PAD_M - 1e-9); expect(p.y).toBeLessThanOrEqual(r.y1 + DRAW_PAD_M + 1e-9);
        if (p.x > r.x1 + 1 || p.x < r.x0 - 1 || p.y > r.y1 + 1 || p.y < r.y0 - 1) beyond++;
      }
    }
    expect(DRAW_PAD_M).toBeGreaterThanOrEqual(4);
    expect(beyond).toBeGreaterThan(0);
  });
});

import { drawPlan } from '../../src/map/chunks';

describe('drawPlan', () => {
  // A row of 500 m squares east of the origin: square i spans x 500·i … 500·(i+1).
  const sq = (i: number, j = 0) => ({ key: `${i},${j}`, rect: { x0: 500 * i, y0: 500 * j, x1: 500 * (i + 1), y1: 500 * (j + 1) } });
  const at = { x: 0, y: 250 };

  it('draws the nearest undrawn square within 1000 m', () => {
    expect(drawPlan([sq(2), sq(1), sq(5)], new Set(), at)).toEqual({ draw: '1,0', drop: [] });
  });
  it('drops a drawn square 1200 m away', () => {
    const far = { key: 'far', rect: { x0: 1200, y0: 0, x1: 1700, y1: 500 } };
    expect(drawPlan([far, sq(1)], new Set(['far', '1,0']), at)).toEqual({ draw: null, drop: ['far'] });
  });
  it('with 16 drawn plus 1 nearer undrawn, drops the farthest and draws the near one', () => {
    // 16 drawn squares 500–1000 m away (a ring), and one undrawn right next to you.
    const ring = Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * Math.PI * 2, d = 500 + k * 20;
      const x = at.x + Math.cos(a) * d, y = at.y + Math.sin(a) * d;
      return { key: `r${k}`, rect: { x0: x, y0: y, x1: x + 1, y1: y + 1 } };
    });
    const near = { key: 'near', rect: { x0: 10, y0: 200, x1: 20, y1: 300 } };
    expect(drawPlan([...ring, near], new Set(ring.map(r => r.key)), at)).toEqual({ draw: 'near', drop: ['r15'] });
  });
  it('draws at most one square per call', () => {
    const p = drawPlan([sq(0), sq(1), sq(-1)], new Set(), at);
    expect(typeof p.draw).toBe('string');
  });
});
