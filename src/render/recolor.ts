/** Other colours for the hand-drawn art, by rewriting its #rrggbb codes (black, white and grey stay as they are). */
type RGB = [number, number, number];
const parse = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const code = (c: number[]) => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const chroma = (c: RGB) => Math.max(...c) - Math.min(...c);
const each = (svg: string, f: (hex: string) => string) => svg.replace(/#[0-9a-f]{6}\b/gi, f);

function hueOf([r, g, b]: RGB): number {
  const hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
  if (!d) return 0;
  return 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4);
}
/** The same lightness and strength of colour as `c`, at `hue` degrees. */
function atHue(c: RGB, hue: number): string {
  const hi = Math.max(...c), lo = Math.min(...c), h = ((hue % 360) + 360) % 360 / 60, x = lo + (hi - lo) * (1 - Math.abs((h % 2) - 1));
  return code([[hi, x, lo], [x, hi, lo], [lo, hi, x], [lo, x, hi], [x, lo, hi], [hi, lo, x]][Math.floor(h)]);
}

/** `hex` turned `deg` degrees round the colour wheel. */
export const shiftHue = (hex: string, deg: number): string => { const c = parse(hex); return chroma(c) === 0 ? hex : atHue(c, hueOf(c) + deg); };

const CHEEKS = '#ff6f91';
export const recolor = (svg: string, deg: number): string => each(svg, h => (h.toLowerCase() === CHEEKS ? h : shiftHue(h, deg)));
/** Everything coloured becomes gold: darks bronze, lights pale gold. */
export const gild = (svg: string): string => each(svg, h => {
  const c = parse(h), l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
  if (chroma(c) < 14 || h.toLowerCase() === CHEEKS) return h;
  return code(l < 0.5 ? [90 + 300 * l, 50 + 255 * l, 10 + 20 * l] : [240 + 15 * (l - 0.5) * 2, 178 + 70 * (l - 0.5) * 2, 20 + 180 * (l - 0.5) * 2]);
});

/** Paints for the machines after forest (as drawn): desert sand and night blue, mixed into everything but the bright signal colours. */
const PAINT: (RGB | null)[] = [null, [214, 170, 104], [44, 62, 100]];
const SIGNAL = 110;
export function paintMachine(svg: string, skin: number): string {
  const p = PAINT[skin];
  if (!p) return svg;
  return each(svg, h => {
    const c = parse(h), l = Math.max(...c);
    // Outlines and highlights keep the shape readable.
    if (chroma(c) >= SIGNAL || l < 45 || Math.min(...c) > 235) return h;
    const k = 0.5, shade = 0.55 + (0.75 * l) / 255;
    return code(c.map((v, i) => v * (1 - k) + p[i] * shade * k));
  });
}
