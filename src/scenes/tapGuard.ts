type On = { on(ev: string, fn: () => void): unknown };

/**
 * Taps for a menu screen: a release counts only if the press began on this screen and didn't become a scroll.
 * Without it, the finger that opened a screen "taps" whatever lies under it when lifted.
 */
export function tapGuard(input: On) {
  let pressed = false, dragged = false;
  input.on('pointerdown', () => { pressed = true; dragged = false; });
  return {
    setDragged: (v: boolean) => { dragged = v; },
    tap: (obj: On, fn: () => void) => obj.on('pointerup', () => { if (pressed && !dragged) fn(); }),
  };
}
