import { describe, it, expect } from 'vitest';
import { defaultSave, loadSave, recordRaid, SAVE_KEY } from '../../../src/game/save';
import { recordRows } from '../../../src/scenes/menuModel';

const store = (v: unknown) => ({ getItem: () => JSON.stringify(v), setItem: () => {} }) as unknown as Storage;
describe('raid records', () => {
  it('a win moves you up a level and keeps the fastest time of each city', () => {
    const a = recordRaid(defaultSave(), 'hanoi', 400); expect(a).toMatchObject({ level: 2, best: 400, isNewBest: true });
    const b = recordRaid(a.save, 'hanoi', 500); expect(b).toMatchObject({ level: 3, best: 400, isNewBest: false });
    expect(recordRaid(b.save, 'hanoi', 300)).toMatchObject({ level: 4, best: 300, isNewBest: true }); expect(b.save.raidBest).toEqual({ hanoi: 400 });
    const text = recordRows(b.save, x => x).map(r => `${r.label}|${r.value}`).join('\n'); expect(text).toContain('Level 3'); expect(text).toContain('6:40');
  });
  it('broken ones are dropped on their own', () => {
    expect(SAVE_KEY).toBe('dibo.save');
    const s = loadSave(store({ ...defaultSave(), coins: 7, raidLevel: 'x', raidBest: { a: 'b', c: 5 } })); expect(s.coins).toBe(7); expect(s.raidLevel).toBeUndefined(); expect(s.raidBest).toEqual({ c: 5 });
    expect(loadSave(store({ ...defaultSave(), raidLevel: 4 })).raidLevel).toBe(4);
  });
});
