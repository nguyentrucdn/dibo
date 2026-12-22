import { mapCache } from '../../map/mapCaches';
import { closestOnSeg } from '../../map/spatial';
import type { Area, MapData, Vec2 } from '../../map/types';
import { pick } from '../rng';
import type { ChaosDef, ChaosEvent, Obstacle } from './types';
import { dist, makeBumper, nearestRoad, pointAlong, distanceAlong, roadLength, NO_EFFECT } from './common';

const NEAR_M = 50, DUCKS = 5, DUCK_SPEED = 1, CROSS_M = 12, DURATION_SEC = 25, HONK_RADIUS_M = 30, HONK_PENALTY = 3;

const distToArea = (p: Vec2, a: Area) =>
  Math.min(...a.ring.map((q, i) => dist(p, closestOnSeg(p, q, a.ring[(i + 1) % a.ring.length]))));

// Spots only depend on the map, so work them out once per city rather than every run.
const spotCache = mapCache<MapData, Vec2[]>();
function duckSpots(map: MapData): Vec2[] {
  const hit = spotCache.get(map);
  if (hit) return hit;
  const ponds = map.areas.filter(a => a.kind === 'water' || a.kind === 'park').map(a => {
    const xs = a.ring.map(p => p.x), ys = a.ring.map(p => p.y);
    return { a, x0: Math.min(...xs) - NEAR_M, y0: Math.min(...ys) - NEAR_M, x1: Math.max(...xs) + NEAR_M, y1: Math.max(...ys) + NEAR_M };
  });
  const candidates: Vec2[] = [];
  if (ponds.length) for (const r of map.roads) {
    const len = roadLength(r);
    for (let d = 0; d <= len; d += 10) {
      const p = pointAlong(r, d).p;
      if (ponds.some(o => p.x >= o.x0 && p.x <= o.x1 && p.y >= o.y0 && p.y <= o.y1 && distToArea(p, o.a) <= NEAR_M)) candidates.push(p);
    }
  }
  spotCache.set(map, candidates);
  return candidates;
}

export const ducks: ChaosDef = {
  kind: 'ducks',
  layer: 'street',
  findSpawn(map, rng) {
    const candidates = duckSpots(map);
    return candidates.length ? pick(rng, candidates) : null;
  },
  create(spawn, startAtSec, map): ChaosEvent {
    const road = nearestRoad(map.roads, spawn)!;
    const { dir } = pointAlong(road, distanceAlong(road, spawn));
    const across = { x: -dir.y, y: dir.x };
    // A line of ducks walking back and forth across the road.
    const base = Array.from({ length: DUCKS }, (_, i) => ({ x: spawn.x - across.x * CROSS_M / 2 - dir.x * i * 3, y: spawn.y - across.y * CROSS_M / 2 - dir.y * i * 3 }));
    const obstacles: Obstacle[] = base.map((p, i) => ({ id: `duck${i}`, pos: { ...p }, radiusM: 1.2, sprite: 'duck' }));
    const bump = makeBumper();
    let age = 0;
    const ev: ChaosEvent = {
      kind: 'ducks', layer: 'street', startAtSec, active: false, obstacles,
      update(dt, player) {
        if (!ev.active) return NO_EFFECT;
        age += dt;
        if (age > DURATION_SEC) { ev.obstacles = []; ev.active = false; return NO_EFFECT; }
        const phase = (age * DUCK_SPEED) % (2 * CROSS_M);
        const s = phase < CROSS_M ? phase : 2 * CROSS_M - phase;
        obstacles.forEach((o, i) => { o.pos = { x: base[i].x + across.x * s, y: base[i].y + across.y * s }; });
        return bump(dt, ev.obstacles, player);
      },
      onHonk(player) {
        const near = ev.obstacles.some(o => dist(o.pos, player.pos) <= HONK_RADIUS_M);
        return { timePenaltySec: ev.active && near ? HONK_PENALTY : 0 };
      },
    };
    return ev;
  },
};
