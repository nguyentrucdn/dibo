export type RunResult = { delivered: boolean; timeLeftSec: number; timeLimitSec: number; packageMood: number };
export type Score = { stars: 0 | 1 | 2 | 3; coins: number };

export function scoreRun(r: RunResult): Score {
  if (!r.delivered) return { stars: 0, coins: 0 };
  const ratio = r.timeLeftSec / r.timeLimitSec;
  const stars = ratio >= 0.5 && r.packageMood >= 70 ? 3 : ratio >= 0.2 ? 2 : 1;
  return { stars, coins: stars * 10 + Math.ceil(Math.max(0, r.timeLeftSec)) };
}
