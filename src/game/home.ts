import { placeId } from '../map/places';
import { STRINGS } from '../strings';
import { addRecentPlace, loadSettings, writeSettings, type SaveData, type SavedPlace, type Settings } from './save';

/** Your own town, as the map to start with. */

/** Within this it's the same place: you keep what you explored there. */
const SAME_M = 1000;
/** To about 100 m: near enough for a map 2.5 km across, and never your doorstep. */
const rough = (v: number) => Math.round(v * 1000) / 1000;
export const stillHome = (h: Pick<SavedPlace, 'lat' | 'lon'>, lat: number, lon: number): boolean =>
  Math.hypot((lat - h.lat) * 110540, (lon - h.lon) * 111320 * Math.cos((lat * Math.PI) / 180)) <= SAME_M;

/** The place for where you are: the one you had, if it's close by. */
export function homeAt(lat: number, lon: number, places: readonly SavedPlace[] = []): SavedPlace {
  const had = places.find(p => p.name === STRINGS.myLocation && stillHome(p, lat, lon)); if (had) return had;
  const la = rough(lat), lo = rough(lon); return { id: placeId(la, lo), name: STRINGS.myLocation, lat: la, lon: lo };
}

/** Keeps it: the map to go on with now, and the first choice from now on. */
export function setHome(storage: Storage, save: SaveData, home: SavedPlace): SaveData {
  writeSettings(storage, { ...loadSettings(storage), home, askedHome: true });
  return { ...addRecentPlace(save, home), lastCity: home.id };
}

/** You've travelled: your town is `home` now. If you were playing in the old one, you go on here; anywhere else stays as it was. */
export function moveHome(storage: Storage, save: SaveData, home: SavedPlace): SaveData {
  const old = loadSettings(storage).home, s = setHome(storage, save, home);
  return save.lastCity === undefined || save.lastCity === old?.id ? s : { ...s, lastCity: save.lastCity };
}

/** Whether to ask for it: once, and only where the device can tell. */
export const asksHome = (s: Settings, able: boolean): boolean => able && !s.home && !s.askedHome;
