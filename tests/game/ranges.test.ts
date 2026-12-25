import { describe, it, expect } from 'vitest';
import { SCIFI_TIERS, SKY_RIDES, SURVIVAL_TIERS, TIERS, newArsenal, pickUp, setTier, stepCombat, type Arsenal } from '../../src/game/arsenal';
import { addEnemy, newField } from '../../src/game/enemies';
import { WEAPON } from '../../src/game/weaponData';
import { stepWeapons, teslaRange } from '../../src/game/weapons';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const map = { center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 600 }, roads: [], areas: [], pois: [] } as unknown as MapData;
const env = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 } as unknown as Parameters<typeof stepCombat>[3];
/** How far one shot of this ride gets. */
const shotAt = (tier: number, scifi = false): number => {
  const a = newArsenal(3), f = newField(1); setTier(a, tier, scifi); let far = 0;
  for (let i = 0; i < 400; i++) { stepCombat(a, f, 1 / 60, env, { pos: { x: 0, y: 0 }, heading: 0, fire: i === 0, special: false, swap: false }); for (const s of a.shots) far = Math.max(far, s.pos.x); }
  return far;
};
describe('how far you shoot', () => {
  it('grows with each step of the ladder, the same for both rides on a step', () => {
    expect(TIERS.map(t => SURVIVAL_TIERS[t].rangeM)).toEqual([55, 60, 65, 75, 80]);
    for (const t of TIERS) if (SCIFI_TIERS[t]) expect(SCIFI_TIERS[t]!.rangeM, t).toBe(SURVIVAL_TIERS[t].rangeM);
    expect(SKY_RIDES.map(s => s.map(r => r!.rangeM))).toEqual([[60], [65, 65], [70, 70], [80, 80]]);
  });
  it('is really how far the shots fly', () => {
    TIERS.slice(0, 4).forEach((t, i) => { const m = shotAt(i); expect(m, t).toBeGreaterThan(SURVIVAL_TIERS[t].rangeM); expect(m, t).toBeLessThan(SURVIVAL_TIERS[t].rangeM + 4); });
    expect(shotAt(3, true)).toBeGreaterThan(75);
  });
  it('the Tesla reaches further than it did, further still on better rides, but never as far as the laser', () => {
    const at = (tier: number) => { const a: Arsenal = newArsenal(3); setTier(a, tier); return teslaRange(a); };
    expect(at(0)).toBeGreaterThan(28); expect(at(3)).toBeGreaterThanOrEqual(at(0) + 10); expect(at(4)).toBeLessThan(WEAPON.laser.rangeM);
    const hit = (tier: number, x: number) => { const a = newArsenal(3), f = newField(1); setTier(a, tier); pickUp(a, 'tesla'); const e = addEnemy(f, 'turret', { x, y: 0 }); e.hp = 99; for (let i = 0; i < 30; i++) stepWeapons(a, f, 1 / 60, env, { pos: { x: 0, y: 0 }, heading: 0, fire: true, special: false, swap: false }); return e.hp < 99; };
    expect(hit(0, 28)).toBe(true); expect(hit(0, 38)).toBe(false); expect(hit(3, 38)).toBe(true);
  });
});
