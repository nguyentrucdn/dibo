import type { Vec2 } from '../map/types';
import { pointInRing, surfaceAt } from '../map/spatial';
import type { QuestEnv } from '../game/quests';
import { needsHouses } from '../render/sky/cityMesh';
import { oldTown } from '../render/sky/cityStyle';
import { lookOf } from '../render/sky/famous';

/** What the 3D views need to know of a place: its style, where the ground is bare, where houses are missing, what is on the horizon. (`env` is read as it grows.) */
export function place3d(env: QuestEnv) {
  const at = () => env.index, parks = (p: Vec2) => at().cells.get(`${Math.floor(p.x / at().cellM)},${Math.floor(p.y / at().cellM)}`)?.areas.some(a => a.kind === 'park' && pointInRing(p, a.ring));
  const open = (p: Vec2) => surfaceAt(at(), p) === 'offroad' && !parks(p), { center } = env.map, { style, region, sights } = lookOf(center);
  return {
    style, place: { open, sparse: needsHouses(env.map, style), old: oldTown(region, center), center, sights },
    level: { solid: (p: Vec2) => surfaceAt(at(), p) === 'building', viet: center.lon > 102 && center.lon < 110 && center.lat > 8 && center.lat < 23.5 },
  };
}
