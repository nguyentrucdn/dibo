import { pick } from '../rng';
import type { ChaosDef, ChaosEvent } from './types';
import { dist, makeBumper, pointAlong, roadLength, NO_EFFECT } from './common';

const CAT_RADIUS_M = 10, BOOP_RANGE_M = 8;

export const giantCat: ChaosDef = {
  kind: 'giantCat',
  layer: 'absurd',
  findSpawn(map, rng) {
    const rings = map.roads.filter(r => r.roundabout);
    if (!rings.length) return null;
    const r = pick(rng, rings);
    return pointAlong(r, roadLength(r) * rng()).p;
  },
  create(spawn, startAtSec): ChaosEvent {
    const bump = makeBumper();
    const ev: ChaosEvent = {
      kind: 'giantCat', layer: 'absurd', startAtSec, active: false,
      obstacles: [{ id: 'cat', pos: spawn, radiusM: CAT_RADIUS_M, sprite: 'cat' }],
      update(dt, player) {
        return ev.active ? bump(dt, ev.obstacles, player) : NO_EFFECT;
      },
      onHonk(player) {
        const cat = ev.obstacles[0];
        if (ev.active && cat && dist(cat.pos, player.pos) <= cat.radiusM + BOOP_RANGE_M) ev.obstacles = [];
        return { timePenaltySec: 0 };
      },
    };
    return ev;
  },
};
