import { describe, it, expect } from 'vitest';
import { loadSettings, writeSettings } from '../../src/game/save';
import { battlesIn3d, gaveUp3d, in3d, matchLook, setBattles3d, useList } from '../../src/scenes/look3d';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } } as unknown as Storage; };
describe('battles in 2D or 3D', () => {
  it('3D until you choose 2D; the choice is kept and nothing else is lost', () => {
    const s = store(); writeSettings(s, { view: 'follow', quest: 'survival', name: 'An', sound: false }); expect(battlesIn3d(s)).toBe(true);
    setBattles3d(s, false); expect(battlesIn3d(s)).toBe(false); expect(loadSettings(s)).toMatchObject({ view: 'follow', quest: 'survival', name: 'An', sound: false, flatBattles: true });
    writeSettings(s, { ...loadSettings(s), quest: 'fight' }); expect(battlesIn3d(s)).toBe(false); setBattles3d(s, true); expect(battlesIn3d(s)).toBe(true); expect(loadSettings(s).flatBattles).toBeUndefined();
  });
  it('it goes for the battles only', () => {
    for (const k of ['fight', 'survival', 'breakthrough', 'raid'] as const) { expect(in3d(k, { flatBattles: true })).toBe(false); expect(in3d(k, {})).toBe(true); }
    for (const k of ['classic', 'taxi', 'race', 'pup'] as const) expect(in3d(k, { flatBattles: true })).toBe(true);
    expect(in3d('sky', {})).toBe(false);   // (it has a screen of its own)
  });
  it('picking from Battle or Battle 2D sets it; other lists and Flight Survival leave it alone', () => {
    const s = store(); useList(s, 'battle2d', 'survival'); expect(battlesIn3d(s)).toBe(false);
    useList(s, 'deliveries', 'taxi'); useList(s, 'battle', 'sky'); expect(battlesIn3d(s)).toBe(false);
    useList(s, 'battle', 'raid'); expect(battlesIn3d(s)).toBe(true);
    gaveUp3d(); useList(s, 'battle', 'raid'); expect(battlesIn3d(s)).toBe(false);   // too slow: not tried again on every pick
    useList(s, 'battle2d', 'raid'); useList(s, 'battle', 'raid'); expect(battlesIn3d(s)).toBe(true);
  });
  it('with friends: as the game was made, unless you choose for yourself; your own battles are left alone', () => {
    const solo2d = { flatBattles: true } as const;
    expect(in3d('fight', matchLook(false, solo2d))).toBe(true); expect(in3d('fight', matchLook(true, {}))).toBe(false);
    expect(in3d('raid', matchLook(undefined, solo2d))).toBe(false); expect(in3d('raid', matchLook(undefined, {}))).toBe(true);   // (no match: your own setting)
  });
  it('a device that was too slow stays in 2D, until you ask for 3D again', () => { const s = store(); gaveUp3d(); expect(battlesIn3d(s)).toBe(false); expect(in3d('taxi', {})).toBe(false); setBattles3d(s, true); expect(battlesIn3d(s)).toBe(true); expect(in3d('taxi', {})).toBe(true); });
});
