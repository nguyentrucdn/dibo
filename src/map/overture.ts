import type { Rect } from './parseOverpass';
import { makeProjection } from './project';
import type { LatLon, Vec2 } from './types';

/**
 * Real houses for any place in the world, seen from the air by Google and Microsoft, from Overture Maps' public map
 * tiles. That service promises nothing, so the game never depends on it: whatever isn't there in time is left out.
 */
export type TileHouse = { id: string; ring: number[][] };
/** The finest pieces there are: some 2.4 km across at the equator. */
const ZOOM = 14;
/** After a failure nothing new is asked for this long. */
const QUIET_MS = 60_000;
/** Pieces kept at hand (a few MB each at most). */
const KEEP = 16;

/** The pieces of the world's map over `rect` (metres around `center`), as "x/y". */
export function tilesOver(center: LatLon, rect: Rect): string[] {
  const p = makeProjection(center), nw = p.toLatLon(rect.x0, rect.y0), se = p.toLatLon(rect.x1, rect.y1), n = 2 ** ZOOM, out: string[] = [];
  const col = (lon: number) => Math.floor(((lon + 180) / 360) * n), row = (lat: number) => Math.max(0, Math.min(n - 1, Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)));
  for (let x = col(nw.lon); x <= col(se.lon); x++) for (let y = row(nw.lat); y <= row(se.lat); y++) out.push(`${((x % n) + n) % n}/${y}`);
  return out;
}

const span = (r: number[][]) => { const xs = r.map(p => p[0]), ys = r.map(p => p[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); };

export class HouseFinder {
  private tiles = new Map<string, { asked: Promise<void>; houses: TileHouse[] | null }>();
  private quietUntil = -Infinity;
  private waitMs: number; private now: () => number;

  constructor(private get: (tile: string) => Promise<TileHouse[]>, o: { waitMs?: number; now?: () => number } = {}) { this.waitMs = o.waitMs ?? 8000; this.now = o.now ?? Date.now; }

  /** The outlines whose middle is in `rect`, in metres from `center`: those that are here within `waitMs` (0 sends for them). Never fails. */
  async near(center: LatLon, rect: Rect, waitMs = this.waitMs): Promise<Vec2[][]> {
    const keys = tilesOver(center, rect), asked = keys.map(k => this.ask(k));
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.all(asked), new Promise<void>(r => { timer = setTimeout(r, waitMs); })]);
    clearTimeout(timer);
    // A house on a seam is in two pieces of the map, perhaps cut short in one: the larger is the whole of it.
    const whole = new Map<string, number[][]>();
    for (const k of keys) for (const h of this.tiles.get(k)?.houses ?? []) { const had = whole.get(h.id); if (!had || span(h.ring) > span(had)) whole.set(h.id, h.ring); }
    const p = makeProjection(center), out: Vec2[][] = [];
    for (const r of whole.values()) {
      const ring = r.map(([lon, lat]) => p.toLocal(lat, lon)), x = ring.reduce((s, q) => s + q.x, 0) / ring.length, y = ring.reduce((s, q) => s + q.y, 0) / ring.length;
      if (x >= rect.x0 && x < rect.x1 && y >= rect.y0 && y < rect.y1) out.push(ring);
    }
    return out;
  }

  private ask(key: string): Promise<void> {
    const had = this.tiles.get(key);
    if (had) { this.tiles.delete(key); this.tiles.set(key, had); return had.asked; }   // (Used just now: last to be dropped.)
    if (this.now() < this.quietUntil) return Promise.resolve();
    const tile: { asked: Promise<void>; houses: TileHouse[] | null } = { asked: Promise.resolve(), houses: null };
    tile.asked = this.get(key).then(h => { tile.houses = h; }, () => { this.tiles.delete(key); this.quietUntil = this.now() + QUIET_MS; });
    this.tiles.set(key, tile);
    if (this.tiles.size > KEEP) this.tiles.delete(this.tiles.keys().next().value!);
    return tile.asked;
  }
}

/** The one the game uses. (The reader of those tiles is only downloaded when it's needed.) */
export const realHouses = new HouseFinder(async k => { const [x, y] = k.split('/').map(Number); return (await import('./overtureTiles')).fetchTile(ZOOM, x, y); });
