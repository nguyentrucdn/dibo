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
  // Turn first, then go: no throttle while the target is 90°+ away, full throttle within 45°.
  // Driving forward while trying to turn around is what pinned the scooter against walls.
  const throttle = mag * Math.max(0, Math.min(1, (Math.PI / 2 - Math.abs(diff)) / (Math.PI / 4)));
  return { throttle, steer };
}

export type DirKeys = { up: boolean; down: boolean; left: boolean; right: boolean };

/** Arrow keys point where to go on screen (Down = drive down the screen), same feel as the joystick. */
export function keysToDrive(k: DirKeys, heading: number): DriveInput {
  const x = (k.right ? 1 : 0) - (k.left ? 1 : 0);
  const y = (k.down ? 1 : 0) - (k.up ? 1 : 0);
  if (!x && !y) return { throttle: 0, steer: 0 };
  const len = Math.hypot(x, y);
  return joystickToDrive({ x: x / len, y: y / len }, 1, heading);
}

/** Follow view: the screen's up is always forward, so keys work like a car. */
export function carKeysToDrive(k: DirKeys): DriveInput {
  return { throttle: (k.up ? 1 : 0) - (k.down ? 1 : 0), steer: (k.right ? 1 : 0) - (k.left ? 1 : 0) };
}

/** Holding a move key presses the pedal further: a fresh press starts gently, full after PEDAL_FULL_SEC. */
export const PEDAL_START = 0.3;
export const PEDAL_FULL_SEC = 2;
export function pedalStep(level: number, pressed: boolean, dtSec: number): number {
  if (!pressed) return 0;
  return Math.min(1, Math.max(level, PEDAL_START) + ((1 - PEDAL_START) / PEDAL_FULL_SEC) * dtSec);
}
