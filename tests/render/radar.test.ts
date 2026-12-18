import { describe, it, expect } from 'vitest';
import { radarBlip } from '../../src/render/radar';

describe('radar', () => {
  const R = 50, RANGE = 300;
  it('the player is the centre; a monster 150 m east sits halfway to the right edge (north-up)', () => {
    const b = radarBlip({ x: 150, y: 0 }, { x: 0, y: 0 }, 0, RANGE, R);
    expect(b.x).toBeCloseTo(25); expect(b.y).toBeCloseTo(0); expect(b.clamped).toBe(false);
  });
  it('things out of range sit on the rim, pointing their way', () => {
    const b = radarBlip({ x: 0, y: -900 }, { x: 0, y: 0 }, 0, RANGE, R);
    expect(b.x).toBeCloseTo(0); expect(b.y).toBeCloseTo(-R); expect(b.clamped).toBe(true);
  });
  it('turns with the map in follow view (same rotation as the camera)', () => {
    // Heading east, the follow camera rotates by −90°: something ahead (east) shows straight up.
    const b = radarBlip({ x: 100, y: 0 }, { x: 0, y: 0 }, -Math.PI / 2, RANGE, R);
    expect(b.x).toBeCloseTo(0); expect(b.y).toBeLessThan(0);
  });
});
