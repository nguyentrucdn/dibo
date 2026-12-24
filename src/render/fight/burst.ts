import type { MonsterKind } from '../../game/quests/types';

type Style = 'goo' | 'wisp' | 'puff' | 'rocks' | 'royal';
/** What each monster bursts into (goo, dust or sparkles: never gore). */
export const BURST: Record<MonsterKind, { color: number; style: Style }> = {
  slime: { color: 0x7cb342, style: 'goo' }, frog: { color: 0x43a047, style: 'goo' },
  ghost: { color: 0xcfd8ff, style: 'wisp' }, bat: { color: 0x8e5bd0, style: 'puff' },
  zombie: { color: 0x9e8b6a, style: 'puff' }, spider: { color: 0x6d5a7e, style: 'puff' },
  brute: { color: 0x8d7b68, style: 'rocks' }, king: { color: 0xffca28, style: 'royal' },
  splitter: { color: 0x26c6a6, style: 'goo' }, mini: { color: 0x26c6a6, style: 'goo' },
  mole: { color: 0x8d6e63, style: 'puff' }, witch: { color: 0x7e57c2, style: 'goo' },
  boomBug: { color: 0xe53935, style: 'puff' }, beetle: { color: 0x3f6fd8, style: 'puff' },
  wasp: { color: 0xffc928, style: 'puff' }, jelly: { color: 0xff7ad9, style: 'goo' }, eye: { color: 0xf2f2f2, style: 'goo' }, gargoyle: { color: 0x8a93a0, style: 'rocks' },
  phoenix: { color: 0xff8a1f, style: 'royal' }, dragon: { color: 0x3fae5a, style: 'rocks' }, serpent: { color: 0x27b5c9, style: 'royal' },
};
