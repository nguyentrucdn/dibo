import type { Vec2 } from '../map/types';
import { surfaceAt, type SpatialIndex } from '../map/spatial';

export type Vehicle = { pos: Vec2; heading: number; speed: number; wobbleSec: number };
export type DriveInput = { throttle: number; steer: number };
export type Modifiers = { grip: number; speedMul: number };

export const MAX_SPEED = 14;        // m/s on road
export const OFFROAD_MUL = 0.4;
const MAX_REVERSE = 4;
const ACCEL = 8;                    // m/s²
const BRAKE = 14;
const DRAG = 1.5;
const OVERSPEED_DECEL = 12;         // pulling down to the surface cap (e.g. entering offroad)
const TURN_RATE = 2.6;              // rad/s at full steer
const MAX_DT = 0.05;
const MAX_STEP_M = 1;
const WOBBLE_SEC = 0.6;
const BOUNCE = -0.3;

const NORMAL: Modifiers = { grip: 1, speedMul: 1 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function stepVehicle(v: Vehicle, input: DriveInput, dtSec: number, index: SpatialIndex, mods: Modifiers = NORMAL): { v: Vehicle; bumped: boolean } {
  const dt = clamp(dtSec, 0, MAX_DT);
  const throttle = clamp(input.throttle, -1, 1) * (v.wobbleSec > 0 ? 0.5 : 1);
  const steer = clamp(input.steer, -1, 1);
  let { speed, heading } = v;
  const pos = { ...v.pos };

  const surface = surfaceAt(index, pos);
  const cap = MAX_SPEED * mods.speedMul * (surface === 'offroad' ? OFFROAD_MUL : 1);

  // Longitudinal
  if (throttle > 0) speed += (speed < 0 ? BRAKE * mods.grip : ACCEL) * throttle * dt;
  else if (throttle < 0) speed += (speed > 0 ? BRAKE * mods.grip : ACCEL) * throttle * dt;
  else speed -= Math.sign(speed) * Math.min(Math.abs(speed), DRAG * dt);
  if (speed > cap) speed = Math.max(cap, speed - OVERSPEED_DECEL * dt);
  speed = clamp(speed, -MAX_REVERSE, Math.max(cap, speed));

  // Steering scales with speed so a stopped scooter can't spin in place.
  heading += steer * TURN_RATE * mods.grip * clamp(speed / 4, -1, 1) * dt;

  // Move in sub-steps of ≤ 1 m so we can't tunnel through thin walls.
  const travel = speed * dt;
  const steps = Math.max(1, Math.ceil(Math.abs(travel) / MAX_STEP_M));
  const dx = (Math.cos(heading) * travel) / steps, dy = (Math.sin(heading) * travel) / steps;
  let bumped = false;
  const solid = (s: string) => s === 'building' || s === 'water';
  // If we're already inside something solid (bad spawn, map overlap), let the scooter drive out.
  const stuck = solid(surface);
  for (let i = 0; i < steps; i++) {
    const next = { x: pos.x + dx, y: pos.y + dy };
    if (!stuck && solid(surfaceAt(index, next))) { bumped = true; break; }
    pos.x = next.x; pos.y = next.y;
  }

  return {
    v: {
      pos, heading,
      speed: bumped ? speed * BOUNCE : speed,
      wobbleSec: bumped ? WOBBLE_SEC : Math.max(0, v.wobbleSec - dt),
    },
    bumped,
  };
}
