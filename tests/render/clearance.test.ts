import { describe, it, expect } from 'vitest';
import { NUDGE_M, nudge } from '../../src/render/sky/street/clearance';
describe('a vehicle is drawn out of the wall', () => {
  it('stays put where there is room', () => expect(nudge({ x: 0, y: 0 }, 1, () => false)).toEqual({ x: 0, y: 0 }));
  it('nose in a wall: back; side in a wall: the other way; never far, never into another house', () => {
    const nose = nudge({ x: 0, y: 0 }, 0, p => p.x > 1); expect(nose.x).toBeLessThan(-1.5); expect(Math.abs(nose.y)).toBeLessThan(0.01);
    const side = nudge({ x: 0, y: 0 }, 0, p => p.y > 0.5); expect(side.y).toBeLessThan(-0.5); expect(Math.hypot(side.x, side.y)).toBeLessThanOrEqual(NUDGE_M);
    const tight = nudge({ x: 0, y: 0 }, 0, p => p.x > 1 || p.x < -0.4); expect(tight.x).toBeGreaterThanOrEqual(-0.4);
    expect(nudge({ x: 0, y: 0 }, 0, p => Math.abs(p.y) > 1)).toEqual({ x: 0, y: 0 });
  });
});
