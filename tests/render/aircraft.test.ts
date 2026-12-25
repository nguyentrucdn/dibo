import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SKY_RIDES } from '../../src/game/arsenal';
import { SIZE, artOf } from '../../src/render/sky/aircraft';

const looks = SKY_RIDES.flat().flatMap(t => (t ? [t.look!] : []));
const box = (look: (typeof looks)[number]) => {
  const all = new THREE.Box3();
  for (const p of artOf(look).parts) {
    if (p.m === 'flame' || p.m === 'blur') continue;
    const o = new THREE.Mesh(p.g); if (p.at) o.position.set(...p.at); if (p.turn) o.rotation.set(...p.turn);
    all.expandByObject(o, true);
  }
  return all.getSize(new THREE.Vector3()).multiplyScalar(SIZE);
};

describe('the aircraft of Flight Survival', () => {
  it('has a different look for each ride', () => { expect(new Set(looks).size).toBe(7); });
  it.each(looks)('%s is whole, and about as big as what can be hit', look => {
    for (const p of artOf(look).parts) expect([...p.g.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    const s = box(look);
    expect(s.x).toBeGreaterThan(4.5); expect(s.x).toBeLessThan(9.5);
    expect(s.z).toBeGreaterThan(3); expect(s.z).toBeLessThan(9.5);
    expect(artOf(look).engines.length).toBeGreaterThan(0);
  });
});
