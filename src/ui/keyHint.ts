import { STRINGS } from '../strings';
import type { QuestKind } from '../game/quests/types';

/** The keyboard hint along the bottom: what Space (and, in Survival, X) does in this quest and view. */
export function keyHint(kind: QuestKind, view: 'map' | 'follow'): string {
  const follow = view === 'follow';
  if (kind === 'survival') return follow ? STRINGS.survivalFollowHint : STRINGS.survivalHint;
  if (kind === 'fight' || kind === 'breakthrough') return follow ? STRINGS.fightFollowHint : STRINGS.fightHint;
  return follow ? STRINGS.followHint : STRINGS.honkHint;
}
