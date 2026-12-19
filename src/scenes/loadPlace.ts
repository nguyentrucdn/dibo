import type { SavedPlace } from '../game/save';
import type { CityDef } from '../map/cities';
import { parseOverpass } from '../map/parseOverpass';
import { bboxAround, checkPlayable, fetchOverpass } from '../map/places';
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

export async function loadPlace(place: SavedPlace, log: (m: string) => void): Promise<LoadedPlace | PlaceFail> {
  const city = placeCity(place);
  try {
    const json = await fetchOverpass(city.bbox, { log });
    const map = parseOverpass(json, city.bbox);
    const index = createSpatialIndex(map);
    const check = checkPlayable(map, index);
    if (!check.ok) return { fail: check.reason === 'roads' ? STRINGS.tooFewRoads : STRINGS.tooFewPlaces, reason: 'unplayable' };
    return { city, map, index };
  } catch {
    return { fail: STRINGS.downloadFailed, reason: 'download' };
  }
}
