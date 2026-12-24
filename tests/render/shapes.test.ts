import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { loft, wing } from '../../src/render/sky/shapes';

/** Volume enclosed: positive when every face looks out. */
const volume = (g: THREE.BufferGeometry) => { const p = g.attributes.position, v = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i); let s = 0; for (let i = 0; i < p.count; i += 3) s += v(i).dot(v(i + 1).cross(v(i + 2))) / 6; return s; };

describe('the aircraft’s shapes', () => {
  it('a body’s skin faces out, and holds about what its ribs say', () => {
    const g = loft([{ x: 0, w: 1, h: 1 }, { x: 4, w: 1, h: 1 }], () => 0xffffff, 40);
    expect(volume(g)).toBeGreaterThan(Math.PI * 4 * 0.97); expect(volume(g)).toBeLessThan(Math.PI * 4);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
  });
  it('wings face out on both sides, the same size left and right', () => {
    const [l, r] = [-1, 1].map(s => volume(wing(0xffffff, { le: 2, te: -2, z: s, t: 0.4 }, { le: -1, te: -2, z: s * 5, t: 0.1 })));
    expect(l).toBeGreaterThan(0.5); expect(r).toBeCloseTo(l, 9);
  });
});
