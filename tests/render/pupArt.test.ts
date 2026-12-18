import { describe, it, expect } from 'vitest';
import { PUP_SVG, pupPose } from '../../src/render/pupArt';
import { svgDataUri } from '../../src/render/tankArt';
import type { PupMode } from '../../src/game/quests/types';

const modes: PupMode[] = ['wander', 'sniff', 'flee', 'tired'];
/** How many hops (the pup leaves the ground and lands again) in `secs`. */
const hops = (mode: PupMode, secs: number) => {
  let n = 0, up = false;
  for (let t = 0; t < secs; t += 1 / 1000) {
    const dy = pupPose(mode, t).dy;
    if (dy < -0.1) up = true;
    else if (up && dy > -0.03) { n++; up = false; }
  }
  return n;
};

describe('pup art', () => {
  it('is an ASCII SVG that round-trips through a data URI', () => {
    expect(PUP_SVG).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/);
    expect(/^[\x20-\x7e]*$/.test(PUP_SVG)).toBe(true);
    expect(atob(svgDataUri(PUP_SVG).split(',')[1])).toBe(PUP_SVG);
  });
  it('poses stay gentle in every mood', () => {
    for (const m of modes) for (let t = 0; t < 3; t += 0.05) {
      const p = pupPose(m, t);
      expect(Math.abs(p.sx - 1)).toBeLessThanOrEqual(0.1); expect(Math.abs(p.sy - 1)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(p.dy)).toBeLessThanOrEqual(0.8); expect(Math.abs(p.rot)).toBeLessThanOrEqual(0.15);
    }
  });
  it('a fleeing pup bounds along faster than a wandering one; a sniffing one stays on the ground', () => {
    expect(hops('flee', 2)).toBeGreaterThan(hops('wander', 2));
    expect(hops('wander', 2)).toBeGreaterThan(0);
    expect(hops('sniff', 2)).toBe(0);
  });
});

import { PUP_SIZE_M, pupScale } from '../../src/render/pupArt';
describe('pup size', () => {
  it('is drawn about scooter-sized (9 m), whatever resolution its texture is rasterised at', () => {
    expect(PUP_SIZE_M).toBe(9);
    for (const px of [128, 256, 512]) expect(pupScale(px) * px).toBeCloseTo(9);
  });
});
