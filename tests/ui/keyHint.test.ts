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
  it('the solo fighting games name Space to fire, Z for the dash and C for the skill', () => {
    for (const kind of ['fight', 'breakthrough', 'survival'] as const) for (const view of ['map', 'follow'] as const) {
      expect(keyHint(kind, view), `${kind} ${view}`).toContain('Space to fire');
      expect(keyHint(kind, view), `${kind} ${view}`).toContain('Z = dash · C = skill');
    }
  });
  it('matches with friends have neither, so their hints don’t name them', () => {
    for (const h of [STRINGS.fightHint, STRINGS.fightFollowHint, STRINGS.mpAttackHint]) expect(h).not.toContain('Z = dash');
  });
  it('deliveries keep the beep hint', () => {
    expect(keyHint('classic', 'map')).toBe(STRINGS.honkHint);
    expect(keyHint('pup', 'follow')).toBe(STRINGS.followHint);
  });
});
