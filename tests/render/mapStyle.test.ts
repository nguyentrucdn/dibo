import { describe, it, expect } from 'vitest';
import { ROOFS, pxPerMFor, roofColor, treesIn, insideRing, MAP_PIXEL_BUDGET } from '../../src/render/mapStyle';

describe('map style', () => {
  it('draws as sharp as the pixel budget allows: up to 3 px per metre, never under 1.5', () => {
    expect(pxPerMFor(500 * 500)).toBe(3);
    const big = pxPerMFor(1263 * 1612);              // Hanoi with its margin
    expect(big).toBeGreaterThan(2); expect(big).toBeLessThan(3);
    expect(big * big * 1263 * 1612).toBeLessThanOrEqual(MAP_PIXEL_BUDGET + 1);
    expect(pxPerMFor(20000 * 20000)).toBe(1.5);
  });

  it('roofs come from one warm palette, the same colour every time for a building', () => {
    expect(ROOFS.length).toBeGreaterThanOrEqual(6);
    for (const c of ROOFS) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(roofColor('way/123')).toBe(roofColor('way/123'));
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(roofColor)).size).toBeGreaterThan(3);
  });

  it('knows inside from outside', () => {
    const sq = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    expect(insideRing(sq, { x: 5, y: 5 })).toBe(true);
    expect(insideRing(sq, { x: 15, y: 5 })).toBe(false);
  });

  it('scatters trees inside a park, about one per 120 m², the same way every time, at most 60', () => {
    const park = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }, { x: 0, y: 30 }];
    const t = treesIn(park, 'park/1');
    expect(t.length).toBeGreaterThanOrEqual(6); expect(t.length).toBeLessThanOrEqual(14);
    for (const p of t) { expect(insideRing(park, p)).toBe(true); expect(p.r).toBeGreaterThan(1); }
    expect(treesIn(park, 'park/1')).toEqual(t);
    const huge = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }, { x: 0, y: 400 }];
    expect(treesIn(huge, 'park/2').length).toBe(60);
  });
});
