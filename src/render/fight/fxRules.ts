import type { Vec2 } from '../../map/types';

/** The numbers behind the fight effects (seconds, unless named otherwise). For show only: no game rule reads these. */
export const FX = {
  /** A freeze runs at 2% speed rather than 0, so no rule ever sees a zero-length frame. */
  freezeSec: 0.06, freezeEverySec: 1.5, freezeRate: 0.02, slowSec: 0.6, slowRate: 0.3,
  streakSec: 2, mergeSec: 0.15, numberSec: 0.6, fireSec: 5, markSec: 4, caseSec: 1, portalSec: 0.5,
  maxFires: 6, maxNumbers: 12, maxMarks: 40, maxCases: 30, lightBelowFps: 40, lightAfterSec: 2,
};

const EPS = 1e-9;

/** Turns real time into game time: a tiny freeze on big kills, slow motion on a wave's last one. */
export class TimeWarp {
  private freezeLeft = 0;
  private slowLeft = 0;
  private wait = 0;
  /** The speed of the last step (1 = normal). */
  rate = 1;

  constructor(private readonly enabled: boolean) {}

  freeze(): void {
    if (!this.enabled || this.wait > EPS) return;
    this.freezeLeft = FX.freezeSec; this.wait = FX.freezeEverySec;
  }
  slow(): void { if (this.enabled) this.slowLeft = FX.slowSec; }

  /** Game seconds for this frame of `realDt`: the frozen part, then the slow part, then normal speed. */
  step(realDt: number): number {
    if (realDt <= 0) return 0;
    const frozen = Math.min(realDt, this.freezeLeft), slow = Math.min(realDt - frozen, Math.max(0, this.slowLeft - frozen));
    this.freezeLeft -= frozen;
    this.slowLeft = Math.max(0, this.slowLeft - frozen - slow);
    this.wait = Math.max(0, this.wait - realDt);
    const game = frozen * FX.freezeRate + slow * FX.slowRate + (realDt - frozen - slow);
    this.rate = game / realDt;
    return game;
  }
}

/** Kills in quick succession. */
export class Streak {
  count = 0;
  private left = 0;
  add(kills: number): number { this.count += kills; this.left = FX.streakSec; return this.count; }
  tick(dt: number): void { this.left -= dt; if (this.left <= 0) this.count = 0; }
}

/** Adds to a capped list; returns what fell off the front (to destroy). */
export function pushCapped<T>(list: T[], item: T, max: number): T[] {
  list.push(item);
  return list.splice(0, Math.max(0, list.length - max));
}

export type DmgNumber = { key: string; pos: Vec2; n: number; age: number };
/** A hit on `key`: joins its number if that one is fresh, otherwise a new one. */
export function addNumber(list: DmgNumber[], key: string, pos: Vec2, n: number): void {
  const fresh = list.find(x => x.key === key && x.age <= FX.mergeSec);
  if (fresh) { fresh.n += n; fresh.pos = { ...pos }; return; }
  pushCapped(list, { key, pos: { ...pos }, n, age: 0 }, FX.maxNumbers);
}

/** Watches the frame rate: true (for the rest of the run) once it has been low for a while without a break. */
export class FpsGuard {
  private slowFor = 0;
  private light = false;
  step(realDt: number): boolean {
    // One very long frame is a hitch or another tab, not a slow phone.
    if (realDt > 0.25) return this.light;
    this.slowFor = realDt > 1 / FX.lightBelowFps ? this.slowFor + realDt : 0;
    if (this.slowFor >= FX.lightAfterSec) this.light = true;
    return this.light;
  }
}

/** The King falls from the sky where you can see it: if he comes out of view, he waits (unseen) until he's on screen. */
export class KingEntrance {
  private pending = new Set<number>();
  arrive(id: number): void { this.pending.add(id); }
  waiting(id: number): boolean { return this.pending.has(id); }
  /** The kings in play this frame; returns the ones that fall now. */
  step(kings: readonly { id: number; onScreen: boolean }[]): number[] {
    for (const id of this.pending) if (!kings.some(k => k.id === id)) this.pending.delete(id);
    const now = kings.filter(k => k.onScreen && this.pending.has(k.id)).map(k => k.id);
    for (const id of now) this.pending.delete(id);
    return now;
  }
}

/** Menu pressed: a fight already won goes to its results (so the win is kept) instead of being left. */
export const menuNow = (ending: number | null, over: string | false): 'results' | 'leave' => (ending !== null && over === 'complete' ? 'results' : 'leave');
