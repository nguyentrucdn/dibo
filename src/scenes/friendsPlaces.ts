import type { SaveData, SavedPlace, Settings } from '../game/save';
import { CITIES, type CityDef } from '../map/cities';
import { STRINGS } from '../strings';

/** Where a game with friends can be, besides anywhere you search for: your own town, places you've played, and the built-in cities. */
export function placeChoices(save: Pick<SaveData, 'places'>, settings: Pick<Settings, 'home'>): { home?: SavedPlace; recent: SavedPlace[]; cities: readonly CityDef[] } {
  const { home } = settings;
  return { home, recent: (save.places ?? []).filter(p => p.id !== home?.id), cities: CITIES };
}

/** The place as your friends see it: “My location” would be theirs, so it says whose it is. */
export const forFriends = (place: SavedPlace, host: string): SavedPlace => (place.name === STRINGS.myLocation ? { ...place, name: STRINGS.mpTownOf(host) } : place);
