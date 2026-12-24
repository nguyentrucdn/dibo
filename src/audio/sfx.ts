/**
 * Sound effects, made on the fly with WebAudio (no audio files). Silent until `unlock()` (browsers only allow sound
 * after a tap or key press) and while muted; if there's no WebAudio at all, every call does nothing.
 */
export type SfxName =
  | 'turret' | 'mortar' | 'whistle' | 'blast' | 'pew' | 'railCharge' | 'rail' | 'zapCharge' | 'zap'
  | 'plasma' | 'pop' | 'boom' | 'clank' | 'shield' | 'ding' | 'pickup' | 'beep' | 'fanfare' | 'sad'
  | 'deliver' | 'count' | 'go' | 'woof' | 'bump' | 'launch' | 'dash' | 'emp' | 'decoy' | 'slam' | 'rev' | 'hiss' | 'hum' | 'clonk' | 'laser' | 'tesla' | 'hole';

/** At most this many copies of one sound play at once (16 turrets must not become a wall of noise). */
export const MAX_VOICES = 3;
const MASTER = 0.5;

/** Louder up close: full volume within 30 m, fading to 15 % at 150 m and beyond. */
export function distanceGain(d: number): number {
  if (d <= 30) return 1;
  if (d >= 150) return 0.15;
  return 1 - ((d - 30) / 120) * 0.85;
}

type Ctx = AudioContext;
const defaultCtx = (): Ctx | null => {
  const C = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  try { return C ? new C() : null; } catch { return null; }
};

export class Sfx {
  muted = false;
  private ctx: Ctx | null = null;
  private out: GainNode | null = null;
  private comp: AudioNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private unlocked = false;
  private voices = new Map<SfxName, number[]>();

  constructor(private readonly make: () => Ctx | null = defaultCtx) {}

  /** Call on the first tap or key press. */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = this.make();
      if (!this.ctx) return;
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.connect(this.ctx.destination);
      this.out = this.master(this.ctx);
      const n = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    }
    this.unlocked = true;
    this.wake();
  }

  private master(ctx: Ctx): GainNode {
    const g = ctx.createGain();
    g.gain.value = MASTER;
    g.connect(this.comp!);
    return g;
  }

  /** You left the game: whatever is still ringing (a blast, a whine) dies away at once instead of sounding over the menu. */
  hush(): void {
    const { ctx, out: old } = this;
    if (!ctx || !old) return;
    this.out = this.master(ctx); this.voices.clear();
    try { old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); } catch { /* no audio */ }
    setTimeout(() => { try { old.disconnect(); } catch { /* gone */ } }, 300);
  }

  setMuted(m: boolean): void { this.muted = m; }

  /** The audio context and output (for the music), once sound is unlocked. */
  bus(): { ctx: Ctx; out: AudioNode; noise: AudioBuffer } | null {
    if (!this.ctx || !this.out || !this.noiseBuf || !this.unlocked) return null;
    this.wake();
    return { ctx: this.ctx, out: this.out, noise: this.noiseBuf };
  }

  /** Phones suspend audio when the page goes to the background: start it again (old browsers' resume() returns nothing). */
  private wake() {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running') return;
    try { void Promise.resolve(ctx.resume()).catch(() => undefined); } catch { /* stays quiet */ }
  }

  play(name: SfxName, gain = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.out || !this.unlocked || this.muted || gain <= 0) return;
    this.wake();
    const now = ctx.currentTime;
    const live = (this.voices.get(name) ?? []).filter(end => end > now);
    if (live.length >= MAX_VOICES) { this.voices.set(name, live); return; }
    let dur = 0.3;
    try { dur = this.synth(ctx, name, now, gain); } catch { /* a sound that can't be made is skipped */ }
    live.push(now + dur);
    this.voices.set(name, live);
  }

  /** A tone sliding from f0 to f1 Hz. */
  private tone(ctx: Ctx, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out!);
    o.start(t); o.stop(t + dur + 0.02);
  }

  /** Filtered noise, its filter sweeping from f0 to f1 Hz. */
  private noise(ctx: Ctx, filter: BiquadFilterType, f0: number, f1: number, t: number, dur: number, vol: number) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf;
    f.type = filter;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.out!);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }

  /** Makes the sound; returns how long it lasts. */
  private synth(ctx: Ctx, name: SfxName, t: number, v: number): number {
    switch (name) {
      case 'turret':      // autocannon: three hard cracks
        for (let i = 0; i < 3; i++) { this.noise(ctx, 'bandpass', 1400, 500, t + i * 0.07, 0.06, 0.5 * v); this.tone(ctx, 'square', 140, 60, t + i * 0.07, 0.05, 0.15 * v); }
        return 0.25;
      case 'mortar':      // a deep thump
        this.tone(ctx, 'sine', 140, 45, t, 0.3, 0.7 * v); this.noise(ctx, 'lowpass', 900, 120, t, 0.25, 0.4 * v);
        return 0.3;
      case 'whistle':     // the falling shell
        this.tone(ctx, 'sine', 1500, 450, t, 1.3, 0.08 * v);
        return 1.3;
      case 'blast':       // a shell landing
        this.noise(ctx, 'lowpass', 1600, 90, t, 0.8, 0.8 * v); this.tone(ctx, 'sine', 90, 30, t, 0.6, 0.6 * v);
        return 0.8;
      case 'pew':         // drone plasma
        this.tone(ctx, 'square', 1300, 260, t, 0.14, 0.12 * v);
        return 0.14;
      case 'railCharge':  // rising whine
        this.tone(ctx, 'sawtooth', 220, 1800, t, 1, 0.05 * v);
        return 1;
      case 'rail':        // hypersonic crack
        this.noise(ctx, 'highpass', 5000, 1500, t, 0.12, 0.6 * v); this.tone(ctx, 'sine', 2400, 180, t, 0.25, 0.25 * v);
        return 0.25;
      case 'zapCharge':   // electric hum
        this.tone(ctx, 'sawtooth', 60, 90, t, 1.2, 0.06 * v); this.tone(ctx, 'square', 120, 180, t, 1.2, 0.03 * v);
        return 1.2;
      case 'laser':       // the beam, a buzz that joins up while you hold it
        this.tone(ctx, 'sawtooth', 620, 580, t, 0.16, 0.07 * v); this.tone(ctx, 'sine', 1240, 1180, t, 0.16, 0.06 * v);
        return 0.13;
      case 'tesla':       // a crackle
        this.noise(ctx, 'bandpass', 4200, 1800, t, 0.16, 0.35 * v); this.tone(ctx, 'sawtooth', 160, 70, t, 0.14, 0.14 * v);
        return 0.16;
      case 'hole':        // the black hole: a deep swell, sucked upwards at the end
        this.tone(ctx, 'sine', 45, 120, t, 1.5, 0.6 * v); this.noise(ctx, 'bandpass', 200, 2600, t, 1.5, 0.12 * v);
        return 1.5;
      case 'zap':         // the arc
        this.noise(ctx, 'bandpass', 3500, 1200, t, 0.5, 0.45 * v); this.tone(ctx, 'sawtooth', 110, 55, t, 0.5, 0.2 * v);
        return 0.5;
      case 'plasma':      // your shot
        this.tone(ctx, 'sine', 1000, 220, t, 0.12, 0.18 * v); this.tone(ctx, 'triangle', 500, 140, t, 0.12, 0.12 * v);
        return 0.12;
      case 'pop':         // a monster zapped
        this.tone(ctx, 'sine', 260, 1100, t, 0.12, 0.3 * v); this.noise(ctx, 'highpass', 3000, 6000, t, 0.08, 0.15 * v);
        return 0.12;
      case 'boom':        // a shooter destroyed
        this.noise(ctx, 'lowpass', 2400, 60, t, 1.2, 1 * v); this.tone(ctx, 'sine', 110, 25, t, 1, 0.8 * v);
        this.noise(ctx, 'bandpass', 800, 200, t + 0.12, 0.6, 0.4 * v);
        return 1.2;
      case 'clank':       // you're hit
        this.tone(ctx, 'square', 230, 180, t, 0.16, 0.25 * v); this.tone(ctx, 'square', 347, 300, t, 0.12, 0.15 * v); this.noise(ctx, 'bandpass', 2500, 1500, t, 0.1, 0.35 * v);
        return 0.16;
      case 'shield':      // the shield takes it
        this.tone(ctx, 'triangle', 600, 1300, t, 0.25, 0.25 * v); this.tone(ctx, 'sine', 1200, 2400, t, 0.2, 0.1 * v);
        return 0.25;
      case 'ding':        // a shot pings a shooter
        this.tone(ctx, 'triangle', 1700, 1500, t, 0.12, 0.15 * v);
        return 0.12;
      case 'pickup':      // two bright notes
        this.tone(ctx, 'triangle', 880, 880, t, 0.1, 0.3 * v); this.tone(ctx, 'triangle', 1320, 1320, t + 0.08, 0.14, 0.3 * v);
        return 0.22;
      case 'beep':        // the horn
        this.tone(ctx, 'square', 420, 420, t, 0.22, 0.12 * v); this.tone(ctx, 'square', 525, 525, t, 0.22, 0.1 * v);
        return 0.22;
      case 'fanfare':     // made it
        [523, 659, 784, 1047].forEach((f, i) => this.tone(ctx, 'triangle', f, f, t + i * 0.11, i === 3 ? 0.4 : 0.12, 0.3 * v));
        return 0.75;
      case 'deliver':     // a drop-off done: a bright two-note chime
        this.tone(ctx, 'triangle', 1047, 1047, t, 0.12, 0.28 * v); this.tone(ctx, 'triangle', 1568, 1568, t + 0.1, 0.25, 0.28 * v);
        return 0.35;
      case 'count':       // race countdown
        this.tone(ctx, 'square', 660, 660, t, 0.16, 0.12 * v);
        return 0.16;
      case 'go':          // and go!
        this.tone(ctx, 'square', 1320, 1320, t, 0.4, 0.14 * v);
        return 0.4;
      case 'woof':        // the runaway pup
        this.tone(ctx, 'sawtooth', 420, 220, t, 0.12, 0.25 * v); this.noise(ctx, 'bandpass', 900, 500, t, 0.1, 0.25 * v);
        this.tone(ctx, 'sawtooth', 400, 210, t + 0.18, 0.12, 0.22 * v); this.noise(ctx, 'bandpass', 900, 500, t + 0.18, 0.1, 0.22 * v);
        return 0.32;
      case 'bump':        // a crash into something
        this.noise(ctx, 'lowpass', 700, 150, t, 0.2, 0.5 * v); this.tone(ctx, 'sine', 120, 60, t, 0.15, 0.4 * v);
        return 0.2;
      case 'launch':      // a missile away: a rushing whoosh
        this.noise(ctx, 'bandpass', 600, 3200, t, 0.45, 0.5 * v); this.tone(ctx, 'sawtooth', 180, 520, t, 0.3, 0.08 * v);
        return 0.45;
      case 'dash':        // a short, sharp whoosh
        this.noise(ctx, 'bandpass', 900, 4200, t, 0.3, 0.5 * v); this.tone(ctx, 'sine', 240, 700, t, 0.2, 0.15 * v);
        return 0.3;
      case 'emp':         // the power going out
        this.tone(ctx, 'sawtooth', 900, 50, t, 0.6, 0.18 * v); this.noise(ctx, 'bandpass', 3200, 300, t, 0.5, 0.35 * v);
        return 0.6;
      case 'slam':        // the King lands
        this.tone(ctx, 'sine', 140, 28, t, 0.9, 0.9 * v); this.noise(ctx, 'lowpass', 900, 60, t, 0.7, 0.8 * v);
        return 0.9;
      case 'decoy':       // a cheeky blip-blip
        this.tone(ctx, 'square', 520, 780, t, 0.08, 0.1 * v); this.tone(ctx, 'square', 780, 1040, t + 0.1, 0.1, 0.1 * v);
        return 0.2;
      case 'rev':         // a Rammer about to go
        for (let i = 0; i < 3; i++) this.tone(ctx, 'sawtooth', 70 + i * 25, 150 + i * 60, t + i * 0.3, 0.32, 0.16 * v);
        this.noise(ctx, 'lowpass', 300, 1100, t, 1, 0.2 * v);
        return 1;
      case 'hiss':        // a rocket coming your way
        this.noise(ctx, 'highpass', 2200, 5200, t, 0.8, 0.28 * v); this.tone(ctx, 'sawtooth', 320, 140, t, 0.4, 0.06 * v);
        return 0.8;
      case 'hum':         // a Shield tower's coil
        this.tone(ctx, 'sine', 96, 100, t, 1.8, 0.14 * v); this.tone(ctx, 'triangle', 192, 201, t, 1.8, 0.05 * v);
        return 1.8;
      case 'clonk':       // goo off a Beetle's shell
        this.tone(ctx, 'triangle', 410, 300, t, 0.14, 0.4 * v); this.tone(ctx, 'square', 830, 640, t, 0.05, 0.08 * v);
        return 0.14;
      case 'sad':         // didn't make it
        [392, 370, 349, 294].forEach((f, i) => this.tone(ctx, 'triangle', f, f * (i === 3 ? 0.9 : 1), t + i * 0.22, i === 3 ? 0.6 : 0.2, 0.25 * v));
        return 1.3;
    }
  }
}

/** The game's one sound player. */
export const sfx = new Sfx();
