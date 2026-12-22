/**
 * The SPECIAL button: a tap fires the loaded special; holding it SWAP_HOLD_SEC switches missiles and bombs (once per
 * hold, and that hold doesn't fire on release). `downSec`: how long it has been held (null = up).
 */
export type PressState = { downSec: number | null; swapped: boolean };
export const SWAP_HOLD_SEC = 0.4;

export function specialPress(state: PressState, down: boolean, dt: number): { state: PressState; special: boolean; swap: boolean } {
  if (down) {
    if (state.downSec === null) return { state: { downSec: 0, swapped: false }, special: false, swap: false };
    const downSec = state.downSec + dt, swap = !state.swapped && downSec >= SWAP_HOLD_SEC;
    return { state: { downSec, swapped: state.swapped || swap }, special: false, swap };
  }
  const special = state.downSec !== null && !state.swapped;
  return { state: { downSec: null, swapped: false }, special, swap: false };
}
