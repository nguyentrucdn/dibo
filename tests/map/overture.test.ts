import { describe, it, expect } from 'vitest';
import { HouseFinder, tilesOver, type TileHouse } from '../../src/map/overture';

const here = { lat: 22.823, lon: 104.984 }, rect = { x0: -400, y0: -400, x1: 400, y1: 400 };
/** A house `dx`, `dy` degrees from the middle. */
const at = (id: string, dx = 0, dy = 0, size = 0.0001): TileHouse => ({ id, ring: [[0, 0], [size, 0], [size, size], [0, size]].map(([x, y]) => [here.lon + dx + x, here.lat + dy + y]) });
const later = (ms: number) => new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), ms));
describe('houses for any place in the world', () => {
  it('asks for each piece of the map it needs, once', async () => {
    const asked: string[] = [], f = new HouseFinder(async k => { asked.push(k); return [at('a')]; }); const [a, b] = await Promise.all([f.near(here, rect), f.near(here, rect)]);
    expect(a).toHaveLength(1); expect(b).toEqual(a); expect(new Set(asked).size).toBe(asked.length); expect(asked).toEqual(tilesOver(here, rect));
    expect(tilesOver(here, { x0: -1300, y0: -1300, x1: 1300, y1: 1300 }).length).toBeLessThanOrEqual(9); await f.near(here, { x0: -10, y0: -10, x1: 10, y1: 10 }); expect(asked).toEqual(tilesOver(here, rect));
  });
  it('in metres from the middle, each house once even if two pieces hold a part of it, and only those whose middle is inside', async () => {
    const f = new HouseFinder(async () => [at('a'), at('a', 0, 0, 0.00005), at('b', 0.001), at('far', 0.05)]), got = await f.near(here, rect);
    expect(got).toHaveLength(2); const w = Math.max(...got[0].map(p => p.x)) - Math.min(...got[0].map(p => p.x)); expect(w).toBeGreaterThan(9); expect(w).toBeLessThan(11.5); expect(got[0].every(p => Math.abs(p.x) < 12 && p.y <= 0.1)).toBe(true);
  });
  it('if they can’t be had there are none: no error, no long wait, and no more asking for a while', async () => {
    let asked = 0, now = 0; const f = new HouseFinder(() => { asked++; return later(5); }, { waitMs: 60, now: () => now }); expect(await f.near(here, rect)).toEqual([]); const n = asked;
    expect(await f.near(here, rect)).toEqual([]); expect(asked).toBe(n); now += 120_000; await f.near(here, rect); expect(asked).toBeGreaterThan(n);
    const t = Date.now(), slow = new HouseFinder(() => new Promise<never>(() => {}), { waitMs: 50 }); expect(await slow.near(here, rect)).toEqual([]); expect(Date.now() - t).toBeLessThan(1000);
  });
});
