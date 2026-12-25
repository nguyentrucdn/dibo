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
    const s = applyRun({ ...defaultSave(), runs: 4, coins: 10 }, 'hanoi', 25, ['a:1'], 3.5);
    expect(s).toEqual({ version: 1, coins: 35, runs: 5, level: 2, fog: { hanoi: ['a:1'] }, explored: { hanoi: 3.5 }, lastCity: 'hanoi' });
  });
  it('keeps other cities when playing a new one', () => {
    const a = applyRun(defaultSave(), 'hanoi', 5, ['a:1'], 2);
    const b = applyRun(a, 'lisbon', 5, ['b:1'], 1);
    expect(b.fog).toEqual({ hanoi: ['a:1'], lisbon: ['b:1'] });
    expect(b.explored).toEqual({ hanoi: 2, lisbon: 1 });
    expect(b.lastCity).toBe('lisbon');
  });
});

import { continueCity } from '../../src/game/save';
describe('menu helpers', () => {
  const ids = ['hanoi', 'lisbon'];
  it('nothing to continue on a fresh save', () => expect(continueCity(defaultSave(), ids)).toBeNull());
  it('continues the last city played', () => {
    expect(continueCity(applyRun(defaultSave(), 'lisbon', 1, [], 1), ids)).toBe('lisbon');
  });
  it('an older save without lastCity continues a city you have explored', () => {
    expect(continueCity({ ...defaultSave(), runs: 3, fog: { lisbon: ['a:1'] } }, ids)).toBe('lisbon');
  });
  it('ignores a last city that no longer exists', () => {
    expect(continueCity({ ...defaultSave(), runs: 3, lastCity: 'atlantis' }, ids)).toBeNull();
  });
  it('a milestone-1 save (no explored / lastCity) still loads', () => {
    const st = new MemStorage();
    const old = { version: 1, coins: 9, level: 1, runs: 2, fog: { hanoi: ['a:1'] } };
    st.setItem(SAVE_KEY, JSON.stringify(old));
    expect(loadSave(st)).toEqual(old);
  });
  it('bad explored values give default', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), explored: { hanoi: 'lots' } }));
    expect(loadSave(st)).toEqual(defaultSave());
  });
});

import { loadSettings, writeSettings, SETTINGS_KEY } from '../../src/game/save';
describe('settings', () => {
  it('defaults to the north-up map view', () => expect(loadSettings(new MemStorage())).toEqual({ view: 'map', quest: 'classic' }));
  it('remembers the follow view', () => {
    const st = new MemStorage(); writeSettings(st, { view: 'follow', quest: 'classic' });
    expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'classic' });
  });
  it('junk falls back to the default', () => {
    const st = new MemStorage(); st.setItem(SETTINGS_KEY, '{"view":"sideways"}');
    expect(loadSettings(st)).toEqual({ view: 'map', quest: 'classic' });
  });
  it('is separate from progress: New game keeps it', () => expect(SETTINGS_KEY).not.toBe(SAVE_KEY));
});

import { addRecentPlace } from '../../src/game/save';
describe('recent places', () => {
  const p = (n: number) => ({ id: `place:${n},0`, name: `P${n}`, lat: n, lon: 0 });
  it('newest first, no duplicates, at most 5', () => {
    let s = defaultSave();
    for (const n of [1, 2, 3, 4, 5, 6]) s = addRecentPlace(s, p(n));
    s = addRecentPlace(s, p(4));
    expect(s.places!.map(x => x.name)).toEqual(['P4', 'P6', 'P5', 'P3', 'P2']);
  });
  it('Continue can resume a recent place', () => {
    const s = addRecentPlace(applyRun(defaultSave(), 'place:1,0', 5, [], 1), p(1));
    expect(continueCity(s, ['hanoi'])).toBe('place:1,0');
  });
  it('round-trips through storage; bad places give default', () => {
    const st = new MemStorage();
    const s = addRecentPlace(defaultSave(), p(1));
    writeSave(st, s); expect(loadSave(st)).toEqual(s);
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), places: [{ id: 1 }] }));
    expect(loadSave(st)).toEqual(defaultSave());
  });
});

import { resolveQuest, recordChain } from '../../src/game/save';
import { createRng } from '../../src/game/rng';
describe('quest settings and best chain', () => {
  it('settings without quest load with quest classic and keep the view', () => {
    const st = new MemStorage(); st.setItem(SETTINGS_KEY, '{"view":"follow"}');
    expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'classic' });
  });
  it('the fight quest choice is remembered', () => {
    const st = new MemStorage(); writeSettings(st, { view: 'map', quest: 'fight' });
    expect(loadSettings(st).quest).toBe('fight');
  });
  it('an unknown quest value falls back to classic but keeps the view', () => {
    const st = new MemStorage(); st.setItem(SETTINGS_KEY, '{"view":"follow","quest":"jetpack"}');
    expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'classic' });
  });
  it('writing the quest choice keeps the view (and vice versa)', () => {
    const st = new MemStorage();
    writeSettings(st, { ...loadSettings(st), view: 'follow' });
    writeSettings(st, { ...loadSettings(st), quest: 'combo' });
    expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'combo' });
    writeSettings(st, { ...loadSettings(st), view: 'map' });
    expect(loadSettings(st)).toEqual({ view: 'map', quest: 'combo' });
  });
  it('resolveQuest: surprise picks among the delivery games; others pass through', () => {
    const seen = new Set(Array.from({ length: 80 }, (_, i) => resolveQuest('surprise', createRng(i))));
    expect([...seen].sort()).toEqual(['batch', 'classic', 'combo', 'taxi']);
    expect(resolveQuest('batch', createRng(1))).toBe('batch');
  });
  it('recordChain: first chain is a new best; lower is not; per city', () => {
    let r = recordChain(defaultSave(), 'hanoi', 5);
    expect(r).toMatchObject({ best: 5, isNewBest: true });
    r = recordChain(r.save, 'hanoi', 3);
    expect(r).toMatchObject({ best: 5, isNewBest: false });
    r = recordChain(r.save, 'lisbon', 2);
    expect(r.save.bestChain).toEqual({ hanoi: 5, lisbon: 2 });
    expect(recordChain(r.save, 'hanoi', 0).isNewBest).toBe(false);
  });
  it('a save with bad bestChain values falls back to default; older saves without it load', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), bestChain: { hanoi: 'lots' } }));
    expect(loadSave(st)).toEqual(defaultSave());
    const ok = recordChain(defaultSave(), 'hanoi', 4).save;
    writeSave(st, ok); expect(loadSave(st)).toEqual(ok);
  });
});

describe('new quest kinds', () => {
  it('settings keep taxi as the picked quest', () => {
    const st = new MemStorage(); writeSettings(st, { view: 'map', quest: 'taxi' });
    expect(loadSettings(st).quest).toBe('taxi');
  });
  it('Surprise me can pick taxi', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(resolveQuest('surprise', () => i / 200));
    expect(seen.has('taxi')).toBe(true);
  });
});

import { recordRace, bestRaceFor } from '../../src/game/save';
describe('race records', () => {
  it('the first finish is a new best; slower does not replace it; faster does', () => {
    let r = recordRace(defaultSave(), 'hanoi', 'c1', 90);
    expect(r).toMatchObject({ best: 90, isNewBest: true });
    r = recordRace(r.save, 'hanoi', 'c1', 95);
    expect(r).toMatchObject({ best: 90, isNewBest: false });
    expect(bestRaceFor(r.save, 'hanoi', 'c1')).toEqual({ timeSec: 90 });
    r = recordRace(r.save, 'hanoi', 'c1', 80);
    expect(r).toMatchObject({ best: 80, isNewBest: true });
    expect(bestRaceFor(r.save, 'hanoi', 'c1')).toEqual({ timeSec: 80 });
    expect(bestRaceFor(r.save, 'lisbon', 'c1')).toBeNull();
  });
  it('a record for a different course is ignored, and the next finish replaces it', () => {
    const s = recordRace(defaultSave(), 'place-1', 'old-course', 60).save;
    expect(bestRaceFor(s, 'place-1', 'new-course')).toBeNull();
    const r = recordRace(s, 'place-1', 'new-course', 200);
    expect(r).toMatchObject({ best: 200, isNewBest: true });
    expect(bestRaceFor(r.save, 'place-1', 'new-course')).toEqual({ timeSec: 200 });
  });
  it('corrupt race records are dropped without losing the rest of the save', () => {
    const st = new MemStorage();
    const good = { timeSec: 70, course: 'c' };
    st.setItem(SAVE_KEY, JSON.stringify({
      ...defaultSave(), coins: 42,
      raceBest: { ok: good, noCourse: { timeSec: 70 }, nan: { timeSec: null, course: 'c' }, junk: 5 },
    }));
    const s = loadSave(st);
    expect(s.coins).toBe(42);
    expect(s.raceBest).toEqual({ ok: good });
  });
  it('a best time saved when races still kept your path is kept, without the path', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), raceBest: { hanoi: { timeSec: 63.2, path: [1, 2, 3, 4], course: 'c' } } }));
    expect(loadSave(st).raceBest).toEqual({ hanoi: { timeSec: 63.2, course: 'c' } });
  });
  it('a raceBest that is not even an object is dropped, the save still loads', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), coins: 7, raceBest: 'nope' }));
    const s = loadSave(st);
    expect(s.coins).toBe(7);
    expect(s.raceBest).toBeUndefined();
  });
});

describe('player name setting', () => {
  it('keeps a valid name, trimmed', () => {
    const st = new MemStorage(); writeSettings(st, { view: 'map', quest: 'classic', name: '  Truc ' });
    expect(loadSettings(st).name).toBe('Truc');
  });
  it('keeps a 12-character name', () => {
    const st = new MemStorage(); writeSettings(st, { view: 'map', quest: 'classic', name: 'Abcdefghijkl' });
    expect(loadSettings(st).name).toBe('Abcdefghijkl');
  });
  it('drops a 20-character name', () => {
    const st = new MemStorage(); st.setItem(SETTINGS_KEY, JSON.stringify({ view: 'map', quest: 'classic', name: 'a'.repeat(20) }));
    expect(loadSettings(st).name).toBeUndefined();
  });
  it('drops an empty or blank name', () => {
    const st = new MemStorage(); st.setItem(SETTINGS_KEY, JSON.stringify({ name: '   ' }));
    expect(loadSettings(st).name).toBeUndefined();
    st.setItem(SETTINGS_KEY, JSON.stringify({ name: '' }));
    expect(loadSettings(st).name).toBeUndefined();
  });
  it('the name survives view/quest changes', () => {
    const st = new MemStorage(); writeSettings(st, { view: 'map', quest: 'classic', name: 'Minh' });
    writeSettings(st, { ...loadSettings(st), view: 'follow' });
    expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'classic', name: 'Minh' });
  });
});

describe('skill setting', () => {
  it('the last skill you picked is kept; an unknown one is dropped without losing the rest', () => {
    const st = new MemStorage(); writeSettings(st, { view: 'follow', quest: 'survival', skill: 'emp' });
    expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'survival', skill: 'emp' });
    st.setItem(SETTINGS_KEY, JSON.stringify({ view: 'follow', quest: 'survival', skill: 'laser' }));
    expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'survival' });
  });
});
