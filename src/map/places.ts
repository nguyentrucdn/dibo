import type { BBox, MapData } from './types';
import type { SpatialIndex } from './spatial';
import { createOrder } from '../game/orders';
import { createRng } from '../game/rng';
import { poiTarget } from '../game/quests/common';

/**
 * Side of the square played around a picked point (about 6 km²). Bigger is too much for phones (the drawn map
 * outgrows the GPU budget) and for the map server in dense city centres (it times out).
 */
export const PLACE_SIZE_M = 2500;
const M_PER_DEG_LAT = 110540, M_PER_DEG_LON = 111320;   // same constants as the projection

export function bboxAround(lat: number, lon: number, sizeM = PLACE_SIZE_M): BBox {
  const dLat = sizeM / 2 / M_PER_DEG_LAT;
  const dLon = sizeM / 2 / (M_PER_DEG_LON * Math.cos((lat * Math.PI) / 180));
  return { south: lat - dLat, west: lon - dLon, north: lat + dLat, east: lon + dLon };
}

/** Rounded to ~10 m so picking the same spot again finds your progress. */
export const placeId = (lat: number, lon: number) => `place:${lat.toFixed(4)},${lon.toFixed(4)}`;

export type PlaceHit = { name: string; detail: string; lat: number; lon: number };

/** Nominatim search results → short names; anything malformed is skipped. */
export function parseSearchResults(json: unknown): PlaceHit[] {
  if (!Array.isArray(json)) return [];
  const out: PlaceHit[] = [];
  for (const r of json) {
    if (typeof r !== 'object' || r === null) continue;
    const { display_name, lat, lon } = r as Record<string, unknown>;
    const la = Number(lat), lo = Number(lon);
    if (typeof display_name !== 'string' || !Number.isFinite(la) || !Number.isFinite(lo)) continue;
    const [name, ...rest] = display_name.split(',').map(s => s.trim());
    out.push({ name, detail: rest.join(', '), lat: la, lon: lo });
  }
  return out;
}

export async function searchPlaces(q: string): Promise<PlaceHit[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`search ${res.status}`);
  return parseSearchResults(await res.json());
}

export function overpassQuery(b: BBox): string {
  const s = `${b.south},${b.west},${b.north},${b.east}`;
  return `[out:json][timeout:90];
(
  way[highway](${s});
  way[building](${s});
  way[natural=water](${s}); way[leisure~"^(park|garden)$"](${s});
  node[natural=tree](${s}); way[natural=tree_row](${s});
  relation[type=multipolygon][natural=water](${s}); relation[type=multipolygon][leisure=park](${s});
  nwr[name][~"^(shop|amenity|tourism|historic)$"~"."](${s});
);
(._;>;);
out body;`;
}

/** Public Overpass servers; the main one is often at capacity, so the others are tried in turn. */
export const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

type FetchOpts = {
  /** Rounds over all mirrors before giving up. */
  maxAttempts?: number;
  log?: (msg: string) => void;
  /** Bytes of the map received so far, and the full size when the server says it; `null` when a server is (re)tried. */
  onProgress?: (p: DownloadProgress | null) => void;
  headers?: Record<string, string>;
  fetchFn?: (url: string, init: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
};

export type DownloadProgress = { bytes: number; total?: number };

/** Read a response as it arrives, reporting progress; then parse it. */
async function readJson(res: Response, onProgress?: (p: DownloadProgress) => void): Promise<unknown> {
  const reader = onProgress && res.body?.getReader();
  if (!reader) return res.json();
  const size = Number(res.headers.get('Content-Length'));
  const total = Number.isFinite(size) && size > 0 ? size : undefined;
  const parts: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    bytes += value.length;
    onProgress(total ? { bytes, total } : { bytes });
  }
  const all = new Uint8Array(bytes);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  return JSON.parse(new TextDecoder().decode(all));
}

/** Ask each mirror in turn; only when all are busy, wait (5 s, 10 s, …) and go round again. */
export async function fetchOverpass(b: BBox, opts: FetchOpts = {}): Promise<unknown> {
  const {
    maxAttempts = 3, log = () => {}, headers = {}, onProgress,
    fetchFn = (u, i) => fetch(u, i), sleep = ms => new Promise(r => setTimeout(r, ms)),
  } = opts;
  const body = 'data=' + encodeURIComponent(overpassQuery(b));
  let last = '';
  for (let round = 1, wait = 5; ; round++, wait *= 2) {
    for (const url of OVERPASS_MIRRORS) {
      onProgress?.(null);
      try {
        const res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body });
        if (res.ok) return await readJson(res, onProgress);
        last = `HTTP ${res.status}`;
        if (res.status === 400) throw new Error('Overpass rejected the query');   // same query fails everywhere
      } catch (e) {
        if (e instanceof Error && e.message === 'Overpass rejected the query') throw e;
        last = e instanceof Error ? e.message : String(e);
      }
    }
    if (round >= maxAttempts) throw new Error(`Overpass unavailable (${last})`);
    log(`Map servers busy, retrying in ${wait}s…`);
    await sleep(wait * 1000);
  }
}

const MIN_ROAD_M = 500;

/** Enough streets to drive, and enough reachable shops for an order? */
export function checkPlayable(map: MapData, index: SpatialIndex): { ok: true } | { ok: false; reason: 'roads' | 'places' } {
  let roadM = 0;
  for (const r of map.roads) for (let i = 0; i + 1 < r.pts.length; i++) roadM += Math.hypot(r.pts[i + 1].x - r.pts[i].x, r.pts[i + 1].y - r.pts[i].y);
  if (roadM < MIN_ROAD_M) return { ok: false, reason: 'roads' };
  try {
    createOrder(map, createRng(1), p => poiTarget(index, p) !== null);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'places' };
  }
}
