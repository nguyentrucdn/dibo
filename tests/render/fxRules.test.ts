import { describe, it, expect } from 'vitest';
import { FX, FpsGuard, KingEntrance, Streak, TimeWarp, addNumber, menuNow, pushCapped, type DmgNumber } from '../../src/render/fight/fxRules';

const F = 1 / 60;
/** Game seconds that pass in `sec` real ones, with `each` called every frame. */
const play = (w: TimeWarp, sec: number, each = () => {}) => { let game = 0; for (let i = 0; i < Math.round(sec * 60); i++) { each(); game += w.step(F); } return game; };

describe('freeze and slow motion', () => {
  it('a freeze lasts 0.06 s and cannot repeat within 1.5 s, however many kills', () => {
    const w = new TimeWarp(true);
    const lost = 1 - play(w, 1, () => w.freeze());
    expect(lost).toBeGreaterThan(0.04); expect(lost).toBeLessThan(0.07);
    expect(3 - play(w, 3, () => w.freeze())).toBeLessThan(0.14);
  });
  it('slow motion: 30% for 0.6 s, then full speed; a freeze in the middle does not make it longer', () => {
    const w = new TimeWarp(true);
    w.slow();
    expect(play(w, 0.6)).toBeCloseTo(0.18, 2);
    expect(play(w, 1)).toBeCloseTo(1, 5);
    w.slow(); play(w, 0.3); w.freeze(); play(w, 0.3);
    expect(play(w, 1)).toBeGreaterThan(0.97);
  });
  it('never gives a zero-length frame, and starts at full speed', () => {
    const w = new TimeWarp(true);
    expect(w.step(F)).toBe(F); expect(w.rate).toBe(1);
    w.freeze(); w.slow();
    for (let i = 0; i < 60; i++) expect(w.step(F)).toBeGreaterThan(0);
  });
  it('does nothing when turned off (matches, reduced motion)', () => {
    const w = new TimeWarp(false);
    w.freeze(); w.slow();
    expect(play(w, 1)).toBeCloseTo(1, 9);
  });
});

describe('streaks', () => {
  it('grow with kills under 2 s apart, and start over after that', () => {
    const s = new Streak();
    expect(s.add(1)).toBe(1); s.tick(1.9);
    expect(s.add(3)).toBe(4); s.tick(1.9);
    expect(s.count).toBe(4);
    s.tick(0.2); expect(s.count).toBe(0); expect(s.add(1)).toBe(1);
  });
});

describe('damage numbers', () => {
  const at = (x: number) => ({ x, y: 0 });
  it('merge on one target within 0.15 s, never across targets', () => {
    const list: DmgNumber[] = [];
    addNumber(list, 'a', at(0), 1); addNumber(list, 'b', at(5), 1);
    list.forEach(n => { n.age += 0.1; });
    addNumber(list, 'a', at(1), 2);
    expect(list.map(n => [n.key, n.n])).toEqual([['a', 3], ['b', 1]]);
    list.forEach(n => { n.age += 0.2; });
    addNumber(list, 'a', at(1), 2);
    expect(list.map(n => [n.key, n.n])).toEqual([['a', 3], ['b', 1], ['a', 2]]);
  });
  it('at most 12: the oldest goes', () => {
    const list: DmgNumber[] = [];
    for (let i = 0; i < 13; i++) addNumber(list, `k${i}`, at(i), 1);
    expect(list).toHaveLength(12); expect(list[0].key).toBe('k1');
  });
  it('pushCapped hands back what it dropped', () => {
    const l = [1, 2, 3];
    expect(pushCapped(l, 4, 3)).toEqual([1]); expect(l).toEqual([2, 3, 4]);
    expect(pushCapped(l, 5, 9)).toEqual([]);
  });
});

describe('light effects for slow phones', () => {
  const run = (g: FpsGuard, fps: number, sec: number) => { let light = false; for (let i = 0; i < fps * sec; i++) light = g.step(1 / fps); return light; };
  it('come on after 2 s under 40 frames a second, and stay on', () => {
    const g = new FpsGuard();
    expect(run(g, 60, 5)).toBe(false);
    expect(run(g, 30, 1.9)).toBe(false);
    expect(run(g, 30, 0.3)).toBe(true);
    expect(run(g, 60, 5)).toBe(true);
  });
  it('one long hitch, or slow frames broken up by good ones, do not count', () => {
    const g = new FpsGuard();
    g.step(0.3); expect(run(g, 60, 1)).toBe(false);
    g.step(5); expect(run(g, 60, 1)).toBe(false);          // back from another tab
    for (let i = 0; i < 4; i++) { expect(run(g, 30, 1)).toBe(false); expect(run(g, 60, 1)).toBe(false); }
  });
  it('uses the agreed limits', () => expect(FX).toMatchObject({ maxFires: 6, maxNumbers: 12, maxMarks: 40, maxCases: 30, fireSec: 5, numberSec: 0.6 }));
});

describe('the King only lands where you can see it', () => {
  it('at once if he is on screen', () => {
    const k = new KingEntrance(); k.arrive(7);
    expect(k.step([{ id: 7, onScreen: true }])).toEqual([7]);
    expect(k.step([{ id: 7, onScreen: true }])).toEqual([]);
  });
  it('otherwise he waits, unseen, until he first comes into view', () => {
    const k = new KingEntrance(); k.arrive(7);
    expect(k.step([{ id: 7, onScreen: false }])).toEqual([]); expect(k.waiting(7)).toBe(true);
    expect(k.step([{ id: 7, onScreen: true }])).toEqual([7]); expect(k.waiting(7)).toBe(false);
  });
  it('one who never arrived (there when you joined) just walks, and a dead one is forgotten', () => {
    const k = new KingEntrance();
    expect(k.step([{ id: 7, onScreen: true }])).toEqual([]);
    k.arrive(8); k.step([]); expect(k.waiting(8)).toBe(false);
  });
});

describe('Menu in the last moments of a fight', () => {
  it('a win is kept: straight to the results; anything else leaves', () => {
    expect(menuNow(0.5, 'complete')).toBe('results');
    expect(menuNow(0.5, 'overrun')).toBe('leave');
    expect(menuNow(null, false)).toBe('leave');
  });
});
