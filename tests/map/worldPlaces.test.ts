import { describe, it, expect } from 'vitest';
import { WORLD_PLACES } from '../../src/map/worldPlaces';

describe('Breakthrough’s cities around the world', () => {
  it('a world list of real places with unique ids and sane coordinates', () => {
    expect(WORLD_PLACES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(WORLD_PLACES.map(p => p.id)).size).toBe(WORLD_PLACES.length);
    for (const p of WORLD_PLACES) {
      expect(p.id).toMatch(/^w-[a-z0-9-]+$/);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(70); expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
    }
    // Every continent with towns: the list spans the globe.
    expect(WORLD_PLACES.some(p => p.lat < -10)).toBe(true);
    expect(WORLD_PLACES.some(p => p.lon < -40)).toBe(true);
    expect(WORLD_PLACES.some(p => p.lon > 100)).toBe(true);
  });
});
