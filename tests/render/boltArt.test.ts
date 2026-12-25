import { describe, it, expect } from 'vitest';
import { BOLT, boltShape } from '../../src/render/fight/boltArt';

const rgb = (c: number) => [c >> 16, (c >> 8) & 255, c & 255];
describe('your gun’s bolts', () => {
  it('are ruby red: not the orange of the shooters’ bolts, nor the purple of plasma', () => {
    for (const c of [BOLT.edge, BOLT.body, BOLT.light, BOLT.tail]) { const [r, g, b] = rgb(c); expect(r).toBeGreaterThan(g * 1.4); expect(r).toBeGreaterThan(b * 1.3); expect(b).toBeGreaterThanOrEqual(g); }
  });
  it('are comets: a pointed tip, and a tail that gets thinner and fainter to nothing', () => {
    for (const lv of [1, 2, 3, 4]) {
      const { tip, r, tail } = boltShape(lv); expect(tip).toBeGreaterThan(r * 1.4); expect(tail.length).toBeGreaterThan(3);
      tail.forEach((s, i) => { expect(s.to).toBeGreaterThan(s.from); if (i) { expect(s.from).toBeCloseTo(tail[i - 1].to); expect(s.w).toBeLessThan(tail[i - 1].w); expect(s.alpha).toBeLessThan(tail[i - 1].alpha); } });
      expect(tail[tail.length - 1].alpha).toBeLessThan(0.2);
    }
  });
  it('look stronger at each level of the gun', () => {
    const len = (lv: number) => { const { tail } = boltShape(lv); return tail[tail.length - 1].to; };
    for (const lv of [2, 3, 4]) { expect(len(lv)).toBeGreaterThan(len(lv - 1)); expect(boltShape(lv).sparks).toBeGreaterThanOrEqual(boltShape(lv - 1).sparks); expect(boltShape(lv).r).toBeGreaterThanOrEqual(boltShape(lv - 1).r); }
    expect(boltShape(9)).toEqual(boltShape(4)); expect(boltShape(0)).toEqual(boltShape(1));
  });
});
