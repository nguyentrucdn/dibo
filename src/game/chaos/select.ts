import type { MapData } from '../../map/types';
import type { Rng } from '../rng';
import type { ChaosDef, ChaosEvent } from './types';
import { rushHour } from './rushHour';
import { ducks } from './ducks';
import { giantCat } from './giantCat';

export const CHAOS_DEFS: ChaosDef[] = [rushHour, ducks, giantCat];

export const absurdWeight = (level: number) => Math.min(0.15 + 0.1 * (level - 1), 0.6);

/** `offsetSec` shifts start times, for quests that roll new chaos mid-run (combo: per order). */
export function pickChaos(map: MapData, rng: Rng, level: number, timeLimitSec: number, defs: ChaosDef[] = CHAOS_DEFS, offsetSec = 0): ChaosEvent[] {
  const count = 1 + (rng() < 0.5 ? 1 : 0) + (level >= 3 && rng() < 0.5 ? 1 : 0);
  let pool = defs.slice();
  const out: ChaosEvent[] = [];
  while (out.length < count && pool.length) {
    const wantAbsurd = rng() < absurdWeight(level);
    const layer = pool.filter(d => (d.layer === 'absurd') === wantAbsurd);
    const choices = layer.length ? layer : pool;
    const def = choices[Math.floor(rng() * choices.length)];
    pool = pool.filter(d => d !== def);
    const spawn = def.findSpawn(map, rng);
    if (!spawn) continue; // no place for it on this map; try another kind
    const startAtSec = offsetSec + timeLimitSec * (0.1 + 0.6 * rng());
    out.push(def.create(spawn, startAtSec, map, rng));
  }
  return out;
}
