/** The new enemies each explain themselves once, the first time one comes into view. Plain rules; the scene shows the banner. */
export const TIP_KINDS = ['rammer', 'rocketTruck', 'shieldTower', 'splitter', 'boomBug', 'beetle', 'fortress', 'airship'] as const;
export type TipKind = (typeof TIP_KINDS)[number];
export const isTipKind = (v: unknown): v is TipKind => (TIP_KINDS as readonly unknown[]).includes(v);
/** At least this long between two tips. */
export const TIP_GAP_SEC = 3;

/** The first kind in view with a tip you haven't had yet. */
export const nextTip = (inView: readonly string[], met: readonly string[]): TipKind | null =>
  inView.find((k): k is TipKind => isTipKind(k) && !met.includes(k)) ?? null;

export class Meetings {
  readonly met: string[];
  private wait = 0;
  constructor(met: readonly string[]) { this.met = [...met]; }

  /** The tip to show now, if any. `busy`: another banner is up, so it waits. */
  step(dt: number, inView: readonly string[], busy: boolean): TipKind | null {
    this.wait = Math.max(0, this.wait - dt);
    const k = busy || this.wait > 0 ? null : nextTip(inView, this.met);
    if (k) { this.met.push(k); this.wait = TIP_GAP_SEC; }
    return k;
  }
}
