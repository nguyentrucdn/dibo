/** Height of the full picker header (title + place name) above the first card. */
export const PICKER_HEADER_H = 82;
/** Cards are 72 px (two lines of blurb); with room to spare they grow to 96 px (three lines). */
const FULL_CARD = 72, BIG_CARD = 96, ROOMY_CARD = 60, MIN_CARD = 44;
const FULL = { headerH: PICKER_HEADER_H, backH: 40, margin: 20, gap: 12 };
const TIGHT = { headerH: 50, backH: 30, margin: 10, gap: 8 };

export type PickerLayout = { cardH: number; gap: number; top: number; headerH: number; compact: boolean; blurbLines: number };

/**
 * Card size and where the first card starts, so `n` cards and the Back link fit a screen `H` px tall.
 * Short screens get a slimmer header, smaller cards and two-line blurbs (phones have no Esc: Back must show).
 */
export function pickerLayout(H: number, n: number): PickerLayout {
  const fit = (m: typeof FULL) => (H - m.headerH - m.backH - 2 * m.margin) / n - m.gap;
  const m = fit(FULL) >= ROOMY_CARD ? FULL : TIGHT;
  const cardH = Math.max(MIN_CARD, Math.min(BIG_CARD, Math.floor(fit(m))));
  const used = m.headerH + n * (cardH + m.gap) + m.backH;
  const top = Math.max(m.margin, (H - used) / 2) + m.headerH;
  return { cardH, gap: m.gap, top, headerH: m.headerH, compact: cardH < FULL_CARD, blurbLines: cardH >= 88 ? 3 : cardH >= 48 ? 2 : 1 };
}
