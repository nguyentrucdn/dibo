import { describe, it, expect } from 'vitest';
import { asksHome, homeAt, moveHome, setHome, stillHome } from '../../src/game/home';
import { continueCity, defaultSave, loadSettings, writeSettings, type SavedPlace } from '../../src/game/save';

const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } } as unknown as Storage; };
describe('your own town as the map to start with', () => {
  it('is kept to about 100 m, never the exact spot', () => {
    const h = homeAt(10.7626219, 106.6601723); expect([h.lat, h.lon]).toEqual([10.763, 106.66]); expect(JSON.stringify(h)).not.toContain('10.7626'); expect(h.name).toBe('My location');
  });
  it('a little way off is still the same place, with what you explored there; another town is a new one', () => {
    const old: SavedPlace = { id: 'place:10.7631,106.6602', name: 'My location', lat: 10.7631, lon: 106.6602 }, town: SavedPlace = { ...old, id: 'place:x', name: 'Cafe' };
    expect(homeAt(10.7626, 106.6601, [old])).toBe(old); expect(homeAt(10.7626, 106.6601, [town])).not.toBe(town); expect(homeAt(21.03, 105.85, [old]).id).not.toBe(old.id);
    expect(stillHome(old, 10.767, 106.663)).toBe(true); expect(stillHome(old, 10.78, 106.66)).toBe(false);
  });
  it('becomes the one to continue in, and is remembered even after a new game', () => {
    const st = box(), h = homeAt(10.7626, 106.6601), s = setHome(st, { ...defaultSave(), runs: 1, lastCity: 'hanoi-old-quarter', coins: 9 }, h);
    expect(s.places![0]).toEqual(h); expect(continueCity(s, ['hanoi-old-quarter'])).toBe(h.id); expect(s.coins).toBe(9); expect(loadSettings(st).home).toEqual(h);
    writeSettings(st, { ...loadSettings(st), name: 'An' }); expect(loadSettings(st).home).toEqual(h);
  });
  it('you are asked once: not again after either answer, nor where a device can’t tell', () => {
    const st = box(); expect(asksHome(loadSettings(st), true)).toBe(true); expect(asksHome(loadSettings(st), false)).toBe(false);
    writeSettings(st, { ...loadSettings(st), askedHome: true }); expect(asksHome(loadSettings(st), true)).toBe(false);
    const other = box(); setHome(other, defaultSave(), homeAt(1, 2)); expect(asksHome(loadSettings(other), true)).toBe(false);
  });
  it('in another town, your own town is that one; a city you were playing in stays the one to continue in', () => {
    const st = box(), a = homeAt(10.7626, 106.6601), b = homeAt(21.03, 105.85), s = setHome(st, { ...defaultSave(), runs: 1 }, a);
    expect(moveHome(st, s, b).lastCity).toBe(b.id); expect(loadSettings(st).home).toEqual(b); expect(moveHome(st, { ...s, lastCity: 'hanoi-old-quarter' }, a).lastCity).toBe('hanoi-old-quarter');
  });
  it('a broken one is forgotten', () => {
    for (const home of [5, { id: 'a' }, { id: 'a', name: 'b', lat: 'x', lon: 1 }, { id: 'a', name: 'b', lat: 95, lon: 1 }]) { const st = box(); st.setItem('dibo.settings', JSON.stringify({ home })); expect(loadSettings(st).home).toBeUndefined(); }
  });
});
