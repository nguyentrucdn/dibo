import { pick } from '../rng';
import type { ChaosDef, ChaosEvent, Obstacle } from './types';
import { makeBumper, nearestRoad, pointAlong, roadLength, distanceAlong, NO_EFFECT } from './common';

const CAR_SPEED = 3, CAR_GAP_M = 12, DURATION_SEC = 30;

export const rushHour: ChaosDef = {
  kind: 'rushHour',
  layer: 'street',
  findSpawn(map, rng) {
    const majors = map.roads.filter(r => r.cls === 'major' && roadLength(r) >= 60);
    if (!majors.length) return null;
    const r = pick(rng, majors);
    return pointAlong(r, roadLength(r) * (0.2 + 0.6 * rng())).p;
  },
  create(spawn, startAtSec, map, rng): ChaosEvent {
    const road = nearestRoad(map.roads.filter(r => r.cls === 'major'), spawn)!;
    const len = roadLength(road);
    const n = 4 + Math.floor(rng() * 3);
    const start = distanceAlong(road, spawn);
    // Each car ping-pongs along the road; offsets keep them in a queue.
    const cars = Array.from({ length: n }, (_, i) => ({ d: Math.max(0, Math.min(len, start - i * CAR_GAP_M)), dirSign: 1 }));
    const obstacles: Obstacle[] = cars.map((c, i) => ({ id: `car${i}`, pos: pointAlong(road, c.d).p, radiusM: 3, sprite: 'car' }));
    const bump = makeBumper();
    let age = 0;
    const ev: ChaosEvent = {
      kind: 'rushHour', layer: 'street', startAtSec, active: false, obstacles,
      update(dt, player) {
        if (!ev.active) return NO_EFFECT;
        age += dt;
        if (age > DURATION_SEC) { ev.obstacles = []; ev.active = false; return NO_EFFECT; }
        cars.forEach((c, i) => {
          c.d += c.dirSign * CAR_SPEED * dt;
          if (c.d >= len || c.d <= 0) { c.dirSign *= -1; c.d = Math.max(0, Math.min(len, c.d)); }
          const { p, dir } = pointAlong(road, c.d);
          obstacles[i].pos = p;
          obstacles[i].vel = { x: dir.x * CAR_SPEED * c.dirSign, y: dir.y * CAR_SPEED * c.dirSign };
        });
        return bump(dt, ev.obstacles, player);
      },
    };
    return ev;
  },
};
