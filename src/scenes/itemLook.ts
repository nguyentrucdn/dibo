import type { ArsItemKind } from '../game/arsenal';
import { STRINGS } from '../strings';

/** Survival's items: the emoji on each disc, and the disc's colour. */
export const ITEM_ICON: Record<ArsItemKind, string> = { repair: '❤️', weapon: '⬆️', missiles: '🚀', bombs: '💣', armour: '🛡️', speed: '⏩', rapid: '🔥', upgrade: '🔧', scifi: '🌟', swap: '🔁', fly: '🚁', jet: '✈️', ufo: '🛸', laser: '🔆', tesla: '⚡', drones: '🛰️', holes: '🌀', ...STRINGS.skillIcon };
export const ITEM_COLOR: Record<ArsItemKind, number> = {
  repair: 0xe53935, weapon: 0xffb300, missiles: 0xff6d00, bombs: 0x455a64, armour: 0x1e88e5, speed: 0xfdd835, rapid: 0xd84315, upgrade: 0x1565c0, scifi: 0x6200ea, swap: 0x6200ea, fly: 0x00897b, jet: 0x00897b, ufo: 0x00897b,
  laser: 0xd5006d, tesla: 0xd5006d, drones: 0xd5006d, holes: 0xd5006d,
  deflect: 0x8e24aa, emp: 0x8e24aa, decoy: 0x8e24aa,
};
