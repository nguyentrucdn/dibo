import { describe, it, expect } from 'vitest';
import { pickerLayout } from '../../src/scenes/pickerLayout';

describe('quest picker layout', () => {
  it('eight cards and the Back link fit even a short phone browser (560 px), cards stay tappable', () => {
    for (const H of [560, 640, 740, 900]) {
      const { cardH, gap, top, headerH } = pickerLayout(H, 8);
      expect(cardH, `H=${H}`).toBeGreaterThanOrEqual(44); expect(cardH).toBeLessThanOrEqual(72);
      expect(top).toBeGreaterThanOrEqual(headerH);
      expect(top + 8 * (cardH + gap) + 30, `Back link at H=${H}`).toBeLessThanOrEqual(H);
    }
  });
  it('compact cards fit a title and two lines of blurb', () => {
    for (const H of [560, 640]) {
      const { cardH, compact, blurbLines } = pickerLayout(H, 8);
      expect(compact).toBe(true);
      expect(blurbLines).toBe(2);
      expect(4 + 18 + blurbLines * 13).toBeLessThanOrEqual(cardH);
    }
  });
  it('tall screens keep the full 72 px cards, 12 px gaps and the big header', () => {
    expect(pickerLayout(1100, 8)).toMatchObject({ cardH: 72, gap: 12, compact: false, headerH: 82, blurbLines: 3 });
  });
});
