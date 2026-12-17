import type { DriveInput } from '../game/vehicle';
import type { Vec2 } from '../map/types';

const DEAD_ZONE = 0.15;

/** Joystick gives a direction on screen; turn it into steer/throttle relative to the scooter's heading. */
export function joystickToDrive(v: Vec2, maxR: number, heading: number): DriveInput {
  const mag = Math.min(1, Math.hypot(v.x, v.y) / maxR);
  if (mag < DEAD_ZONE) return { throttle: 0, steer: 0 };
  let diff = Math.atan2(v.y, v.x) - heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // wrap to (−π, π]
  const steer = Math.max(-1, Math.min(1, diff / (Math.PI / 4)));
  const throttle = mag * (Math.abs(diff) > Math.PI / 2 ? 0.35 : 1);
  return { throttle, steer };
}
