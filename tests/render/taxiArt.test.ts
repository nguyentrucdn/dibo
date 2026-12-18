import { describe, it, expect } from 'vitest';
import { TAXI_SVG, RIDER_SVG, riderTexture } from '../../src/render/taxiArt';
import { svgDataUri } from '../../src/render/tankArt';
import type { RiderKind } from '../../src/game/quests/types';

const kinds: RiderKind[] = ['hurry', 'carsick', 'party'];

describe('taxi art', () => {
  it('the taxi and every rider face are ASCII SVGs that round-trip through a data URI', () => {
    for (const s of [TAXI_SVG, ...kinds.map(k => RIDER_SVG[k])]) {
      expect(s).toMatch(/^<svg [^>]*viewBox=/);
      expect(/^[\x20-\x7e]*$/.test(s)).toBe(true);
      expect(atob(svgDataUri(s).split(',')[1])).toBe(s);
    }
  });
  it('one face per rider kind, each with its own texture key', () => {
    expect(Object.keys(RIDER_SVG).sort()).toEqual([...kinds].sort());
    expect(new Set(kinds.map(riderTexture)).size).toBe(3);
  });
});
