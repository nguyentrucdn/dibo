import { describe, it, expect } from 'vitest';
import { BURST } from '../../src/render/fight/monsterFx';
import { MONSTERS } from '../../src/game/battle/battle';

describe('monster bursts', () => {
  it('every kind has its own colour and style', () => {
    expect(Object.keys(BURST).sort()).toEqual(Object.keys(MONSTERS).sort());
    expect(BURST.king.style).toBe('royal'); expect(BURST.brute.style).toBe('rocks');
  });
});
