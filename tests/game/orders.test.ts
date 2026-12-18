import { describe, it, expect } from 'vitest';
import { createOrder } from '../../src/game/orders';
import { createRng } from '../../src/game/rng';
import { loadFixtureMap } from '../fixtures';
import type { MapData, Poi } from '../../src/map/types';

const map = loadFixtureMap();
const d = (a: Poi, b: Poi) => Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);

describe('createOrder', () => {
  it('picks distinct pickup/dropoff ≥ 300 m apart with a 90–300 s limit', () => {
    for (let s = 0; s < 100; s++) {
      const o = createOrder(map, createRng(s));
      expect(o.pickup.id).not.toBe(o.dropoff.id);
      expect(d(o.pickup, o.dropoff)).toBeGreaterThanOrEqual(300);
      expect(['shop', 'food', 'market']).toContain(o.pickup.kind);
      expect(o.timeLimitSec).toBeGreaterThanOrEqual(90);
      expect(o.timeLimitSec).toBeLessThanOrEqual(300);
    }
  });
  it('time limit = clamp(round(dist/4 + 40), 90, 300)', () => {
    const o = createOrder(map, createRng(3));
    const expected = Math.min(300, Math.max(90, Math.round(d(o.pickup, o.dropoff) / 4 + 40)));
    expect(o.timeLimitSec).toBe(expected);
  });
  it('throws with fewer than 2 POIs', () => {
    expect(() => createOrder({ ...map, pois: map.pois.slice(0, 1) }, createRng(1))).toThrow('not enough POIs');
  });
  it('throws when all POIs are within 100 m', () => {
    const near: MapData = { ...map, pois: map.pois.map((p, i) => ({ ...p, pos: { x: i * 10, y: 0 } })) };
    expect(() => createOrder(near, createRng(1))).toThrow('not enough POIs');
  });
  it('featured POIs (with fact cards) are the dropoff in roughly a quarter of runs', () => {
    const featured = new Set(['n63']); // Temple D
    const crowded: MapData = { ...map, pois: [...map.pois, ...Array.from({ length: 40 }, (_, i) => ({ id: `x${i}`, name: `X${i}`, kind: 'other' as const, pos: { x: 2000 + i * 50, y: 0 }, tags: {} }))] };
    let hits = 0;
    for (let s = 0; s < 400; s++) if (createOrder(crowded, createRng(s), () => true, featured).dropoff.id === 'n63') hits++;
    expect(hits / 400).toBeGreaterThan(0.15);
    expect(hits / 400).toBeLessThan(0.45);
  });
  it('only uses reachable POIs', () => {
    for (let s = 0; s < 50; s++) {
      const o = createOrder(map, createRng(s), p => p.name !== 'Temple D');
      expect(o.dropoff.name).not.toBe('Temple D');
    }
  });
});
