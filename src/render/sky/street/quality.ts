/** How much the street view draws. It starts by the device and only ever steps down; after `light`, the run goes on in 2D. */
export type Quality = 'full' | 'medium' | 'light';
const ORDER: Quality[] = ['full', 'medium', 'light'];
/** Slower than this (frames a second) for this long, and it steps down. */
export const SLOW = { fps: 38, sec: 2.5, /** At `light`: slower than this and 3D is given up. */ leastFps: 24, /** The first moments don't count: things are still being made ready. */ graceSec: 2 };

export const firstQuality = (d: { touch: boolean; cores?: number; memoryGb?: number }): Quality => (!d.touch ? 'full' : (d.cores ?? 4) <= 4 || (d.memoryGb ?? 4) <= 3 ? 'light' : 'medium');

/** Watches the frames of one run and says what to draw from now on; `flat`: 3D is too much for this device. */
export class QualityGuard {
  private slow = 0; private seen = 0;
  constructor(public now: Quality | 'flat') {}
  step(dt: number): Quality | 'flat' {
    // One very long frame is a hitch or another tab, not a slow device.
    if (this.now === 'flat' || dt > 0.25 || (this.seen += dt) < SLOW.graceSec) return this.now;
    const least = this.now === 'light' ? SLOW.leastFps : SLOW.fps;
    this.slow = dt > 1 / least ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
    if (this.slow > SLOW.sec) { this.now = ORDER[ORDER.indexOf(this.now) + 1] ?? 'flat'; this.slow = 0; this.seen = 0; }
    return this.now;
  }
}
/** Whether the browser can draw the street view at all. */
export const has3d = (): boolean => { try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } };
