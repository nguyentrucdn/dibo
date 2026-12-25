import { describe, it, expect } from 'vitest';
import { Meetings, TIP_GAP_SEC, TIP_KINDS, nextTip } from '../../src/game/firstMeeting';
import { SETTINGS_KEY, loadSettings, writeSettings } from '../../src/game/save';
import { STRINGS } from '../../src/strings';

const store = (raw?: unknown) => { const m = new Map<string, string>(raw === undefined ? [] : [[SETTINGS_KEY, JSON.stringify(raw)]]); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } } as unknown as Storage; };

describe('the first time you meet an enemy', () => {
  it('the new kinds and the bosses each have a tip; old ones and the Splitter’s small ones have none', () => {
    expect([...TIP_KINDS].sort()).toEqual(['airship', 'beetle', 'boomBug', 'carrier', 'driller', 'fortress', 'helicopter', 'hive', 'hq', 'minelayer', 'mole', 'mothership', 'outpost', 'rammer', 'rocketTruck', 'shieldTower', 'silo', 'splitter', 'walker', 'witch']);
    for (const k of TIP_KINDS) expect(STRINGS.enemyTip[k].length).toBeGreaterThan(10);
    expect(nextTip(['slime', 'turret', 'mini', 'king'], [])).toBeNull();
  });
  it('only ones not met yet', () => {
    expect(nextTip(['slime', 'beetle'], [])).toBe('beetle'); expect(nextTip(['beetle', 'rammer'], ['beetle'])).toBe('rammer'); expect(nextTip(['beetle'], ['beetle'])).toBeNull();
  });
  it('two at once come one after the other, 3 s apart, and each only once', () => {
    const m = new Meetings([]), seen: [number, string][] = [];
    for (let i = 0; i < 200; i++) { const k = m.step(0.1, ['beetle', 'boomBug'], false); if (k) seen.push([i * 0.1, k]); }
    expect(seen.map(s => s[1])).toEqual(['beetle', 'boomBug']); expect(seen[1][0] - seen[0][0]).toBeGreaterThanOrEqual(TIP_GAP_SEC - 0.05); expect(TIP_GAP_SEC).toBe(3);
    expect(m.met).toEqual(['beetle', 'boomBug']); expect(new Meetings(m.met).step(9, ['beetle'], false)).toBeNull();
  });
  it('waits while another banner is up', () => {
    const m = new Meetings([]); expect(m.step(1, ['beetle'], true)).toBeNull(); expect(m.met).toEqual([]); expect(m.step(1, ['beetle'], false)).toBe('beetle');
  });
  it('is remembered; a damaged list loads as empty and keeps your other settings', () => {
    const s = store(); writeSettings(s, { ...loadSettings(s), met: ['beetle'] }); expect(loadSettings(s).met).toEqual(['beetle']);
    for (const met of ['beetle', 7, { a: 1 }, null]) { const l = loadSettings(store({ view: 'follow', sound: false, met })); expect(l.met).toBeUndefined(); expect([l.view, l.sound]).toEqual(['follow', false]); }
    expect(loadSettings(store({ met: ['beetle', 3, 'nonsense', 'beetle'] })).met).toEqual(['beetle']);
  });
});
