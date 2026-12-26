import type { SavedPlace } from '../game/save';
import type { CityDef } from '../map/cities';
import { chunkGrid, cellRect } from '../map/chunks';
import { fitHouses } from '../map/fitHouses';
import { fitStreets } from '../map/fitStreets';
import { realHouses } from '../map/overture';
import { parseOverpass } from '../map/parseOverpass';
import { bboxAround, checkPlayable, fetchOverpass, type DownloadProgress } from '../map/places';
import { createSpatialIndex, type SpatialIndex } from '../map/spatial';
import type { MapData, Vec2 } from '../map/types';
import { STRINGS } from '../strings';

export type LoadedPlace = { city: CityDef; map: MapData; index: SpatialIndex };

/** The city entry for an Anywhere place (the square of map around it). */
export function placeCity(place: SavedPlace): CityDef {
  return { id: place.id, name: place.name, areaName: place.name, bbox: bboxAround(place.lat, place.lon), dataUrl: '', factsUrl: '' };
}

/** A failed load: `download` = couldn't fetch the map (try again later); `unplayable` = fetched, but not drivable here. */
export type PlaceFail = { fail: string; reason: 'download' | 'unplayable' };

/** While the server prepares the map the bar creeps toward this; the data received fills the rest. */
const WAIT_MAX_PCT = 30, WAIT_SEC = 15;
/** Never claims more than this before the download has really finished. */
const MAX_PCT = 95;
/** A typical Anywhere download (bytes): about two thirds of the bar's data share by then. */
const TYPICAL_BYTES = 2e6;

/**
 * How far along the download looks, 0–95. Map data comes without a size, so it's an estimate: time while the server
 * prepares the map, then the data received (easing, so a big map slows near the end instead of overshooting).
 * A size, when sent, is ignored: only a busy server's short error page has one, and it would fill the bar.
 */
export function estimatePercent(sec: number, p: DownloadProgress | null): number {
  const waited = WAIT_MAX_PCT * (1 - Math.exp(-sec / WAIT_SEC));
  if (!p) return Math.floor(waited);
  return Math.floor(waited + (MAX_PCT - waited) * (1 - Math.exp(-p.bytes / TYPICAL_BYTES)));
}

/** What's shown while a map downloads: the percent, then seconds or the size received (screens draw the bar). */
export function downloadStatus(name: string, sec: number, p: DownloadProgress | null, pct: number): string {
  // Megabytes once there's a megabyte, else kilobytes. (A size from the server is ignored, as in estimatePercent.)
  const size = (b: number) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
  const detail = !p ? STRINGS.mapPreparing(sec) : STRINGS.mapReceived(size(p.bytes), sec);
  return `${STRINGS.downloadingAround(name)} ${pct}%\n${detail}`;
}

/** Once the map is here, its real houses are waited for this long at most. */
const HOUSES_WAIT_MS = 4000;
/** The real houses OpenStreetMap lacks, over the whole of the map; none if they can't be had. */
async function housesFor(map: MapData, waitMs: number): Promise<Vec2[][]> {
  const g = chunkGrid(map), a = cellRect(g, 0, 0), b = cellRect(g, g.nx - 1, g.ny - 1);
  return realHouses.near(map.center, { x0: a.x0, y0: a.y0, x1: b.x1, y1: b.y1 }, waitMs).catch(() => []);
}

/** Download an Anywhere place from Overpass and check it's playable; on failure, the message to show. `log`: a message for the screen, with how far the download is (0–100) while it runs, for a progress bar. */
export async function loadPlace(place: SavedPlace, log: (m: string, pct?: number) => void): Promise<LoadedPlace | PlaceFail> {
  const city = placeCity(place);
  // Show the download moving: a seconds counter while the server works, then the size as it arrives.
  const t0 = Date.now();
  let progress: DownloadProgress | null = null, note = '', pct = 0;
  const show = () => {
    const sec = Math.floor((Date.now() - t0) / 1000);
    pct = Math.max(pct, estimatePercent((Date.now() - t0) / 1000, progress));   // a retried server never moves it back
    log(downloadStatus(place.name, sec, progress, pct) + (note ? `\n${note}` : ''), pct);
  };
  show();
  const ticker = setInterval(show, 250);
  // The houses are sent for at once, while the map server is at work.
  void housesFor(parseOverpass({ elements: [] }, city.bbox), 0);
  try {
    const json = await fetchOverpass(city.bbox, {
      log: m => { note = m; show(); },
      onProgress: p => { const first = !progress && p; progress = p; if (p) note = ''; if (first) show(); },
    });
    clearInterval(ticker);
    log(`${STRINGS.downloadingAround(place.name)} 100%\n${STRINGS.buildingMap}`, 100);
    // Let the screen show it before the (blocking) build.
    await new Promise(r => setTimeout(r, 30));
    const map = fitStreets(parseOverpass(json, city.bbox));
    const index = createSpatialIndex(map);
    const check = checkPlayable(map, index);
    if (!check.ok) return { fail: check.reason === 'roads' ? STRINGS.tooFewRoads : STRINGS.tooFewPlaces, reason: 'unplayable' };
    const houses = fitHouses(map, await housesFor(map, HOUSES_WAIT_MS));
    if (houses.length) map.houses = houses;
    return { city, map, index };
  } catch {
    clearInterval(ticker);
    return { fail: STRINGS.downloadFailed, reason: 'download' };
  }
}
