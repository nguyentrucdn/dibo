import { describe, it, expect } from 'vitest';
import { Sfx, distanceGain, MAX_VOICES } from '../../src/audio/sfx';
import { loadSettings, writeSettings, SETTINGS_KEY } from '../../src/game/save';

/** A stand-in AudioContext: every node and parameter accepts any call; counts sounds started. */
function fakeCtx() {
  let started = 0;
  const param = () => new Proxy({ value: 0 }, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => undefined) });
  const node = (): unknown => new Proxy({}, {
    get: (_t, k) => (k === 'start' ? () => { started += 1; } : ['frequency', 'gain', 'Q', 'detune', 'playbackRate'].includes(String(k)) ? param() : k === 'buffer' ? null : () => undefined),
    set: () => true,
  });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: node(),
    resume: () => Promise.resolve(),
    createOscillator: node, createGain: node, createBiquadFilter: node, createBufferSource: node, createDynamicsCompressor: node,
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  return { ctx: ctx as unknown as AudioContext, started: () => started };
}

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

  it('every sound can be played', () => {
    const f = fakeCtx(), s = new Sfx(() => f.ctx);
    s.unlock();
    for (const n of ['turret', 'mortar', 'whistle', 'blast', 'pew', 'railCharge', 'rail', 'zapCharge', 'zap', 'plasma', 'pop', 'boom', 'clank', 'shield', 'ding', 'pickup', 'beep', 'fanfare', 'sad'] as const) {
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
