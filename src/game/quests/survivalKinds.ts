import type { EnemyKind } from '../enemies';
import type { MonsterKind } from './types';

/** Which shooters can turn up after `sec` seconds. */
export const survivalKinds = (sec: number): EnemyKind[] =>
  (['turret', 'catapult', 'spinner', 'sniper', 'zapper'] as const).filter((_, i) => i < 2 || sec >= (i - 1) * 45);

/** The same, plus the new machines, each from its own time. */
export const survivalMachines = (sec: number): EnemyKind[] =>
  [...survivalKinds(sec), ...([[60, 'rammer'], [90, 'minelayer'], [120, 'rocketTruck'], [150, 'helicopter'], [180, 'shieldTower']] as const).flatMap(([from, k]) => (sec >= from ? [k] : []))];

/** Which monsters can turn up after `sec` seconds: none at first, then easy ones, and so on. */
export const survivalMonsters = (sec: number): MonsterKind[] =>
  ([[45, 'slime', 'bat'], [90, 'frog', 'ghost'], [120, 'splitter'], [135, 'mole'], [150, 'zombie', 'spider'], [180, 'boomBug'], [210, 'witch'], [240, 'beetle'], [300, 'brute']] as [number, ...MonsterKind[]][])
    .flatMap(([from, ...kinds]) => (sec >= from ? kinds : []));
