import { describe, it, expect } from 'vitest';
import { SCOOTER_SVG } from '../../src/render/scooterArt';
import { svgDataUri } from '../../src/render/tankArt';

describe('scooter art', () => {
  it('is an ASCII 128×128 SVG that round-trips through a data URI', () => {
    expect(SCOOTER_SVG).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/);
    expect(/^[\x20-\x7e]*$/.test(SCOOTER_SVG)).toBe(true);
    expect(atob(svgDataUri(SCOOTER_SVG).split(',')[1])).toBe(SCOOTER_SVG);
  });
});
