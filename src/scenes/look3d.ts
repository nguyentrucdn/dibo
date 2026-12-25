import type { QuestKind } from '../game/quests/types';
import { loadSettings, writeSettings, type QuestChoice, type Settings } from '../game/save';
import { has3d } from '../render/sky/street/quality';
import { atStreetLevel, GROUPS, isBattle, type GroupId } from './menuModel';

/** 3D was too much for this device in an earlier run (since the game was opened). */
let tooSlow = false;
export const gaveUp3d = (): void => { tooSlow = true; };
/** Battles can be played in 2D or 3D, as you like; every other game is in 3D. */
export const in3d = (kind: QuestKind, s: Pick<Settings, 'flatBattles'>, slow = tooSlow): boolean => atStreetLevel(kind) && !slow && !(isBattle(kind) && s.flatBattles === true);
/** Whether there is anything to choose here. */
let able: boolean | null = null;
export const canChoose3d = (): boolean => (able ??= has3d());
export const battlesIn3d = (storage: Storage): boolean => !tooSlow && !loadSettings(storage).flatBattles;
/** A match with friends is drawn as it was made or as you chose in its lobby (`flat`), not as your own battles are. */
export const matchLook = (flat: boolean | undefined, s: Pick<Settings, 'flatBattles'>): Pick<Settings, 'flatBattles'> => (flat === undefined ? s : flat ? { flatBattles: true } : {});
/** You asked for 3D: a device that was too slow gets another try. */
export const retry3d = (): void => { tooSlow = false; };
export const was3dTooSlow = (): boolean => tooSlow;
/** Kept for next time. Asking for 3D also gives a device that was too slow another try. */
export function setBattles3d(storage: Storage, on: boolean): void {
  const { flatBattles: _old, ...rest } = loadSettings(storage); if (on) retry3d();
  writeSettings(storage, on ? rest : { ...rest, flatBattles: true });
}
/** A game picked from a list: Battle plays in 3D, Battle 2D on the flat map; other games don't change it. */
export function useList(storage: Storage, group: GroupId, choice: QuestChoice): void {
  if ((group !== 'battle' && group !== 'battle2d') || !GROUPS.battle2d.includes(choice)) return;
  const flat = group === 'battle2d';
  if (flat !== !!loadSettings(storage).flatBattles) setBattles3d(storage, !flat);
}
