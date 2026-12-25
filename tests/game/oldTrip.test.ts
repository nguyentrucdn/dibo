import { describe, it, expect } from 'vitest';
import { SAVE_KEY, continueCity, defaultSave, loadSave } from '../../src/game/save';

const memory = (): Storage => {
  const m = new Map<string, string>();
  return { get length() { return m.size; }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, removeItem: k => { m.delete(k); }, setItem: (k, v) => { m.set(k, v); } };
};

describe('a save from when there was Travel the world', () => {
  it('loses the trip and nothing else; there is nothing to continue there', () => {
    const st = memory(), trip = { place: { id: 'w-kyoto-gion', name: 'Kyoto', lat: 35, lon: 135 }, level: 3, cities: 2, visited: [] };
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), coins: 55, runs: 4, level: 3, lastCity: 'w-kyoto-gion', travel: trip }));
    const s = loadSave(st); expect(s).toMatchObject({ coins: 55, runs: 4, level: 3 }); expect('travel' in s).toBe(false); expect(continueCity(s, ['hanoi-old-quarter'])).toBeNull();
  });
});
