import { describe, it, expect } from 'vitest';
import { MONSTER_SVG, monsterDataUri, monsterPose, monsterTexture } from '../../src/render/monsterArt';
import { MONSTERS } from '../../src/game/quests/fight';
import type { MonsterKind } from '../../src/game/quests/types';

const kinds = Object.keys(MONSTERS) as MonsterKind[];

describe('monster art', () => {
  it('every monster kind has its own 128×128 SVG with a unique texture key', () => {
    for (const k of kinds) {
      expect(MONSTER_SVG[k]).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/);
      expect(MONSTER_SVG[k].endsWith('</svg>')).toBe(true);
    }
    expect(new Set(kinds.map(k => monsterTexture(k))).size).toBe(kinds.length);
  });
  it('the art is plain ASCII with balanced tags, so it encodes as a data URI', () => {
    for (const k of kinds) {
      expect(/^[\x20-\x7e]*$/.test(MONSTER_SVG[k])).toBe(true);
      const open = (MONSTER_SVG[k].match(/<[a-zA-Z][^>]*[^/]>/g) ?? []).length;
      const close = (MONSTER_SVG[k].match(/<\/[a-zA-Z]+>/g) ?? []).length;
      expect(open, k).toBe(close);
      expect(atob(monsterDataUri(k).split(',')[1])).toBe(MONSTER_SVG[k]);
    }
  });
  it('idle poses stay gentle: small squash, bob and sway', () => {
    for (const k of kinds) for (let t = 0; t < 3; t += 0.05) {
      const p = monsterPose(k, t, 1.3);
      expect(Math.abs(p.sx - 1)).toBeLessThanOrEqual(0.1); expect(Math.abs(p.sy - 1)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(p.dy)).toBeLessThanOrEqual(0.6); expect(Math.abs(p.rot)).toBeLessThanOrEqual(0.1);
      expect(p.alpha).toBeGreaterThan(0.8);
    }
  });
});
