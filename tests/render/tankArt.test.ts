import { describe, it, expect } from 'vitest';
import { BARREL_SVG, HULL_SVG, TURRET_SVG, TANK_MUZZLE_UNITS, barrelOffsets, recoilAt, RECOIL_SEC, RECOIL_UNITS, VEHICLE_SCALE, PX_PER_UNIT, svgDataUri } from '../../src/render/tankArt';
import { HULL } from '../../src/game/hull';
import { MAX_WEAPON, MUZZLE_M, SHOTS_AT } from '../../src/game/quests/fight';

describe('tank art', () => {
  it('shots leave just past the drawn barrel, never from inside it', () => {
    const ahead = MUZZLE_M - TANK_MUZZLE_UNITS * VEHICLE_SCALE; expect(ahead).toBeGreaterThanOrEqual(0); expect(ahead).toBeLessThan(1.6);
  });
  it('vehicles are drawn smaller than they were, but what can be hit still lies inside the drawing', () => {
    const long = (120 / PX_PER_UNIT) * VEHICLE_SCALE; expect(long).toBeLessThan(10.5); expect(long).toBeGreaterThan(2 * (HULL.halfLen + HULL.r) + 1);
  });
  it('one barrel per goo blob at every blaster level, evenly spread', () => {
    for (let lv = 1; lv <= MAX_WEAPON; lv++) {
      const o = barrelOffsets(SHOTS_AT[lv]);
      expect(o).toHaveLength(SHOTS_AT[lv]);
      expect(o.reduce((a, b) => a + b, 0)).toBeCloseTo(0);
    }
  });
  it('the barrel kicks back on firing and is home again after RECOIL_SEC', () => {
    expect(recoilAt(0)).toBe(RECOIL_UNITS);
    expect(recoilAt(RECOIL_SEC / 2)).toBeCloseTo(RECOIL_UNITS / 2);
    expect(recoilAt(RECOIL_SEC)).toBe(0);
  });
  it('the layers are ASCII SVGs that round-trip through a data URI', () => {
    for (const s of [HULL_SVG, TURRET_SVG, BARREL_SVG]) {
      expect(s).toMatch(/^<svg [^>]*viewBox=/);
      expect(/^[\x20-\x7e]*$/.test(s)).toBe(true);
      expect(atob(svgDataUri(s).split(',')[1])).toBe(s);
    }
  });
});
