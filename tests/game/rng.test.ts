import { describe, it, expect } from 'vitest';
import { createRng, pick } from '../../src/game/rng';

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42), b = createRng(42);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });
  it('returns values in [0,1)', () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) { const v = r(); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  it('pick throws on empty list', () => {
    expect(() => pick(createRng(1), [])).toThrow();
  });
});
