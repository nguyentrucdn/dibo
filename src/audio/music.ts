import type { QuestKind } from '../game/quests/types';
import { sfx as sharedSfx, type Sfx } from './sfx';

/**
 * Background music, made on the fly like the sound effects: two 4-bar loops written as notes, played by a small
 * look-ahead scheduler. Quiet under the effects; silent while sound is muted or the music is switched off.
 */
export type Track = 'city' | 'battle';
export type Inst = 'bass' | 'chord' | 'lead' | 'arp' | 'kick' | 'snare' | 'hat';
/** One note: `len` in 16th-note steps, `vol` 0–1. Drums have no pitch. */
export type Note = { inst: Inst; midi?: number; len: number; vol: number };

/** A loop is 4 bars of 16th notes. */
export const LOOP_STEPS = 64;
export const TRACKS: Record<Track, { bpm: number }> = { city: { bpm: 100 }, battle: { bpm: 132 } };

/** Calm music for deliveries and the menu; driving music where you fight or dodge. */
export const trackFor = (kind: QuestKind | 'menu'): Track =>
  kind === 'fight' || kind === 'survival' || kind === 'breakthrough' || kind === 'raid' || kind === 'sky' ? 'battle' : 'city';

const MAJOR = [0, 4, 7], MINOR = [0, 3, 7];
/** City: C – Am – F – G, with a little pentatonic tune on top. */
const CITY_BARS = [{ root: 48, tri: MAJOR }, { root: 45, tri: MINOR }, { root: 41, tri: MAJOR }, { root: 43, tri: MAJOR }];
const CITY_TUNE = [
  [76, -1, 79, -1, 81, -1, 79, -1, 76, -1, 74, -1, 72, -1, -1, -1],
  [72, -1, 74, -1, 76, -1, 72, -1, 69, -1, -1, -1, 67, -1, -1, -1],
  [69, -1, 72, -1, 74, -1, 77, -1, 76, -1, 74, -1, 72, -1, -1, -1],
  [74, -1, 76, -1, 79, -1, -1, 74, 76, -1, -1, -1, -1, -1, -1, -1],
];
/** Battle: Am – Am – F – E, marching drums, a pulsing bass, brass stabs and a sci-fi arpeggio. */
const BATTLE_BARS = [{ root: 45, tri: MINOR }, { root: 45, tri: MINOR }, { root: 41, tri: MAJOR }, { root: 40, tri: MAJOR }];

/** The notes that start on `step` of a track (it loops every LOOP_STEPS). */
export function notesAt(track: Track, step: number): Note[] {
  const s = ((step % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS, bar = Math.floor(s / 16), i = s % 16, out: Note[] = [];
  if (track === 'city') {
    const { root, tri } = CITY_BARS[bar];
    if (i === 0 || i === 8 || (bar === 3 && i === 14)) out.push({ inst: 'kick', len: 1, vol: 0.7 });
    if (i === 4 || i === 12) out.push({ inst: 'snare', len: 1, vol: 0.35 });
    if (i % 2 === 0) out.push({ inst: 'hat', len: 1, vol: i % 4 === 2 ? 0.3 : 0.18 });
    if (i === 0 || i === 3 || i === 8 || i === 11) out.push({ inst: 'bass', midi: root + (i === 8 ? 12 : 0), len: 2, vol: 0.6 });
    if (i === 0 || i === 8) for (const t of tri) out.push({ inst: 'chord', midi: root + 12 + t, len: 7, vol: 0.12 });
    const m = CITY_TUNE[bar][i];
    if (m > 0) out.push({ inst: 'lead', midi: m, len: 2, vol: 0.22 });
  } else {
    const { root, tri } = BATTLE_BARS[bar];
    if (i % 4 === 0 || (bar === 3 && i === 14)) out.push({ inst: 'kick', len: 1, vol: 0.85 });
    if (i === 4 || i === 12 || (bar === 3 && i >= 13)) out.push({ inst: 'snare', len: 1, vol: i > 12 && bar === 3 ? 0.45 : 0.6 });
    out.push({ inst: 'hat', len: 1, vol: i % 2 ? 0.1 : 0.16 });
    if (i % 2 === 0) out.push({ inst: 'bass', midi: root + (i % 4 === 2 ? 12 : 0), len: 1, vol: 0.55 });
    if (i === 0 || i === 10) for (const t of tri) out.push({ inst: 'chord', midi: root + 12 + t, len: i === 0 ? 3 : 2, vol: 0.13 });
    out.push({ inst: 'arp', midi: root + 24 + [...tri, 12][i % 4], len: 1, vol: 0.06 });
  }
  return out;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** How far ahead notes are scheduled (s), and how often the scheduler runs (ms). */
const LOOKAHEAD = 0.3, TICK_MS = 50;
/** A new track starts this long after the old one begins to fade, so the two never sound together (s). */
const SWITCH_GAP = 0.3;
const MUSIC_VOL = 0.17;

export class Music {
  private track: Track | null = null;
  private step = 0;
  private nextTime = 0;
  private enabled = true;
  private gap = 0;
  private gain: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** How many times the music faded out (switch, off, mute, hidden tab). */
  fades = 0;

  constructor(private readonly sfx: Sfx) {}

  /** Start the scheduler (browser only). */
  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    // A hidden tab: the game pauses, so does the music.
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) this.fadeOut(); });
  }

  /** Let what's playing (queued notes, long chords) die away quickly; the next note starts on a fresh output. */
  private fadeOut(): void {
    const g = this.gain;
    if (!g) return;
    this.gain = null; this.nextTime = 0; this.fades++;
    try {
      g.gain.setTargetAtTime(0.0001, g.context.currentTime, 0.05);
      setTimeout(() => { try { g.disconnect(); } catch { /* gone */ } }, 600);
    } catch { /* no audio */ }
  }

  /** Switch to a track (from its first bar); the same track keeps playing. */
  play(track: Track): void {
    if (track === this.track) return;
    if (this.gain) this.gap = SWITCH_GAP;
    this.fadeOut();
    this.track = track; this.step = 0; this.nextTime = 0;
  }

  setEnabled(on: boolean): void { this.enabled = on; }
  get isEnabled(): boolean { return this.enabled; }

  /** Schedule the notes due in the next moment. */
  tick(): void {
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (!this.track || !this.enabled || this.sfx.muted || hidden) { this.fadeOut(); return; }
    const bus = this.sfx.bus();
    if (!bus) return;
    const { ctx } = bus;
    if (!this.gain) {
      // Straight to the speakers, not through the effects' compressor (a steady kick would duck them).
      this.gain = ctx.createGain();
      this.gain.gain.value = MUSIC_VOL;
      this.gain.connect(ctx.destination);
    }
    const now = ctx.currentTime, stepSec = 60 / TRACKS[this.track].bpm / 4;
    // Fell behind (the tab was hidden, or just switched): pick up from now rather than rushing to catch up.
    if (this.nextTime < now) { this.nextTime = now + Math.max(0.05, this.gap); this.gap = 0; }
    while (this.nextTime < now + LOOKAHEAD) {
      for (const n of notesAt(this.track, this.step)) this.voice(ctx, bus.noise, n, this.nextTime, n.len * stepSec);
      this.step = (this.step + 1) % LOOP_STEPS;
      this.nextTime += stepSec;
    }
  }

  private env(ctx: AudioContext, t: number, dur: number, vol: number, attack = 0.005): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.gain!);
    return g;
  }

  private osc(ctx: AudioContext, type: OscillatorType, f: number, t: number, dur: number, to: AudioNode, f1?: number) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(to); o.start(t); o.stop(t + dur + 0.05);
  }

  private hiss(ctx: AudioContext, noise: AudioBuffer, type: BiquadFilterType, f: number, t: number, dur: number, to: AudioNode) {
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter();
    src.buffer = noise; flt.type = type; flt.frequency.setValueAtTime(f, t);
    src.connect(flt); flt.connect(to); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  private voice(ctx: AudioContext, noise: AudioBuffer, n: Note, t: number, dur: number) {
    const battle = this.track === 'battle';
    switch (n.inst) {
      case 'kick': this.osc(ctx, 'sine', 150, t, 0.2, this.env(ctx, t, 0.2, n.vol), 45); break;
      case 'snare': {
        const g = this.env(ctx, t, battle ? 0.16 : 0.12, n.vol);
        this.hiss(ctx, noise, 'bandpass', battle ? 1600 : 2200, t, 0.16, g);
        this.osc(ctx, 'triangle', 190, t, 0.07, g);
        break;
      }
      case 'hat': this.hiss(ctx, noise, 'highpass', 7500, t, 0.04, this.env(ctx, t, 0.04, n.vol)); break;
      case 'bass': {
        const g = this.env(ctx, t, dur * 0.95, n.vol);
        if (battle) {
          const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(650, t); f.connect(g);
          this.osc(ctx, 'sawtooth', hz(n.midi!), t, dur, f);
        } else this.osc(ctx, 'triangle', hz(n.midi!), t, dur, g);
        break;
      }
      case 'chord': {
        const g = this.env(ctx, t, dur, n.vol, battle ? 0.02 : 0.08);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(battle ? 1400 : 1800, t); f.connect(g);
        this.osc(ctx, battle ? 'sawtooth' : 'triangle', hz(n.midi!), t, dur, f);
        break;
      }
      case 'lead': this.osc(ctx, 'triangle', hz(n.midi!), t, dur, this.env(ctx, t, dur, n.vol, 0.01)); break;
      case 'arp': this.osc(ctx, 'square', hz(n.midi!), t, dur * 0.8, this.env(ctx, t, dur * 0.8, n.vol)); break;
    }
  }
}

/** The game's one music player (uses the sound effects' audio). */
export const music = new Music(sharedSfx);
