type P = { x: number; y: number };
/** Goal arrows circle the scooter this far out (px), and reach this far from their own middle. */
export const ARROW_R = 66, ARROW_TIP = 14;
const GAP = 4, EDGE = 4;

/**
 * Where the middle of an arrow's label (w × h) goes: straight out from the arrow, as near as it can be without touching
 * it, plus `push`. Where that would leave the screen it sits above or below the arrow instead.
 */
export function labelAt(scooter: P, angle: number, w: number, h: number, screenW: number, push = 0): P {
  const ux = Math.cos(angle), uy = Math.sin(angle), clear = ARROW_TIP + GAP;
  // From the arrow's middle: `near` is still too close, `far` is surely clear.
  let near = 0, far = clear + (w + h) / 2;
  for (let i = 0; i < 12; i++) { const m = (near + far) / 2; if (Math.hypot(Math.max(0, m * Math.abs(ux) - w / 2), Math.max(0, m * Math.abs(uy) - h / 2)) < clear) near = m; else far = m; }
  const d = ARROW_R + far + push, x = scooter.x + ux * d, on = Math.max(w / 2 + EDGE, Math.min(screenW - w / 2 - EDGE, x));
  if (on === x) return { x, y: scooter.y + uy * d };
  return { x: on, y: scooter.y + uy * ARROW_R + (uy < 0 ? -1 : 1) * (clear + h / 2 + push) };
}
