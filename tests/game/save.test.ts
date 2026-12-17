import { describe, it, expect } from 'vitest';
import { loadSave, writeSave, defaultSave, levelFor, SAVE_KEY } from '../../src/game/save';

class MemStorage implements Storage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('save', () => {
  it('empty storage gives default', () => expect(loadSave(new MemStorage())).toEqual(defaultSave()));
  it('invalid JSON gives default', () => {
    const s = new MemStorage(); s.setItem(SAVE_KEY, '{oops');
    expect(loadSave(s)).toEqual(defaultSave());
  });
  it('old version gives default', () => {
    const s = new MemStorage(); s.setItem(SAVE_KEY, JSON.stringify({ version: 0, coins: 99 }));
    expect(loadSave(s)).toEqual(defaultSave());
  });
  it('wrong field types give default', () => {
    const s = new MemStorage(); s.setItem(SAVE_KEY, JSON.stringify({ version: 1, coins: 'lots', level: 1, runs: 0, fog: {} }));
    expect(loadSave(s)).toEqual(defaultSave());
  });
  it('round-trips', () => {
    const s = new MemStorage();
    const data = { ...defaultSave(), coins: 42, runs: 7, level: 2, fog: { 'hanoi-old-quarter': ['w1:0', 'w1:1'] } };
    writeSave(s, data);
    expect(loadSave(s)).toEqual(data);
  });
  it('writeSave swallows storage errors (quota/private mode)', () => {
    const s = new MemStorage(); s.setItem = () => { throw new Error('QuotaExceeded'); };
    expect(() => writeSave(s, defaultSave())).not.toThrow();
  });
  it('level = 1 + floor(runs/5)', () => {
    expect(levelFor(0)).toBe(1); expect(levelFor(4)).toBe(1); expect(levelFor(5)).toBe(2); expect(levelFor(12)).toBe(3);
  });
});

import { applyRun } from '../../src/game/save';
describe('applyRun', () => {
  it('adds coins, counts the run, levels up every 5 runs, stores fog', () => {
    const s = applyRun({ ...defaultSave(), runs: 4, coins: 10 }, 'hanoi', 25, ['a:1']);
    expect(s).toEqual({ version: 1, coins: 35, runs: 5, level: 2, fog: { hanoi: ['a:1'] } });
  });
});
