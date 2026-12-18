import { describe, it, expect } from 'vitest';
import { followRotation, smoothAngle, uprightAngle, worldToScreen, rotateVec } from '../../src/render/view';

describe('follow view maths', () => {
  it('the heading always points up the screen', () => {
    for (const h of [0, 1, -2, Math.PI]) {
      const r = followRotation(h);
      // A point ahead of the scooter lands straight above it on screen.
      const s = worldToScreen({ x: Math.cos(h) * 10, y: Math.sin(h) * 10 }, { x: 0, y: 0 }, r, 2, 400, 300);
      expect(s.x).toBeCloseTo(200); expect(s.y).toBeCloseTo(300 / 2 - 20);
    }
  });
  it('with no rotation it is the plain zoomed offset from the camera centre', () => {
    expect(worldToScreen({ x: 15, y: 5 }, { x: 10, y: 0 }, 0, 3, 400, 300)).toEqual({ x: 215, y: 165 });
  });
  it('smoothAngle takes the short way round', () => {
    const a = smoothAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(Math.abs(Math.abs(a) - Math.PI)).toBeLessThan(0.01);
  });
  it('smoothAngle reaches the target with k = 1', () => expect(smoothAngle(0.2, 1.3, 1)).toBeCloseTo(1.3));
  it('labels stay readable on screen', () => {
    for (const base of [0, 1, -1.2]) for (const cam of [0, 2.5, -2.9, 1.6]) {
      const onScreen = Math.atan2(Math.sin(uprightAngle(base, cam) + cam), Math.cos(uprightAngle(base, cam) + cam));
      expect(Math.abs(onScreen)).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
      // Still along the street (same line, maybe flipped).
      expect(Math.abs(Math.sin(uprightAngle(base, cam) - base))).toBeLessThan(1e-9);
    }
  });
  it('rotateVec turns a screen vector into the world', () => {
    const v = rotateVec({ x: 0, y: -1 }, Math.PI / 2);
    expect(v.x).toBeCloseTo(1); expect(v.y).toBeCloseTo(0);
  });
});
