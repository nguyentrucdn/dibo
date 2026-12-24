import { STRINGS } from '../strings';
import type { QuestKind } from '../game/quests/types';

/** The keyboard hint along the bottom: what Space (and, when fighting, Z, C and X) does in this quest and view. */
export function keyHint(kind: QuestKind, view: 'map' | 'follow'): string {
  const follow = view === 'follow';
  if (kind === 'sky') return STRINGS.skyHint;
  if (kind === 'survival' || kind === 'raid') return follow ? STRINGS.survivalFollowHint : STRINGS.survivalHint;
  if (kind === 'fight' || kind === 'breakthrough') return follow ? STRINGS.soloFightFollowHint : STRINGS.soloFightHint;
  return follow ? STRINGS.followHint : STRINGS.honkHint;
}
