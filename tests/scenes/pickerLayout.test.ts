import { describe, it, expect } from 'vitest';
import { pickerLayout } from '../../src/scenes/pickerLayout';

describe('quest picker layout', () => {
  it('eight cards and the Back link fit even a short phone browser (560 px), cards stay tappable', () => {
    for (const H of [560, 640, 740, 900]) {
      const { cardH, gap, top, headerH } = pickerLayout(H, 8);
      expect(cardH, `H=${H}`).toBeGreaterThanOrEqual(44); expect(cardH).toBeLessThanOrEqual(96);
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
  it('with room to spare (a short list, a tall screen) cards grow, up to 96 px, the big header and 12 px gaps', () => {
    expect(pickerLayout(1100, 8)).toMatchObject({ cardH: 96, gap: 12, compact: false, headerH: 82, blurbLines: 3 });
    expect(pickerLayout(760, 3)).toMatchObject({ cardH: 96, blurbLines: 3 });
  });
  it('a blurb always fits inside its card (title, then lines of ~16 px)', () => {
    for (const H of [480, 560, 640, 760, 900, 1100]) for (const n of [2, 3, 5, 8]) {
      const { cardH, compact, blurbLines } = pickerLayout(H, n);
      const blurbTop = compact ? 23 : 40, line = compact ? 13 : 16;
      expect(blurbTop + blurbLines * line, `H=${H} n=${n}`).toBeLessThanOrEqual(cardH + 2);
    }
  });
});
