import type { Area, Poi, Vec2 } from '../../map/types';
import { insideRing } from '../mapStyle';
import { facing, type Square } from './cityMesh';

/** What the map knows of shops, cafés and hotels: each has its own name over the door, on the house it is in or the nearest one. */
/** Shops are this wide in a wall (m); the wall is split into as many as fit. */
export const BAY_M = 4.1;
/** A place outside any house belongs to one this near (m). */
const NEAR_M = 14;

const has = (v: string | undefined, ...l: string[]) => v !== undefined && l.includes(v);
/** Which shop front it has (an index into street/shops.ts's SHOPS); null: no sign of a shop (a temple, a car park, a school). */
export function shopOf({ kind, tags: t }: Poi): number | null {
  if (kind === 'landmark') return null;
  if (has(t.amenity, 'cafe', 'bar', 'pub', 'ice_cream') || has(t.shop, 'coffee', 'tea')) return 1;
  if (has(t.amenity, 'restaurant', 'fast_food', 'food_court')) return 0;
  if (has(t.shop, 'greengrocer', 'farm')) return 3;
  if (has(t.amenity, 'pharmacy', 'dentist', 'clinic', 'doctors') || has(t.shop, 'chemist', 'optician', 'medical_supply')) return 4;
  if (has(t.shop, 'bakery', 'pastry', 'confectionery')) return 5;
  if (has(t.shop, 'florist', 'garden_centre')) return 6;
  if (has(t.shop, 'motorcycle', 'motorcycle_repair', 'car_repair', 'bicycle', 'tyres', 'hardware') || has(t.amenity, 'motorcycle_rental', 'bicycle_rental')) return 7;
  if (has(t.shop, 'books', 'stationery', 'copyshop') || t.amenity === 'library') return 9;
  if (has(t.shop, 'clothes', 'shoes', 'boutique', 'jewelry', 'cosmetics', 'beauty', 'hairdresser', 'fashion_accessories', 'bag', 'tailor', 'fabric', 'electronics', 'mobile_phone', 'gift', 'art')) return 8;
  if (t.shop) return 2;
  if (has(t.tourism, 'hotel', 'hostel', 'guest_house', 'motel', 'apartment', 'gallery') || has(t.amenity, 'bank', 'post_office', 'cinema', 'nightclub', 'bureau_de_change', 'spa')) return 8;
  return kind === 'food' ? 0 : null;
}
/** A building's ring the way its walls are counted: clockwise on screen. */
export const wallsOf = (a: Area): Vec2[] => (a.ring.reduce((s, p, i) => { const n = a.ring[(i + 1) % a.ring.length]; return s + p.x * n.y - n.x * p.y; }, 0) > 0 ? a.ring : [...a.ring].reverse());
/** Whose name goes over which shop: `building:wall:bay`, by the walls that face a street. */
export function signsOf(s: Pick<Square, 'buildings' | 'roads' | 'rect' | 'places'>): Map<string, Poi> {
  const out = new Map<string, Poi>(), list = (s.places ?? []).filter(p => shopOf(p) !== null); if (!list.length) return out;
  const looks = facing(s.roads), CELL = 30, cells = new Map<string, Area[]>(), cell = (v: number) => Math.floor(v / CELL);
  for (const a of s.buildings) if (!a.low) { const xs = a.ring.map(p => p.x), ys = a.ring.map(p => p.y); for (let x = cell(Math.min(...xs) - NEAR_M); x <= cell(Math.max(...xs) + NEAR_M); x++) for (let y = cell(Math.min(...ys) - NEAR_M); y <= cell(Math.max(...ys) + NEAR_M); y++) { const k = `${x},${y}`, l = cells.get(k); if (l) l.push(a); else cells.set(k, [a]); } }
  for (const p of list) {
    const near = cells.get(`${cell(p.pos.x)},${cell(p.pos.y)}`) ?? [], own = near.find(a => insideRing(a.ring, p.pos)), { rect: q } = s;
    if (!own && !(p.pos.x >= q.x0 && p.pos.x < q.x1 && p.pos.y >= q.y0 && p.pos.y < q.y1)) continue;   // (the next square's)
    let best: string | null = null, least = own ? 40 : NEAR_M;
    for (const a of own ? [own] : near) wallsOf(a).forEach((c, i, ring) => {
      const e = ring[(i + 1) % ring.length], len = Math.hypot(e.x - c.x, e.y - c.y); if (len < 2.6) return;
      const u = { x: (e.x - c.x) / len, y: (e.y - c.y) / len }; if (!looks({ x: (c.x + e.x) / 2, y: (c.y + e.y) / 2 }, { x: u.y, y: -u.x })) return;
      const n = Math.max(1, Math.round(len / BAY_M)); for (let k = 0; k < n; k++) { const m = ((k + 0.5) / n) * len, d = Math.hypot(c.x + u.x * m - p.pos.x, c.y + u.y * m - p.pos.y), key = `${a.id}:${i}:${k}`; if (d < least && !out.has(key)) { least = d; best = key; } }
    });
    if (best) out.set(best, p);
  }
  return out;
}
