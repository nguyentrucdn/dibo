import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ENEMY, type EnemyKind } from '../../src/game/enemies';
import { newArsenal, TIERS } from '../../src/game/arsenal';
import { VEHICLE_IDS } from '../../src/game/vehicles';
import { machineShape } from '../../src/render/sky/street/machines';
import { DEF, RIDES, Ride3D, RIDE_K, barrels, muzzleOf, rideOf } from '../../src/render/sky/street/rides';

const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; }, sound = (g: THREE.BufferGeometry, k: string) => { for (const a of ['position', 'normal', 'color']) expect([...g.attributes[a].array].every(Number.isFinite), `${k} ${a}`).toBe(true); };
describe('war machines at street level', () => {
  it('every kind of enemy has its own, whole, and stands on the ground (or flies over it)', () => {
    for (const k of Object.keys(ENEMY) as EnemyKind[]) {
      const m = machineShape(k); for (const g of [m.body, m.top, ...(m.extra ?? [])]) if (g) sound(g, k);
      const b = box(m.body), s = b.getSize(new THREE.Vector3()); if (m.air) expect(m.air + b.min.y, k).toBeGreaterThan(5); else { expect(b.min.y, k).toBeGreaterThan(-6); expect(b.min.y, k).toBeLessThan(2.4); }
      expect(Math.max(s.x, s.z), k).toBeGreaterThan(5.5); expect(Math.max(s.x, s.z), k).toBeLessThan(38);
    }
  });
});
describe('what you drive in a battle', () => {
  it('every vehicle and every step of the ladder has one, no bigger beside the traffic than it is in life', () => {
    // (Metres: the traffic's cars are 3.9 to 4.5 long; a scooter is as big as everybody else's.)
    const longest: Record<string, number> = { sports: 4.8, taxi: 4.8, ambulance: 5.4, icecream: 5.4, truck: 5.4, tank: 6.4, ifv: 5.6, mbt: 7, hoverbike: 3.8, mech: 4.2, hovertank: 5.6 };
    expect(RIDE_K.scooter).toBe(1);
    for (const k of VEHICLE_IDS) expect(RIDES).toContain(k);
    for (const k of RIDES) {
      sound(DEF[k].body(), k); const r = new Ride3D(); r.show(k); r.pose({ t: 1, rolled: 3, gun: 4, kick: 0.5 }); r.root.updateMatrixWorld(true); const s = new THREE.Box3().setFromObject(r.root, true);
      if (k === 'scooter') continue;   // (only its guns)
      const len = s.max.x - s.min.x; expect(len, k).toBeGreaterThan(longest[k] * 0.7); expect(len, k).toBeLessThan(longest[k]); expect(s.max.y, k).toBeLessThan(5.6); expect(s.min.y, k).toBeGreaterThan(-0.3); expect(s.min.y, k).toBeLessThan(1.1); expect(muzzleOf(k)[1], k).toBeGreaterThan(0.8);
    }
  });
  it('the ladder: scooter, car, IFV, tank, and the sci-fi ones instead', () => {
    const a = newArsenal(1); expect(TIERS.slice(0, 4).map((_, tier) => rideOf({ ...a, tier }))).toEqual(['scooter', 'sports', 'ifv', 'mbt']);
    expect([1, 2, 3].map(tier => rideOf({ ...a, tier, scifi: [false, true, true, true] }))).toEqual(['hoverbike', 'mech', 'hovertank']);
  });
  it('as many barrels as shots', () => { expect([1, 2, 3, 4].map(l => barrels(l, 0.4).length)).toEqual([1, 1, 2, 3]); });
});
