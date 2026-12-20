import type { Vec2 } from '../map/types';

/**
 * The map's look, kept apart from the drawing so it can be tested: colours, how sharp to draw the map, and where
 * trees go in parks.
 */
export const MAP_COLORS = {
  ground: '#efe8d8', speck: '#e3dac6',
  sidewalk: '#e4dccd', curb: '#c9bfae',
  road: { major: '#7b818b', minor: '#8c919a', alley: '#b8ad99' }, roadEdge: '#5b6270', centreLine: '#f4f1e8',
  park: '#a9d18b', parkEdge: '#86b96a', tree: '#5f9e4a', treeDark: '#3f7a33', treeLight: '#8cc76c',
  water: '#7cbfe9', waterDeep: '#5aa6dc', waterEdge: '#4b8fc4', shore: '#d9ecf7',
  shadow: 'rgba(70, 52, 30, 0.32)', outline: 'rgba(60, 40, 25, 0.45)',
};

/** Warm, matching roof colours (terracotta, sand, cream, slate…) instead of a rainbow. */
export const ROOFS = ['#e7b48f', '#d9926f', '#f0d9b5', '#c98466', '#e9cf9c', '#b8c2c8', '#d8b09a', '#f2e4cc', '#cfa483', '#a9b4a0'];

const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
export const roofColor = (id: string) => ROOFS[hash(id) % ROOFS.length];

/** The most map pixels we keep on the GPU (4 bytes each: ~56 MB). */
export const MAP_PIXEL_BUDGET = 14_000_000;
/** Pixels per metre for a map of `areaM2` square metres: as sharp as the budget allows, between 1.4 and 3. */
export const pxPerMFor = (areaM2: number) => Math.max(1.4, Math.min(3, Math.sqrt(MAP_PIXEL_BUDGET / Math.max(1, areaM2))));

export function insideRing(ring: Vec2[], p: Vec2): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const ringArea = (ring: Vec2[]) => Math.abs(ring.reduce((s, a, i) => { const b = ring[(i + 1) % ring.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;

/** Trees for a park: about one per 120 m² (at most 60), placed the same way every time from the park's id. */
export function treesIn(ring: Vec2[], id: string): (Vec2 & { r: number })[] {
  const want = Math.min(60, Math.round(ringArea(ring) / 120));
  const xs = ring.map(p => p.x), ys = ring.map(p => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  let s = hash(id) || 1;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const out: (Vec2 & { r: number })[] = [];
  for (let tries = 0; out.length < want && tries < want * 20; tries++) {
    const p = { x: x0 + rnd() * w, y: y0 + rnd() * h };
    if (insideRing(ring, p)) out.push({ ...p, r: 1.8 + rnd() * 1.6 });
  }
  return out;
}
