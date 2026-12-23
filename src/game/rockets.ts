import type { Vec2 } from '../map/types';
import type { EnemyField } from './enemies';
import { pushFx } from './fx';
import { NEW } from './newEnemies';

/** A Rocket truck's rocket in flight: it turns slowly towards you. `dir` in radians. */
export type Rocket = { id: number; pos: Vec2; dir: number; leftSec: number };

/** Every rocket turns towards `target` and flies on (over buildings, like the other shots); spent ones are dropped. */
export function stepRockets(rs: Rocket[], dt: number, target: Vec2 | ((r: Rocket) => Vec2)): void {
  const N = NEW.rocketTruck;
  for (const r of rs) {
    const t = typeof target === 'function' ? target(r) : target, want = Math.atan2(t.y - r.pos.y, t.x - r.pos.x);
    const diff = Math.atan2(Math.sin(want - r.dir), Math.cos(want - r.dir));
    r.dir += Math.max(-N.turn * dt, Math.min(N.turn * dt, diff));
    r.pos = { x: r.pos.x + Math.cos(r.dir) * N.speed * dt, y: r.pos.y + Math.sin(r.dir) * N.speed * dt };
    r.leftSec -= dt;
  }
  for (let i = rs.length - 1; i >= 0; i--) if (rs[i].leftSec <= 0) rs.splice(i, 1);
}

/** Your shot at `p`: destroys a rocket close enough. True if it did (and the shot is used up). */
export function shootRocket(f: EnemyField, p: Vec2): boolean {
  const i = f.rockets.findIndex(r => Math.hypot(r.pos.x - p.x, r.pos.y - p.y) <= NEW.rocketTruck.shotDownM);
  if (i < 0) return false;
  pushFx(f.fx, { k: 'rocketDown', pos: { ...f.rockets[i].pos } });
  f.rockets.splice(i, 1);
  return true;
}
