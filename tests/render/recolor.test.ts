import { describe, it, expect } from 'vitest';
import type { Skin } from '../../src/game/looks';
import { MONSTERS } from '../../src/game/battle/battle';
import type { MonsterKind } from '../../src/game/quests/types';
import { MONSTER_SVG, monsterColor, monsterSkin, monsterTexture } from '../../src/render/monsterArt';
import { paintMachine, shiftHue } from '../../src/render/recolor';
import { SHOOTER_ART } from '../../src/render/shooterArt';

const SKINS: Skin[] = [0, 1, 2, 'gold'];
describe('recoloured art', () => {
  it('turns the colours and leaves black, white and grey alone', () => {
    expect(shiftHue('#ff0000', 120)).toBe('#00ff00'); expect(shiftHue('#ff0000', 0)).toBe('#ff0000');
    for (const c of ['#ffffff', '#1d1d1d', '#808080']) expect(shiftHue(c, 90)).toBe(c);
  });
  it('every monster but the King has three different skins and a golden one, all sound SVG', () => {
    for (const k of Object.keys(MONSTERS) as MonsterKind[]) {
      const all = SKINS.map(s => monsterSkin(k, s));
      expect(all[0]).toBe(MONSTER_SVG[k]);
      expect(new Set(all).size, k).toBe(k === 'king' ? 1 : 4);
      for (const s of all) { expect(s.length).toBe(MONSTER_SVG[k].length); expect(/^[\x20-\x7e]*$/.test(s)).toBe(true); }
      expect(new Set(SKINS.map(s => monsterTexture(k, s))).size).toBe(k === 'king' ? 1 : 4);
    }
    expect(monsterTexture('slime')).toBe('monster-slime'); expect(monsterColor('slime', 0)).toBe(0x7cb342); expect(monsterColor('slime', 1)).not.toBe(0x7cb342);
  });
  it('machines: three paints; bright signal colours stay', () => {
    for (const { base } of Object.values(SHOOTER_ART)) expect(new Set([0, 1, 2].map(p => paintMachine(base, p))).size).toBe(3);
    for (const p of [0, 1, 2]) expect(paintMachine('#ff1744 #ffc400', p)).toBe('#ff1744 #ffc400');
  });
});
