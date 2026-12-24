import type { Vec2 } from '../map/types';
import { insideWorld, roadAt, surfaceAt, type SpatialIndex } from '../map/spatial';

export type Vehicle = { pos: Vec2; heading: number; speed: number; wobbleSec: number };
export type DriveInput = { throttle: number; steer: number };
/**
 * `fly`: pass over buildings and water (a bat monster in flight). `dash`: go straight ahead at exactly this speed (m/s),
 * whatever the surface or the stick; a wall stops it dead, without a wobble.
 */
export type Modifiers = { grip: number; speedMul: number; fly?: boolean; dash?: number; /** Your helicopter: flies, at full speed whatever is below. */ air?: boolean;
  /** A plane: never slower than this share of its top speed, and it turns back before the edge. `turn`, `accel`: how sharply, next to a car. */ cruise?: number; turn?: number; accel?: number; /** Glides over water as if it were road. */ hover?: boolean };

export const MAX_SPEED = 20;        // m/s on road (~72 km/h)
export const OFFROAD_MUL = 0.4;
const MAX_REVERSE = 5;
const ACCEL = 11;                   // m/s²
const BRAKE = 18;
const DRAG = 1.5;
const EASE_OFF = 4;                 // m/s² when the pedal is eased back below the current speed
const OVERSPEED_DECEL = 12;         // pulling down to the surface cap (e.g. entering offroad)
const TURN_RATE = 2.8;              // rad/s at full steer
const TURN_FULL_AT = 2;             // m/s: full turn rate from walking pace up
const PIVOT = 0.9;                  // share of the turn rate available when stopped: a scooter can be walked round
const ASSIST_RATE = 1.6;            // rad/s pull toward the street's direction when not steering
const ASSIST_MAX_ANGLE = 0.45;      // rad (~26°): steeper means the player is crossing, leave them be
const SLIDE_KEEP = 0.97;            // speed kept per frame while scraping along a wall
const MAX_DT = 0.05;
const MAX_STEP_M = 1;
const WOBBLE_SEC = 0.6;
const BOUNCE = -0.3;
const WOBBLE_FROM = 4;              // m/s: slower wall contact is a nudge, no wobble

/** A plane looks this far ahead for the edge of the map (m), and turns this fast if it gets there all the same (rad/s). */
const EDGE_M = 60, EDGE_TURN = 4;

const NORMAL: Modifiers = { grip: 1, speedMul: 1 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function stepVehicle(v: Vehicle, input: DriveInput, dtSec: number, index: SpatialIndex, mods: Modifiers = NORMAL): { v: Vehicle; bumped: boolean; impactSpeed: number } {
  const dt = clamp(dtSec, 0, MAX_DT);
  const { cruise } = mods, accel = ACCEL * (mods.accel ?? 1);
  let throttle = clamp(input.throttle, -1, 1) * (v.wobbleSec > 0 ? 0.5 : 1);
  if (cruise !== undefined) throttle = cruise + (1 - cruise) * Math.max(0, throttle);
  const dash = mods.dash;
  let steer = dash ? 0 : clamp(input.steer, -1, 1);
  let { speed, heading } = v;
  const pos = { ...v.pos };
  if (cruise !== undefined && !dash && insideWorld(index, pos)) {
    const ahead = (turn: number, m: number) => insideWorld(index, { x: pos.x + Math.cos(heading + turn) * m, y: pos.y + Math.sin(heading + turn) * m });
    // Whichever side has more room; it keeps turning the way it's going if there's nothing in it.
    if (!ahead(0, EDGE_M)) { const room = (s: number) => [0.6, 1.2, 1.8].filter(t => ahead(s * t, EDGE_M)).length; steer = room(1) >= room(-1) ? 1 : -1; }
  }

  const surface = surfaceAt(index, pos);
  const cap = MAX_SPEED * mods.speedMul * (surface === 'offroad' && !mods.air ? OFFROAD_MUL : 1);

  // Longitudinal
  if (throttle > 0) {
    // The pedal sets the speed you settle at: part throttle = part speed; easing off slows you gently.
    const target = cap * throttle;
    if (speed < 0) speed += BRAKE * mods.grip * throttle * dt;
    else if (speed < target) speed = Math.min(target, speed + accel * throttle * dt);
    else if (speed <= cap) speed = Math.max(target, speed - EASE_OFF * dt);
    // Above the surface cap (e.g. just left the road): keep pushing as before, so OVERSPEED_DECEL below
    // nets a gentle slowdown instead of a hard stop.
    else speed += ACCEL * throttle * dt;
  }
  else if (throttle < 0) speed += (speed > 0 ? BRAKE * mods.grip * (mods.accel ?? 1) : ACCEL) * throttle * dt;
  else speed -= Math.sign(speed) * Math.min(Math.abs(speed), DRAG * (mods.accel ?? 1) * dt);
  if (speed > cap) speed = Math.max(cap, speed - OVERSPEED_DECEL * dt);
  speed = clamp(speed, -MAX_REVERSE, Math.max(cap, speed));
  if (dash) speed = dash;

  const turnScale = speed < 0 ? -Math.max(PIVOT, Math.min(1, -speed / TURN_FULL_AT)) : Math.max(PIVOT, Math.min(1, speed / TURN_FULL_AT));
  heading += steer * TURN_RATE * (mods.turn ?? 1) * mods.grip * turnScale * dt;

  // Street assist: when the player isn't steering, ease the heading onto the street's direction.
  if (!dash && !mods.air && Math.abs(steer) < 0.1 && Math.abs(speed) > 1) {
    const r = roadAt(index, pos);
    if (r) {
      const along = Math.atan2(r.dir.y, r.dir.x);
      let diff = wrap(along - heading);
      if (Math.abs(diff) > Math.PI / 2) diff = wrap(diff + Math.PI);   // the street runs both ways
      if (Math.abs(diff) < ASSIST_MAX_ANGLE) heading += clamp(diff, -ASSIST_RATE * dt, ASSIST_RATE * dt);
    }
  }

  // Move in sub-steps of ≤ 1 m so we can't tunnel through thin walls.
  const travel = speed * dt;
  const steps = Math.max(1, Math.ceil(Math.abs(travel) / MAX_STEP_M));
  const dx = (Math.cos(heading) * travel) / steps, dy = (Math.sin(heading) * travel) / steps;
  let bumped = false, scraped = false;
  const solid = (s: string) => s === 'building' || (s === 'water' && !mods.hover);
  // The edge of the map stops everyone, flying or not: past it there's nothing drawn.
  const blocked = (q: Vec2) => !insideWorld(index, q) || (!mods.fly && !mods.air && solid(surfaceAt(index, q)));
  // If we're already inside something solid (bad spawn, map overlap), let the scooter drive out.
  const stuck = solid(surface) || !insideWorld(index, pos);
  for (let i = 0; i < steps; i++) {
    const next = { x: pos.x + dx, y: pos.y + dy };
    if (stuck || !blocked(next)) { pos.x = next.x; pos.y = next.y; continue; }
    // Glancing hit: slide along the wall on whichever axis is free, as long as it carries real
    // forward motion. Head-on hits (nothing useful to slide along) are a proper bump.
    const step = Math.hypot(dx, dy);
    const options = [{ x: pos.x + dx, y: pos.y }, { x: pos.x, y: pos.y + dy }]
      .filter(q => Math.hypot(q.x - pos.x, q.y - pos.y) > step * 0.35 && !blocked(q))
      .sort((a, b) => Math.hypot(b.x - pos.x, b.y - pos.y) - Math.hypot(a.x - pos.x, a.y - pos.y));
    if (!options.length && cruise !== undefined) { heading += (steer < 0 ? -1 : 1) * EDGE_TURN * dt; break; }
    if (!options.length) { bumped = true; break; }
    pos.x = options[0].x; pos.y = options[0].y; scraped = true;
  }

  return {
    v: {
      pos, heading,
      speed: bumped ? (dash ? 0 : speed * BOUNCE) : scraped ? speed * SLIDE_KEEP : speed,
      wobbleSec: bumped && !dash && Math.abs(speed) >= WOBBLE_FROM ? WOBBLE_SEC : Math.max(0, v.wobbleSec - dt),
    },
    bumped,
    impactSpeed: bumped ? Math.abs(speed) : 0,
  };
}
