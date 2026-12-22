import { describe, it, expect } from 'vitest';
import { keyHint } from '../../src/ui/keyHint';
import { STRINGS } from '../../src/strings';

describe('keyboard hint', () => {
  it('Survival names Space to fire and X for missiles and bombs, in both views', () => {
    for (const view of ['map', 'follow'] as const) {
      const h = keyHint('survival', view);
      expect(h).toContain('Space to fire');
      expect(h).toContain('X');
      expect(h).not.toContain('beep');
    }
  });
  it('fights and Breakthrough keep the plasma hint; deliveries keep the beep hint', () => {
    expect(keyHint('fight', 'map')).toBe(STRINGS.fightHint);
    expect(keyHint('breakthrough', 'follow')).toBe(STRINGS.fightFollowHint);
    expect(keyHint('classic', 'map')).toBe(STRINGS.honkHint);
    expect(keyHint('pup', 'follow')).toBe(STRINGS.followHint);
  });
});
