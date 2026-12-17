import { describe, it, expect } from 'vitest';
import { makeProjection } from '../../src/map/project';

describe('makeProjection', () => {
  const p = makeProjection({ lat: 21, lon: 105 });
  it('maps center to origin', () => {
    const v = p.toLocal(21, 105);
    expect(v.x).toBeCloseTo(0); expect(v.y).toBeCloseTo(0);
  });
  it('north is negative y (~110.5 m per 0.001°)', () => {
    expect(p.toLocal(21.001, 105).y).toBeCloseTo(-110.54, 0);
  });
  it('east is positive x, scaled by cos(lat)', () => {
    expect(Math.abs(p.toLocal(21, 105.001).x - 103.93)).toBeLessThan(0.5);
  });
});
