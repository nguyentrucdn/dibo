import { describe, it, expect } from 'vitest';
import { ARROW_R, ARROW_TIP, labelAt } from '../../src/ui/arrowLabel';

/** How far the label's box is from the arrow, whose points all lie within ARROW_TIP of its middle. */
const gap = (at: { x: number; y: number }, w: number, h: number, c: { x: number; y: number }, angle: number) => {
  const ax = c.x + Math.cos(angle) * ARROW_R, ay = c.y + Math.sin(angle) * ARROW_R;
  return Math.hypot(Math.max(0, Math.abs(at.x - ax) - w / 2), Math.max(0, Math.abs(at.y - ay) - h / 2));
};
describe('the distance beside a goal arrow', () => {
  const angles = Array.from({ length: 72 }, (_, i) => (i / 72) * 2 * Math.PI);
  it('never covers the arrow, whichever way it points, and stays close to it', () => {
    const c = { x: 450, y: 350 };
    for (const w of [50, 90, 160]) {
      const gaps = angles.map(a => gap(labelAt(c, a, w, 18, 900), w, 18, c, a));
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(ARROW_TIP); expect(Math.max(...gaps)).toBeLessThan(ARROW_TIP + 6);
    }
  });
  it('on a phone a long name stays on the screen, still clear of the arrow', () => {
    const c = { x: 195, y: 420 }, w = 170, at = angles.map(a => labelAt(c, a, w, 18, 390));
    expect(Math.min(...at.map(p => p.x - w / 2))).toBeGreaterThanOrEqual(0); expect(Math.max(...at.map(p => p.x + w / 2))).toBeLessThanOrEqual(390);
    expect(Math.min(...at.map((p, i) => gap(p, w, 18, c, angles[i])))).toBeGreaterThanOrEqual(ARROW_TIP);
  });
  it('pushed out, it moves further from the scooter', () => {
    const c = { x: 450, y: 350 }; expect(labelAt(c, 0, 80, 18, 900, 18).x).toBeCloseTo(labelAt(c, 0, 80, 18, 900).x + 18);
  });
});
