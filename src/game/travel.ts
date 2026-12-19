import type { QuestKind } from './quests/types';
import type { Rng } from './rng';
import type { SavedPlace } from './save';

/**
 * Travel the world: each city has 5 levels, one quest each. Win a level to unlock the next; beat level 5 and you fly
 * on to a new city picked from WORLD_PLACES (never one you've seen until you've seen them all). Every city done makes
 * the next harder, and the weather wilder.
 */
export const TRAVEL_LEVELS: QuestKind[] = ['classic', 'batch', 'taxi', 'pup', 'fight'];
export const LEVELS_PER_CITY = TRAVEL_LEVELS.length;

/** The trip so far: where you are, which level is next there, how many cities are done, and where you've been. */
export type TravelSave = { place: SavedPlace; level: number; cities: number; visited: string[] };

const P = (id: string, name: string, lat: number, lon: number): SavedPlace => ({ id: `w-${id}`, name, lat, lon });
/** Walkable town centres around the world, each loaded like an Anywhere place. */
export const WORLD_PLACES: SavedPlace[] = [
  P('paris-marais', 'Paris · Le Marais', 48.8575, 2.358),
  P('rome-trastevere', 'Rome · Trastevere', 41.8897, 12.4695),
  P('barcelona-gotic', 'Barcelona · Gothic Quarter', 41.3833, 2.1767),
  P('prague-old-town', 'Prague · Old Town', 50.087, 14.4208),
  P('vienna-innere-stadt', 'Vienna · Innere Stadt', 48.2085, 16.3721),
  P('istanbul-sultanahmet', 'Istanbul · Sultanahmet', 41.0082, 28.9784),
  P('kyoto-gion', 'Kyoto · Gion', 35.0037, 135.7756),
  P('tokyo-asakusa', 'Tokyo · Asakusa', 35.7148, 139.7967),
  P('seoul-insadong', 'Seoul · Insadong', 37.574, 126.985),
  P('bangkok-old-town', 'Bangkok · Old Town', 13.7525, 100.4935),
  P('singapore-chinatown', 'Singapore · Chinatown', 1.283, 103.844),
  P('hong-kong-central', 'Hong Kong · Central', 22.282, 114.158),
  P('taipei-ximending', 'Taipei · Ximending', 25.042, 121.507),
  P('saigon-district-1', 'Ho Chi Minh City · District 1', 10.776, 106.701),
  P('mexico-city-centro', 'Mexico City · Centro', 19.4326, -99.1332),
  P('new-york-greenwich', 'New York · Greenwich Village', 40.7336, -74.0027),
  P('san-francisco-mission', 'San Francisco · Mission', 37.7599, -122.4148),
  P('buenos-aires-san-telmo', 'Buenos Aires · San Telmo', -34.6211, -58.3731),
  P('rio-lapa', 'Rio de Janeiro · Lapa', -22.9133, -43.18),
  P('lima-centro', 'Lima · Centro', -12.0464, -77.0302),
  P('cusco', 'Cusco · Centro', -13.517, -71.9785),
  P('havana-vieja', 'Havana · Habana Vieja', 23.138, -82.35),
  P('cape-town-city-bowl', 'Cape Town · City Bowl', -33.9249, 18.4241),
  P('cairo-downtown', 'Cairo · Downtown', 30.0478, 31.244),
  P('fez-medina', 'Fez · Medina', 34.064, -4.973),
  P('marrakesh-medina', 'Marrakesh · Medina', 31.6258, -7.9891),
  P('mumbai-fort', 'Mumbai · Fort', 18.933, 72.834),
  P('jaipur-old-city', 'Jaipur · Old City', 26.9239, 75.8267),
  P('kathmandu-thamel', 'Kathmandu · Thamel', 27.715, 85.312),
  P('sydney-surry-hills', 'Sydney · Surry Hills', -33.886, 151.211),
  P('melbourne-cbd', 'Melbourne · CBD', -37.8136, 144.9631),
  P('wellington', 'Wellington · Te Aro', -41.2935, 174.7762),
  P('edinburgh-old-town', 'Edinburgh · Old Town', 55.95, -3.19),
  P('london-soho', 'London · Soho', 51.5136, -0.1365),
  P('dublin-temple-bar', 'Dublin · Temple Bar', 53.3455, -6.264),
  P('copenhagen-indre-by', 'Copenhagen · Indre By', 55.679, 12.576),
  P('stockholm-gamla-stan', 'Stockholm · Södermalm', 59.316, 18.072),
  P('berlin-kreuzberg', 'Berlin · Kreuzberg', 52.499, 13.403),
  P('porto-ribeira', 'Porto · Baixa', 41.146, -8.611),
  P('seville-santa-cruz', 'Seville · Santa Cruz', 37.386, -5.99),
  P('athens-plaka', 'Athens · Plaka', 37.972, 23.73),
  P('montreal-plateau', 'Montreal · Plateau', 45.523, -73.581),
  P('quebec-old', 'Quebec City · Old Quebec', 46.812, -71.206),
  P('nairobi-cbd', 'Nairobi · CBD', -1.2841, 36.8155),
];

/** A place not yet visited (and not `except`); once all have been seen, the list starts over (remembering only `except`). */
function pickPlace(visited: readonly string[], except: string | null, rng: Rng): { place: SavedPlace; visited: string[] } {
  let pool = WORLD_PLACES.filter(p => !visited.includes(p.id) && p.id !== except);
  let kept = [...visited];
  if (!pool.length) { pool = WORLD_PLACES.filter(p => p.id !== except); kept = except ? [except] : []; }
  return { place: pool[Math.floor(rng() * pool.length)], visited: kept };
}

export function startTrip(rng: Rng): TravelSave {
  return { place: pickPlace([], null, rng).place, level: 1, cities: 0, visited: [] };
}

export const travelQuest = (t: TravelSave): QuestKind => TRAVEL_LEVELS[Math.min(LEVELS_PER_CITY, Math.max(1, t.level)) - 1];
/** The quest difficulty: one step per city done, half a step per level. */
export const travelEnvLevel = (t: TravelSave) => 1 + t.cities + Math.floor((t.level - 1) / 2);
/** How wild the weather gets. */
export const travelSeverity = (t: TravelSave) => t.cities + t.level - 1;

export type LevelOutcome = { travel: TravelSave; outcome: 'retry' | 'next' | 'city'; next?: SavedPlace };

/** After a level: lost = play it again; won = the next level, or (after the last) the city is done and you fly on. */
export function afterLevel(t: TravelSave, won: boolean, rng: Rng): LevelOutcome {
  if (!won) return { travel: t, outcome: 'retry' };
  if (t.level < LEVELS_PER_CITY) return { travel: { ...t, level: t.level + 1 }, outcome: 'next' };
  const { place, visited } = pickPlace([...t.visited, t.place.id], t.place.id, rng);
  return { travel: { place, level: 1, cities: t.cities + 1, visited }, outcome: 'city', next: place };
}

/** A place that wouldn't load (no data, not playable): go somewhere else instead, from level 1. */
export function skipPlace(t: TravelSave, rng: Rng): TravelSave {
  const { place, visited } = pickPlace([...t.visited, t.place.id], t.place.id, rng);
  return { ...t, place, level: 1, visited };
}

/** A trip read back from storage, or undefined if it's not a valid one. */
export function cleanTravel(v: unknown): TravelSave | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const t = v as Record<string, unknown>, p = t.place as Record<string, unknown> | null;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  const ok = typeof p === 'object' && p !== null && typeof p.id === 'string' && typeof p.name === 'string' && num(p.lat) && num(p.lon) &&
    Number.isInteger(t.level) && (t.level as number) >= 1 && (t.level as number) <= LEVELS_PER_CITY && num(t.cities) && (t.cities as number) >= 0 &&
    Array.isArray(t.visited) && t.visited.every(x => typeof x === 'string');
  return ok ? (v as TravelSave) : undefined;
}
