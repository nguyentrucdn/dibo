/** The new enemies each explain themselves once, the first time one comes into view. Plain rules; the scene shows the banner. */
export const TIP_KINDS = ['rammer', 'rocketTruck', 'shieldTower', 'helicopter', 'minelayer', 'mole', 'witch', 'splitter', 'boomBug', 'beetle', 'fortress', 'airship', 'outpost', 'hq', 'hive', 'silo', 'carrier', 'walker', 'mothership', 'driller'] as const;
export type TipKind = (typeof TIP_KINDS)[number];
export const isTipKind = (v: unknown): v is TipKind => (TIP_KINDS as readonly unknown[]).includes(v);
/** At least this long between two tips. */
export const TIP_GAP_SEC = 3;
/** Up this long, a tip has been read. */
const TIP_READ_SEC = 2;

/** The first kind in view with a tip you haven't had yet. */
export const nextTip = (inView: readonly string[], met: readonly string[]): TipKind | null =>
  inView.find((k): k is TipKind => isTipKind(k) && !met.includes(k)) ?? null;

export class Meetings {
  readonly met: string[];
  private wait = 0;
  private shown: { kind: TipKind; sec: number } | null = null;
  constructor(met: readonly string[]) { this.met = [...met]; }

  /** The tip to show now, if any. `busy`: another banner is up, so it waits. */
  step(dt: number, inView: readonly string[], busy: boolean): TipKind | null {
    this.wait = Math.max(0, this.wait - dt);
    if (this.shown) this.shown.sec += dt;
    const k = busy || this.wait > 0 ? null : nextTip(inView, this.met);
    if (k) { this.met.push(k); this.wait = TIP_GAP_SEC; this.shown = { kind: k, sec: 0 }; }
    return k;
  }

  /** Another banner has just taken the tip's place. True: too soon to have read it, so it will come again. */
  cutShort(): boolean {
    const s = this.shown;
    this.shown = null;
    if (!s || s.sec >= TIP_READ_SEC) return false;
    this.met.splice(this.met.indexOf(s.kind), 1);
    return true;
  }
}
