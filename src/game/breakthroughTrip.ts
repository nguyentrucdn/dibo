import { DEFAULT_SKILL, isSkill, type SkillId } from './abilities';
import { ITEM_CAPS, newCarry, type Carry } from './breakthrough';
import { CITIES } from '../map/cities';
import type { Rng } from './rng';
import type { SaveData, SavedPlace } from './save';
import { WORLD_PLACES } from '../map/worldPlaces';
import { VEHICLES, VEHICLE_IDS, type VehicleId } from './vehicles';

/**
 * A Breakthrough run between stages: what you carry, where you've been, and where you fly next — a built-in city or a
 * world place, half and half, never one you've had until you've had them all.
 */
export type BtNext = { city: string } | { place: SavedPlace };
export type BtSave = Carry & { visited: string[]; next: BtNext; /** Picked with the vehicle; it stays for the whole trip. */ skill: SkillId };

const idOf = (n: BtNext) => ('city' in n ? n.city : n.place.id);

export function pickNextStop(visited: readonly string[], rng: Rng, cityIds: readonly string[]): BtNext {
  let cities = cityIds.filter(id => !visited.includes(id));
  let places = WORLD_PLACES.filter(p => !visited.includes(p.id));
  if (!cities.length && !places.length) { cities = [...cityIds]; places = [...WORLD_PLACES]; }
  const useCity = cities.length > 0 && (places.length === 0 || rng() < 0.5);
  return useCity ? { city: cities[Math.floor(rng() * cities.length)] } : { place: places[Math.floor(rng() * places.length)] };
}

export const startBtTrip = (vehicle: VehicleId, rng: Rng, cityIds: readonly string[], skill: SkillId = DEFAULT_SKILL): BtSave =>
  ({ ...newCarry(vehicle), skill, visited: [], next: pickNextStop([], rng, cityIds) });

export type StageOutcome = { over: false; trip: BtSave } | { over: true; trip: undefined; reached: number; zaps: number };

/** After a stage: cleared = carry on to a new city; knocked out = the run is over. */
export function afterStage(t: BtSave, now: Carry, won: boolean, rng: Rng, cityIds: readonly string[]): StageOutcome {
  if (!won) return { over: true, trip: undefined, reached: now.stage, zaps: now.zaps };
  const all = [...cityIds, ...WORLD_PLACES.map(p => p.id)];
  let visited = [...t.visited, idOf(t.next)];
  if (all.every(id => visited.includes(id))) visited = [idOf(t.next)];
  const { vehicle, hearts, weapon, engine, shield, zaps } = now;
  return { over: false, trip: { vehicle, hearts, weapon, engine, shield, zaps, skill: t.skill, stage: now.stage + 1, visited, next: pickNextStop(visited, rng, cityIds) } };
}

/** Keep the best run: most stages cleared, then most zapped. */
export function recordBreakthrough(s: SaveData, stages: number, zaps: number): { save: SaveData; isNewBest: boolean } {
  const b = s.breakthroughBest;
  const better = !b || stages > b.stages || (stages === b.stages && zaps > b.zaps);
  return better ? { save: { ...s, breakthroughBest: { stages, zaps } }, isNewBest: true } : { save: s, isNewBest: false };
}

/** Stages beyond this aren't believable in a saved run. */
export const MAX_STAGE = 999;

/**
 * A saved run read back from storage, or undefined if it isn't a valid one. Values are held to what the game allows,
 * and a run heading for a built-in city the game no longer has flies to one it does.
 */
export function cleanBtSave(v: unknown, cityIds: readonly string[] = CITIES.map(c => c.id)): BtSave | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const t = v as Record<string, unknown>, n = t.next as Record<string, unknown> | null;
  const int = (x: unknown, min: number) => Number.isInteger(x) && (x as number) >= min;
  const place = (p: unknown) => {
    const q = p as Record<string, unknown> | null;
    return typeof q === 'object' && q !== null && typeof q.id === 'string' && typeof q.name === 'string' && Number.isFinite(q.lat) && Number.isFinite(q.lon);
  };
  const ok = VEHICLE_IDS.includes(t.vehicle as VehicleId) && int(t.stage, 1) && int(t.hearts, 1) && int(t.weapon, 1) && int(t.engine, 0) &&
    int(t.shield, 0) && int(t.zaps, 0) && Array.isArray(t.visited) && t.visited.every(x => typeof x === 'string') &&
    typeof n === 'object' && n !== null && (('city' in n) !== ('place' in n)) && (typeof n.city === 'string' || place(n.place));
  if (!ok || cityIds.length === 0) return undefined;
  const r = v as BtSave;
  const next: BtNext = 'city' in r.next && !cityIds.includes(r.next.city) ? { city: cityIds.find(id => !r.visited.includes(id)) ?? cityIds[0] } : r.next;
  return {
    ...r, next, skill: isSkill(t.skill) ? t.skill : DEFAULT_SKILL,
    stage: Math.min(MAX_STAGE, r.stage), hearts: Math.min(VEHICLES[r.vehicle].hearts + ITEM_CAPS.hearts, r.hearts),
    weapon: Math.min(ITEM_CAPS.weapon, r.weapon), engine: Math.min(ITEM_CAPS.engine, r.engine), shield: Math.min(ITEM_CAPS.shield, r.shield),
  };
}

/** A short name for where you're flying: the city, without the district. */
export const nextName = (n: BtNext, cityName: (id: string) => string) => ('city' in n ? cityName(n.city) : n.place.name.split(' · ')[0]);

/** A world place wouldn't download: a built-in city instead (they ship with the game), one you haven't had if possible. */
export function cityInstead(visited: readonly string[], rng: Rng, cityIds: readonly string[]): BtNext {
  const fresh = cityIds.filter(id => !visited.includes(id)), pool = fresh.length ? fresh : cityIds;
  return { city: pool[Math.floor(rng() * pool.length)] };
}

/** Trying a stage again after a knock-out: as it began, but with at least the vehicle's own hearts (never stuck on 1). */
export const retryRun = (t: BtSave): BtSave => ({ ...t, hearts: Math.max(t.hearts, VEHICLES[t.vehicle].hearts) });
