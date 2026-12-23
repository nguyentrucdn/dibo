import { describe, it, expect } from 'vitest';
import { buttonSpots } from '../../src/input/buttonSpots';

const SCREENS = [[390, 844], [360, 640], [844, 390], [1280, 800]] as const;

describe('where the round buttons sit', () => {
  it('never overlap each other, and stay on screen', () => {
    for (const [W, H] of SCREENS) {
      const all = Object.entries(buttonSpots(W, H));
      all.forEach(([a, p], i) => {
        expect(p.x - p.r, `${a} ${W}×${H}`).toBeGreaterThanOrEqual(0); expect(p.x + p.r).toBeLessThanOrEqual(W);
        expect(p.y - p.r).toBeGreaterThanOrEqual(0); expect(p.y + p.r).toBeLessThanOrEqual(H);
        for (const [b, q] of all.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y), `${a}–${b} ${W}×${H}`).toBeGreaterThanOrEqual(p.r + q.r);
      });
    }
  });
  it('on phones they clear the street name along the bottom and the radar on the left', () => {
    for (const [W, H] of SCREENS.slice(0, 3)) for (const p of [buttonSpots(W, H).dash, buttonSpots(W, H).skill]) {
      expect(p.y + p.r).toBeLessThanOrEqual(H - 57);
      expect(p.x - p.r).toBeGreaterThan(108);
    }
  });
  it('dash is 88 px left of FIRE and the skill 88 px above; FIRE and SPECIAL stay where they were', () => {
    expect(buttonSpots(390, 844)).toEqual({
      fire: { x: 330, y: 754, r: 34 }, special: { x: 268, y: 692, r: 28 }, dash: { x: 242, y: 754, r: 26 }, skill: { x: 330, y: 666, r: 26 },
    });
  });
});
