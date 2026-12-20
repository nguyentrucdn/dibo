import type { SavedPlace } from '../game/save';
import type { CityDef } from '../map/cities';
import { parseOverpass } from '../map/parseOverpass';
import { bboxAround, checkPlayable, fetchOverpass, type DownloadProgress } from '../map/places';
import { createSpatialIndex, type SpatialIndex } from '../map/spatial';
import type { MapData } from '../map/types';
import { STRINGS } from '../strings';

export type LoadedPlace = { city: CityDef; map: MapData; index: SpatialIndex };

/** The city entry for an Anywhere place (the square of map around it). */
export function placeCity(place: SavedPlace): CityDef {
  return { id: place.id, name: place.name, areaName: place.name, bbox: bboxAround(place.lat, place.lon), dataUrl: '', factsUrl: '' };
}

/** Download an Anywhere place from Overpass and check it's playable; on failure, the message to show. */
/** A failed load: `download` = couldn't fetch the map (try again later); `unplayable` = fetched, but not drivable here. */
export type PlaceFail = { fail: string; reason: 'download' | 'unplayable' };

/** The line shown while a map downloads: seconds while the server prepares it, then the megabytes arriving. */
export function downloadStatus(name: string, sec: number, p: DownloadProgress | null): string {
  // Megabytes once there's a megabyte, else kilobytes (both numbers in the unit of the larger).
  const unit = (b: number) => (b >= 1e6 ? 'MB' : 'KB');
  const num = (b: number, u: string) => (u === 'MB' ? (b / 1e6).toFixed(1) : String(Math.round(b / 1e3)));
  const line = !p ? STRINGS.mapPreparing(sec)
    : p.total ? STRINGS.mapPercent(Math.min(100, Math.floor((p.bytes / p.total) * 100)), num(p.bytes, unit(p.total)), `${num(p.total, unit(p.total))} ${unit(p.total)}`)
    : STRINGS.mapReceived(`${num(p.bytes, unit(p.bytes))} ${unit(p.bytes)}`, sec);
  return `${STRINGS.downloadingAround(name)}\n${line}`;
}

export async function loadPlace(place: SavedPlace, log: (m: string) => void): Promise<LoadedPlace | PlaceFail> {
  const city = placeCity(place);
  // Show the download moving: a seconds counter while the server works, then the size as it arrives.
  const t0 = Date.now();
  let progress: DownloadProgress | null = null, note = '';
  const show = () => log(downloadStatus(place.name, Math.floor((Date.now() - t0) / 1000), progress) + (note ? `\n${note}` : ''));
  show();
  const ticker = setInterval(show, 250);
  try {
    const json = await fetchOverpass(city.bbox, {
      log: m => { note = m; show(); },
      onProgress: p => { const first = !progress && p; progress = p; if (p) note = ''; if (first) show(); },
    });
    clearInterval(ticker);
    log(STRINGS.buildingMap);
    // Let the screen show it before the (blocking) build.
    await new Promise(r => setTimeout(r, 30));
    const map = parseOverpass(json, city.bbox);
    const index = createSpatialIndex(map);
    const check = checkPlayable(map, index);
    if (!check.ok) return { fail: check.reason === 'roads' ? STRINGS.tooFewRoads : STRINGS.tooFewPlaces, reason: 'unplayable' };
    return { city, map, index };
  } catch {
    clearInterval(ticker);
    return { fail: STRINGS.downloadFailed, reason: 'download' };
  }
}
