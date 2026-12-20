import type { QuestState } from '../game/quests/types';
import type { Vehicle } from '../game/vehicle';
import type { SfxName } from './sfx';

/** What the sounds need to know about a moment of play (compared frame to frame). */
export type CueSnap = { done: Map<string, 'pickup' | 'dropoff'>; over: boolean; race: boolean; count: number; woofTtl: number; bumped: boolean };

export function cueSnap(q: QuestState, v: Vehicle): CueSnap {
  const done = new Map<string, 'pickup' | 'dropoff'>();
  for (const s of q.stops) if (s.status === 'done') done.set(s.id, s.role);
  return {
    done, over: q.over !== false, race: !!q.race,
    count: q.race ? Math.ceil(q.race.countdown - 1e-6) : 0,
    woofTtl: q.pup?.woof?.ttl ?? -1, bumped: v.wobbleSec > 0,
  };
}

/** The sounds for what changed: pick-ups, drop-offs, race countdown and gates, the pup's woof, crashes. */
export function cues(prev: CueSnap | null, now: CueSnap): SfxName[] {
  if (!prev) return now.race && now.count > 0 ? ['count'] : [];
  const out: SfxName[] = [];
  // A stop done (the last one is left to the finish fanfare).
  const fresh = [...now.done].filter(([id]) => !prev.done.has(id));
  if (fresh.length && !now.over) out.push(now.race ? 'ding' : fresh.some(([, r]) => r === 'pickup') ? 'pickup' : 'deliver');
  if (now.race && now.count < prev.count) out.push(now.count > 0 ? 'count' : 'go');
  if (now.woofTtl > prev.woofTtl + 0.01) out.push('woof');
  if (now.bumped && !prev.bumped) out.push('bump');
  return out;
}
