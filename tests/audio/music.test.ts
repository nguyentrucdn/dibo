import { describe, it, expect } from 'vitest';
import { Music, TRACKS, LOOP_STEPS, notesAt, trackFor } from '../../src/audio/music';
import { Sfx } from '../../src/audio/sfx';
import { fakeCtx } from './fakeCtx';

describe('background music', () => {
  it('calm in the city, driving in the fights', () => {
    expect(trackFor('classic')).toBe('city');
    expect(trackFor('taxi')).toBe('city');
    expect(trackFor('menu')).toBe('city');
    for (const k of ['fight', 'survival', 'breakthrough', 'raid'] as const) expect(trackFor(k)).toBe('battle');
    expect(TRACKS.battle.bpm).toBeGreaterThan(TRACKS.city.bpm);
  });

  it('each track loops, with a kick on every bar and notes in a sensible range', () => {
    for (const t of ['city', 'battle'] as const) {
      for (let s = 0; s < LOOP_STEPS; s++) expect(notesAt(t, s + LOOP_STEPS)).toEqual(notesAt(t, s));
      for (let bar = 0; bar < LOOP_STEPS / 16; bar++) expect(notesAt(t, bar * 16).some(n => n.inst === 'kick')).toBe(true);
      const midis = Array.from({ length: LOOP_STEPS }, (_, s) => notesAt(t, s)).flat().flatMap(n => (n.midi === undefined ? [] : [n.midi]));
      expect(midis.length).toBeGreaterThan(20);
      expect(Math.min(...midis)).toBeGreaterThanOrEqual(28);
      expect(Math.max(...midis)).toBeLessThanOrEqual(96);
    }
  });

  it('plays once sound is unlocked, and goes quiet when switched off or muted', () => {
    const f = fakeCtx(), sfx = new Sfx(() => f.ctx), music = new Music(sfx);
    music.play('city');
    music.tick();
    expect(f.started()).toBe(0);               // not unlocked yet: silent
    sfx.unlock();
    music.tick();
    const a = f.started();
    expect(a).toBeGreaterThan(0);
    music.setEnabled(false);
    (f.ctx as unknown as { currentTime: number }).currentTime = 5;
    music.tick();
    expect(f.started()).toBe(a);
    music.setEnabled(true);
    sfx.setMuted(true);
    music.tick();
    expect(f.started()).toBe(a);
    // Back on: it picks up again (a fresh, faded-in output).
    sfx.setMuted(false);
    music.tick();
    expect(f.started()).toBeGreaterThan(a);
    expect(music.fades).toBeGreaterThanOrEqual(1);
  });

  it('switching twice at once keeps the gap', () => {
    const f = fakeCtx(), sfx = new Sfx(() => f.ctx), music = new Music(sfx), ctx = f.ctx as unknown as { currentTime: number }; sfx.unlock(); music.play('city'); music.tick();
    ctx.currentTime = 5; music.play('battle'); music.play('city'); const n = f.started(); music.tick();
    expect((music as unknown as { nextTime: number }).nextTime).toBeGreaterThanOrEqual(5.3); expect(f.started()).toBe(n);
  });

  it('a new track waits until the old one has faded, so two never sound together', () => {
    const times: number[] = [], f = fakeCtx(), ctx = f.ctx as unknown as { currentTime: number; createOscillator: () => unknown };
    const make = ctx.createOscillator; ctx.createOscillator = () => new Proxy(make() as object, { get: (t, k) => (k === 'start' ? (at: number) => { times.push(at); } : (t as Record<string | symbol, unknown>)[k]), set: () => true });
    const sfx = new Sfx(() => f.ctx), music = new Music(sfx); sfx.unlock(); music.play('city'); music.tick(); expect(Math.min(...times)).toBeLessThan(0.1);
    times.length = 0; ctx.currentTime = 5; music.play('battle'); music.tick(); ctx.currentTime = 5.1; music.tick(); ctx.currentTime = 5.35; music.tick();
    expect(times.length).toBeGreaterThan(0); expect(Math.min(...times)).toBeGreaterThanOrEqual(5.3);
  });
});

import { loadSettings, writeSettings, SETTINGS_KEY } from '../../src/game/save';
describe('the music setting', () => {
  it('is kept; anything odd means music on', () => {
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } } as unknown as Storage;
    expect(loadSettings(st).music).toBeUndefined();
    writeSettings(st, { ...loadSettings(st), music: false });
    expect(loadSettings(st).music).toBe(false);
    m.set(SETTINGS_KEY, JSON.stringify({ music: 0 }));
    expect(loadSettings(st).music).toBeUndefined();
  });
});
