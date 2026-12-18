import type { QuestKind } from './quests/types';
import type { Rng } from './rng';
export type SaveData = {
  version: 1; coins: number; level: number; runs: number; fog: Record<string, string[]>;
  /** Explored % per city, for the menu (added after milestone 1, so optional). */
  explored?: Record<string, number>;
  lastCity?: string;
  /** Places picked with "Anywhere", newest first (max 5). */
  places?: SavedPlace[];
  /** Longest combo chain per city/place. */
  bestChain?: Record<string, number>;
};
export type SavedPlace = { id: string; name: string; lat: number; lon: number };

export const SAVE_KEY = 'dibo.save';
export const defaultSave = (): SaveData => ({ version: 1, coins: 0, level: 1, runs: 0, fog: {} });
export const levelFor = (runs: number) => 1 + Math.floor(runs / 5);

function isSave(v: unknown): v is SaveData {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  return s.version === 1 && num(s.coins) && num(s.level) && num(s.runs) &&
    typeof s.fog === 'object' && s.fog !== null &&
    Object.values(s.fog).every(a => Array.isArray(a) && a.every(k => typeof k === 'string')) &&
    (s.explored === undefined || (typeof s.explored === 'object' && s.explored !== null && Object.values(s.explored).every(num))) &&
    (s.lastCity === undefined || typeof s.lastCity === 'string') &&
    (s.bestChain === undefined || (typeof s.bestChain === 'object' && s.bestChain !== null && Object.values(s.bestChain).every(num))) &&
    (s.places === undefined || (Array.isArray(s.places) && s.places.every(p =>
      typeof p === 'object' && p !== null && typeof p.id === 'string' && typeof p.name === 'string' && num(p.lat) && num(p.lon))));
}

export function loadSave(storage: Storage): SaveData {
  try {
    const raw = storage.getItem(SAVE_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return isSave(v) ? v : defaultSave();
  } catch {
    return defaultSave();
  }
}

export function writeSave(storage: Storage, s: SaveData): void {
  try { storage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode / quota: progress just isn't kept */ }
}

export function applyRun(s: SaveData, cityId: string, coins: number, fogKeys: string[], exploredPct: number): SaveData {
  const runs = s.runs + 1;
  return {
    ...s, coins: s.coins + coins, runs, level: levelFor(runs),
    fog: { ...s.fog, [cityId]: fogKeys },
    explored: { ...s.explored, [cityId]: exploredPct },
    lastCity: cityId,
  };
}

/** The city the Continue button should open, or null if there is nothing to continue. */
export function continueCity(s: SaveData, cityIds: readonly string[]): string | null {
  if (s.runs === 0) return null;
  if (s.lastCity) return cityIds.includes(s.lastCity) || s.places?.some(p => p.id === s.lastCity) ? s.lastCity : null;
  // Saves from before lastCity existed: pick up wherever you've already explored.
  return cityIds.find(id => (s.fog[id]?.length ?? 0) > 0) ?? null;
}

const MAX_PLACES = 5;
export function addRecentPlace(s: SaveData, place: SavedPlace): SaveData {
  return { ...s, places: [place, ...(s.places ?? []).filter(p => p.id !== place.id)].slice(0, MAX_PLACES) };
}

/** Preferences live apart from progress, so New game doesn't reset them. */
export type QuestChoice = QuestKind | 'surprise';
export type Settings = { view: 'map' | 'follow'; quest: QuestChoice };
export const SETTINGS_KEY = 'dibo.settings';
const QUEST_KINDS: QuestKind[] = ['classic', 'batch', 'combo', 'fight'];
const QUEST_CHOICES: readonly string[] = [...QUEST_KINDS, 'surprise'];

/** Each field falls back on its own, so an unknown quest never costs you your view choice. */
export function loadSettings(storage: Storage): Settings {
  let v: Record<string, unknown> = {};
  try {
    const raw: unknown = JSON.parse(storage.getItem(SETTINGS_KEY) ?? 'null');
    if (raw && typeof raw === 'object') v = raw as Record<string, unknown>;
  } catch { /* defaults */ }
  return {
    view: v.view === 'follow' ? 'follow' : 'map',
    quest: typeof v.quest === 'string' && QUEST_CHOICES.includes(v.quest) ? (v.quest as QuestChoice) : 'classic',
  };
}

export function writeSettings(storage: Storage, s: Settings): void {
  try { storage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* not kept */ }
}

/** Surprise me = a different quest each run. */
export const resolveQuest = (choice: QuestChoice, rng: Rng): QuestKind =>
  choice === 'surprise' ? QUEST_KINDS[Math.floor(rng() * QUEST_KINDS.length)] : choice;

export function recordChain(s: SaveData, cityId: string, chain: number): { save: SaveData; best: number; isNewBest: boolean } {
  const prev = s.bestChain?.[cityId] ?? 0;
  if (chain <= prev) return { save: s, best: prev, isNewBest: false };
  return { save: { ...s, bestChain: { ...s.bestChain, [cityId]: chain } }, best: chain, isNewBest: true };
}
