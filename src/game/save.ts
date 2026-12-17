export type SaveData = { version: 1; coins: number; level: number; runs: number; fog: Record<string, string[]> };

export const SAVE_KEY = 'dibo.save';
export const defaultSave = (): SaveData => ({ version: 1, coins: 0, level: 1, runs: 0, fog: {} });
export const levelFor = (runs: number) => 1 + Math.floor(runs / 5);

function isSave(v: unknown): v is SaveData {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  return s.version === 1 && num(s.coins) && num(s.level) && num(s.runs) &&
    typeof s.fog === 'object' && s.fog !== null &&
    Object.values(s.fog).every(a => Array.isArray(a) && a.every(k => typeof k === 'string'));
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

export function applyRun(s: SaveData, cityId: string, coins: number, fogKeys: string[]): SaveData {
  const runs = s.runs + 1;
  return { ...s, coins: s.coins + coins, runs, level: levelFor(runs), fog: { ...s.fog, [cityId]: fogKeys } };
}
