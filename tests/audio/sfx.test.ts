import { describe, it, expect } from 'vitest';
import { Sfx, distanceGain, MAX_VOICES } from '../../src/audio/sfx';
import { loadSettings, writeSettings, SETTINGS_KEY } from '../../src/game/save';
import { fakeCtx } from './fakeCtx';

class MemStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('sound', () => {
  it('far-away sounds are quieter', () => {
    expect(distanceGain(0)).toBe(1);
    expect(distanceGain(30)).toBe(1);
    expect(distanceGain(90)).toBeCloseTo(0.575);
    expect(distanceGain(150)).toBeCloseTo(0.15);
    expect(distanceGain(500)).toBeCloseTo(0.15);
  });

  it('no audio available: every sound is silently skipped', () => {
    const s = new Sfx(() => null);
    s.unlock();
    expect(() => s.play('boom')).not.toThrow();
  });

  it('at most a few copies of one sound at a time', () => {
    const f = fakeCtx(), s = new Sfx(() => f.ctx);
    s.unlock();
    s.play('turret');
    const one = f.started();
    expect(one).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) s.play('turret');
    expect(f.started()).toBe(one * MAX_VOICES);
    expect(MAX_VOICES).toBe(3);
  });

  it('muted, or not unlocked by a first tap yet: nothing plays', () => {
    const f = fakeCtx(), s = new Sfx(() => f.ctx);
    s.play('boom');
    expect(f.started()).toBe(0);
    s.unlock(); s.setMuted(true);
    s.play('boom');
    expect(f.started()).toBe(0);
  });

  it('leaving a game: what is still ringing is cut, and new sounds play as before', () => {
    const f = fakeCtx(), s = new Sfx(() => f.ctx); expect(() => s.hush()).not.toThrow(); s.unlock();
    for (let i = 0; i < 9; i++) s.play('boom'); const n = f.started(); s.play('boom'); expect(f.started()).toBe(n);
    const was = s.bus()!.out; s.hush(); expect(s.bus()!.out).not.toBe(was); s.play('boom'); expect(f.started()).toBeGreaterThan(n);
  });

  it('every sound can be played', () => {
    const f = fakeCtx(), s = new Sfx(() => f.ctx);
    s.unlock();
    for (const n of ['turret', 'mortar', 'whistle', 'blast', 'pew', 'railCharge', 'rail', 'zapCharge', 'zap', 'plasma', 'pop', 'boom', 'clank', 'shield', 'ding', 'pickup', 'beep', 'fanfare', 'sad', 'deliver', 'count', 'go', 'woof', 'bump', 'launch', 'dash', 'emp', 'decoy', 'slam', 'rev', 'hiss', 'hum', 'clonk'] as const) {
      expect(() => s.play(n)).not.toThrow();
    }
  });

  it('the sound setting is kept; anything odd means sound on', () => {
    const st = new MemStorage();
    expect(loadSettings(st).sound).toBeUndefined();
    writeSettings(st, { ...loadSettings(st), sound: false });
    expect(loadSettings(st).sound).toBe(false);
    st.setItem(SETTINGS_KEY, JSON.stringify({ sound: 'loud' }));
    expect(loadSettings(st).sound).toBeUndefined();
  });
});

describe('sound after the page was in the background', () => {
  it('a suspended context is woken up when a sound plays', () => {
    let resumed = 0;
    const f = fakeCtx();
    const ctx = f.ctx as unknown as { state: string; resume: () => Promise<void> };
    ctx.resume = () => { resumed++; return Promise.resolve(); };
    const s = new Sfx(() => f.ctx);
    s.unlock();
    ctx.state = 'suspended';
    s.play('pop');
    expect(resumed).toBeGreaterThanOrEqual(1);
  });

  it('an old browser whose resume() returns nothing still unlocks', () => {
    const f = fakeCtx();
    const ctx = f.ctx as unknown as { state: string; resume: () => unknown };
    ctx.state = 'suspended';
    ctx.resume = () => undefined;
    const s = new Sfx(() => f.ctx);
    expect(() => s.unlock()).not.toThrow();
    s.play('pop');
    expect(f.started()).toBeGreaterThan(0);
  });
});
