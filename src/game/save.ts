import { isTipKind } from './firstMeeting';
import type { QuestKind } from './quests/types';
import type { Rng } from './rng';
import { isSkill, type SkillId } from './abilities';
import { cleanBtSave, type BtSave } from './breakthroughTrip';
export type SaveData = {
  version: 1; coins: number; level: number; runs: number; fog: Record<string, string[]>;
  /** Explored % per city, for the menu (added after milestone 1, so optional). */
  explored?: Record<string, number>;
  lastCity?: string;
  /** Places picked with "Anywhere", newest first (max 5). */
  places?: SavedPlace[];
  /** Longest combo chain per city/place. */
  bestChain?: Record<string, number>;
  /** Best street-race run per city/place: time, and which course it was on. */
  raceBest?: Record<string, RaceRecord>;
  /** Longest Survival run per city/place, seconds. */
  survivalBest?: Record<string, number>;
  /** Best Survival score per city/place. */
  survivalHigh?: Record<string, number>;
  /** Flight Survival's own records. */
  skyBest?: Record<string, number>;
  skyHigh?: Record<string, number>;
  /** Breakthrough: the run in progress, and the best run so far. */
  breakthrough?: BtSave;
  breakthroughBest?: { stages: number; zaps: number };
  /** Destroy the HQ: the level you've reached (1 at first), and the fastest win per city/place, seconds. */
  raidLevel?: number;
  raidBest?: Record<string, number>;
};
export type RaceRecord = { timeSec: number; course: string };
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
    (s.survivalBest === undefined || (typeof s.survivalBest === 'object' && s.survivalBest !== null && Object.values(s.survivalBest).every(num))) &&
    (s.bestChain === undefined || (typeof s.bestChain === 'object' && s.bestChain !== null && Object.values(s.bestChain).every(num))) &&
    (s.places === undefined || (Array.isArray(s.places) && s.places.every(p =>
      typeof p === 'object' && p !== null && typeof p.id === 'string' && typeof p.name === 'string' && num(p.lat) && num(p.lon))));
}

export function loadSave(storage: Storage): SaveData {
  try {
    const raw = storage.getItem(SAVE_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return isSave(v) ? cleanTrip(cleanRaid(cleanRaceBest(v))) : defaultSave();
  } catch {
    return defaultSave();
  }
}

const isRaceRecord = (r: unknown): r is RaceRecord => {
  if (typeof r !== 'object' || r === null) return false;
  const x = r as Record<string, unknown>;
  return typeof x.timeSec === 'number' && Number.isFinite(x.timeSec) && typeof x.course === 'string';
};

/** A broken trip is dropped on its own, like a bad race record. */
function cleanTrip(s: SaveData): SaveData {
  if (s.breakthrough !== undefined) {
    const run = cleanBtSave(s.breakthrough);
    if (run) s = { ...s, breakthrough: run };
    else { const { breakthrough: _b, ...rest } = s; s = rest; }
  }
  if (s.breakthroughBest !== undefined && !(Number.isInteger(s.breakthroughBest?.stages) && Number.isInteger(s.breakthroughBest?.zaps))) { const { breakthroughBest: _b, ...rest } = s; s = rest; }
  // (Travel the world is gone: older saves may still hold a trip.)
  const { travel: _trip, ...rest } = s as SaveData & { travel?: unknown };
  return rest;
}

/** Race records are a bonus: a bad one is dropped on its own, never costing the rest of the save. */
function cleanRaceBest(s: SaveData): SaveData {
  const rb: unknown = s.raceBest;
  if (rb === undefined) return s;
  const { raceBest: _drop, ...rest } = s;
  if (typeof rb !== 'object' || rb === null || Array.isArray(rb)) return rest;
  // (Older records also hold the path driven, which nothing uses any more.)
  const kept = Object.fromEntries(Object.entries(rb).filter(([, r]) => isRaceRecord(r)).map(([id, r]) => [id, { timeSec: r.timeSec, course: r.course }]));
  return { ...rest, raceBest: kept };
}

const cleanNumbers = (r: Record<string, number> | undefined) => (r && typeof r === 'object' && !Array.isArray(r) ? Object.fromEntries(Object.entries(r).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) : undefined);
/** Raid records and Survival's high scores likewise: only what makes sense is kept. */
function cleanRaid({ raidLevel, raidBest, survivalHigh, skyBest, skyHigh, ...rest }: SaveData): SaveData {
  const best = cleanNumbers(raidBest), high = cleanNumbers(survivalHigh), sb = cleanNumbers(skyBest), sh = cleanNumbers(skyHigh);
  return { ...rest, ...(Number.isInteger(raidLevel) && raidLevel! >= 1 ? { raidLevel } : {}), ...(best ? { raidBest: best } : {}), ...(high ? { survivalHigh: high } : {}), ...(sb ? { skyBest: sb } : {}), ...(sh ? { skyHigh: sh } : {}) };
}

/** A raid won on your own: on to the next level, and this city's fastest time. */
export function recordRaid(s: SaveData, cityId: string, sec: number): { save: SaveData; best: number; isNewBest: boolean; level: number } {
  const prev = s.raidBest?.[cityId], isNewBest = prev === undefined || sec < prev, best = isNewBest ? sec : prev, level = (s.raidLevel ?? 1) + 1;
  return { save: { ...s, raidLevel: level, raidBest: { ...s.raidBest, [cityId]: best } }, best, isNewBest, level };
}

/** Your best run on this exact course, or null (none yet, or it was on an older version of the course). */
export function bestRaceFor(s: SaveData, cityId: string, course: string): { timeSec: number } | null {
  const r = s.raceBest?.[cityId];
  return r && r.course === course ? { timeSec: r.timeSec } : null;
}

/** Keep a finished race if it's the first, faster, or the old record was on a different course. */
export function recordRace(s: SaveData, cityId: string, course: string, timeSec: number): { save: SaveData; best: number; isNewBest: boolean } {
  const prev = bestRaceFor(s, cityId, course);
  if (prev && timeSec >= prev.timeSec) return { save: s, best: prev.timeSec, isNewBest: false };
  return { save: { ...s, raceBest: { ...s.raceBest, [cityId]: { timeSec, course } } }, best: timeSec, isNewBest: true };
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
/** `name` is the player name for games with friends (1–12 characters, trimmed); unset until first asked. `sound`: false = muted (unset = on). `music`: false = no background music (unset = on). `skill`: the last one picked for a fighting game. */
export type Settings = { view: 'map' | 'follow'; quest: QuestChoice; name?: string; sound?: boolean; music?: boolean; skill?: SkillId; /** Battles on the flat map instead of in 3D. */ flatBattles?: true; /** Enemies whose tip you've had. */ met?: string[]; /** Your own town (to about 100 m), and whether you've been asked for it. */ home?: SavedPlace; askedHome?: true; /** The view angle you picked in 3D. */ cams?: Partial<Record<CamUse, CamId>> };
/** The view angles in 3D, from low to high, then from your own seat; and what you pick one for. */
export const CAM_IDS = ['low', 'behind', 'high', 'above', 'driver'] as const, CAM_USES = ['drive', 'battle', 'sky'] as const;
export type CamId = (typeof CAM_IDS)[number];
export type CamUse = (typeof CAM_USES)[number];
export const NAME_MAX = 12;

/** A usable player name (trimmed, 1–12 characters), or undefined. */
export function cleanName(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const n = v.trim();
  return n.length >= 1 && [...n].length <= NAME_MAX ? n : undefined;
}
export const SETTINGS_KEY = 'dibo.settings';
const QUEST_KINDS: QuestKind[] = ['classic', 'batch', 'combo', 'fight', 'taxi', 'pup', 'race', 'survival', 'raid', 'sky'];
const QUEST_CHOICES: readonly string[] = [...QUEST_KINDS, 'surprise'];

function cleanPlace(v: unknown): SavedPlace | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { id, name, lat, lon } = v as Record<string, unknown>;
  return typeof id === 'string' && typeof name === 'string' && typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { id, name, lat, lon } : undefined;
}

/** Each field falls back on its own, so an unknown quest never costs you your view choice. */
export function loadSettings(storage: Storage): Settings {
  let v: Record<string, unknown> = {};
  try {
    const raw: unknown = JSON.parse(storage.getItem(SETTINGS_KEY) ?? 'null');
    if (raw && typeof raw === 'object') v = raw as Record<string, unknown>;
  } catch { /* defaults */ }
  const name = cleanName(v.name), met = Array.isArray(v.met) ? [...new Set(v.met.filter(isTipKind))] : [], home = cleanPlace(v.home), had = v.cams as Record<string, unknown> | null | undefined;
  const cams = Object.fromEntries(CAM_USES.filter(u => (CAM_IDS as readonly unknown[]).includes(had?.[u])).map(u => [u, had![u] as CamId]));
  return {
    view: v.view === 'follow' ? 'follow' : 'map',
    quest: typeof v.quest === 'string' && QUEST_CHOICES.includes(v.quest) ? (v.quest as QuestChoice) : 'classic',
    ...(name ? { name } : {}),
    ...(v.sound === false ? { sound: false } : {}),
    ...(v.music === false ? { music: false } : {}),
    ...(v.flatBattles === true ? { flatBattles: true as const } : {}),
    ...(isSkill(v.skill) ? { skill: v.skill } : {}),
    ...(met.length ? { met } : {}),
    ...(home ? { home } : {}),
    ...(v.askedHome === true ? { askedHome: true as const } : {}),
    ...(Object.keys(cams).length ? { cams } : {}),
  };
}

export function writeSettings(storage: Storage, s: Settings): void {
  try { storage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* not kept */ }
}

/** Surprise me = a different delivery game each run (it lives under Deliveries), never the `last` one again. */
const SURPRISE_KINDS: QuestKind[] = ['classic', 'batch', 'combo', 'taxi'];
export const resolveQuest = (choice: QuestChoice, rng: Rng, last?: QuestKind): QuestKind => {
  if (choice !== 'surprise') return choice;
  const kinds = SURPRISE_KINDS.filter(k => k !== last);
  return kinds[Math.floor(rng() * kinds.length)];
};

export function recordChain(s: SaveData, cityId: string, chain: number): { save: SaveData; best: number; isNewBest: boolean } {
  const prev = s.bestChain?.[cityId] ?? 0;
  if (chain <= prev) return { save: s, best: prev, isNewBest: false };
  return { save: { ...s, bestChain: { ...s.bestChain, [cityId]: chain } }, best: chain, isNewBest: true };
}

/** Keep a Survival run's time if it's this city's longest, and its score if it's the highest. */
export function recordSurvival(s: SaveData, cityId: string, sec: number, score: number, mode: 'survival' | 'sky' = 'survival'): { save: SaveData; best: number; isNewBest: boolean; high: number; isNewHigh: boolean } {
  const time = s[`${mode}Best`]?.[cityId] ?? 0, top = s[`${mode}High`]?.[cityId] ?? 0, isNewBest = sec > time, isNewHigh = score > top;
  const save = { ...s, ...(isNewBest ? { [`${mode}Best`]: { ...s[`${mode}Best`], [cityId]: sec } } : {}), ...(isNewHigh ? { [`${mode}High`]: { ...s[`${mode}High`], [cityId]: score } } : {}) };
  return { save, best: Math.max(sec, time), isNewBest, high: Math.max(score, top), isNewHigh };
}
