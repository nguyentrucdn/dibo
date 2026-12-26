import { FLIGHT } from './flight';
import { hullAt } from './hull';
import { bodyOf } from './ride';
import { roadAt, surfaceAt } from '../map/spatial';
import type { Vec2 } from '../map/types';
import { openStart, roomAt } from './startRoom';
import { CHAOS_DEFS, pickChaos } from './chaos/select';
import type { ChaosEvent } from './chaos/types';
import { revealAround, type Fog } from './fog';
import { QUESTS } from './quests';
import { SEE_M } from './quests/pup';
import { dist, takeRng } from './quests/common';
import { roadGraph } from './quests/roadGraph';
import type { QuestEnv, QuestKind, QuestState, Stop } from './quests/types';
import { MAX_SPEED, stepVehicle, type DriveInput, type Vehicle } from './vehicle';
import { ENEMY_QUESTS, SHOT_LIVES, SHOT_MOOD, SHOT_WOBBLE_SEC, fieldForRun, keepNear, stepEnemies } from './enemies';
import { GUST_MAX_SEC, GUST_MIN_SEC, GUST_TURN, GUST_WOBBLE_SEC, WEATHER, weatherState, type Weather, type WeatherKind } from './weather';

import { ABILITY, DEFAULT_SKILL, newAbilities, pressDash, pressSkill, tickAbilities } from './abilities';

export { poiTarget } from './quests/common';

/** `special`/`swap`: Survival's SPECIAL button (tap fires, a long press switches missiles and bombs). `dash`/`ability`: pressed this frame. */
export type RunInput = DriveInput & { honk: boolean; special?: boolean; swap?: boolean; dash?: boolean; ability?: boolean };
/** The solo quests with Dash and a chosen skill. */
const ABILITY_QUESTS: readonly QuestKind[] = ['fight', 'breakthrough', 'survival', 'raid', 'sky'];
/** Everything that isn't quest-specific: the quest plug-in owns stops, clock and scoring. */
export type RunState = {
  quest: QuestState;
  vehicle: Vehicle;
  elapsedSec: number;
  packageMood: number;
  chaos: ChaosEvent[];
  chaosStarted: boolean[];
  /** Wall bumps cost time at most once per second, so leaning on a wall doesn't drain the clock. */
  bumpCooldownSec: number;
  fog: Fog;
  /** This run's weather (sunny when none was chosen). */
  weather: Weather;
};

export const ARRIVE_M = 15;
export const CRASH_SPEED = 4;   // m/s: slower wall contact is a nudge, not a crash
const VEHICLE_MAX_DT = 0.05;
const MAX_DT = 0.1;
const BUMP_PENALTY_SEC = 2, BUMP_MOOD = -5;
const MAX_ARROWS = 4;

export function startRun(env: QuestEnv, fog: Fog, seed: number, kind: QuestKind, weather: WeatherKind = 'sunny'): RunState {
  const { quest, start: from } = QUESTS[kind].start(env, seed);
  // Somewhere with room to look round and drive off. (A race starts where its course does; in the air there is room.)
  const castle = quest.fight?.castle;
  const start = kind === 'race' || kind === 'sky' ? from : openStart(env.map, env.index, from, [...quest.stops.map(s => s.target), ...(quest.enemies?.enemies ?? []).map(e => e.pos), ...(quest.fight?.monsters ?? []).map(m => m.pos), ...(castle ? [castle.pos] : [])]);
  // Face along the street (whichever way is closer to the first target), not straight at it through buildings.
  const first = quest.stops.find(s => s.status === 'active')?.target ?? start;
  const bearing = Math.atan2(first.y - start.y, first.x - start.x);
  const street = roadAt(env.index, start);
  let heading = bearing;
  if (street) {
    const along = Math.atan2(street.dir.y, street.dir.x);
    heading = Math.cos(along - bearing) >= 0 ? along : along + Math.PI;
    // (Not with its nose to a wall, if the street goes on the other way.)
    const ahead = roomAt(env.index, start, heading).ahead; if (ahead < 20 && kind !== 'race' && roomAt(env.index, start, heading + Math.PI).ahead > ahead) heading += Math.PI;
  }
  const chaos = QUESTS[kind].noChaos ? [] : pickChaos(env.map, takeRng(quest), env.level, quest.totalTimeSec);
  // Shooters by the road, seeded from the quest without drawing on its random numbers.
  if (ENEMY_QUESTS.includes(kind) && !quest.enemies) {
    quest.enemies = fieldForRun(env.map, quest.seed ^ 0x51ed27, env.level, start, quest.stops.map(st => st.target));
    quest.counters.lives = SHOT_LIVES;
  }
  if (ABILITY_QUESTS.includes(kind)) quest.abilities = newAbilities(env.skill ?? DEFAULT_SKILL);
  // In Survival and Destroy the HQ you collect your skill on the way.
  if (kind === 'survival' || kind === 'raid' || kind === 'sky') quest.abilities!.uses = 0;
  return {
    quest,
    vehicle: { pos: { ...start }, heading, speed: 0, wobbleSec: 0 },
    elapsedSec: 0, packageMood: 100,
    chaos, chaosStarted: chaos.map(() => false), bumpCooldownSec: 0, fog,
    // Only storms need random numbers (gusts); other weather leaves the quest's sequence as it was.
    weather: weatherState(weather, WEATHER[weather].gusts ? takeRng(quest) : undefined),
  };
}

/** The helicopter takes itself to `to`, a street, whatever you press. */
function glide(s: RunState, to: Vec2, dt: number) {
  const { pos, heading } = s.vehicle, dx = to.x - pos.x, dy = to.y - pos.y, m = Math.hypot(dx, dy), st = Math.min(m, FLIGHT.glideSpeed * dt);
  if (m < 1e-6) return;
  const turn = Math.atan2(dy, dx) - heading;
  s.vehicle = { pos: { x: pos.x + (dx / m) * st, y: pos.y + (dy / m) * st }, heading: heading + Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 6), speed: Math.min(FLIGHT.glideSpeed, m * 4), wobbleSec: 0 };
}

/** Your vehicle's part of a step: held by a web, gliding, dashing or driving. */
export function driveStep(s: RunState, input: DriveInput, dt: number, env: QuestEnv): { bumped: boolean; air: boolean } {
  const def = QUESTS[s.quest.kind], ab = s.quest.abilities;
  // Webbed in place: no driving until it wears off.
  if (def.stuck?.(s.quest)) { input = { ...input, throttle: 0, steer: 0 }; s.vehicle = { ...s.vehicle, speed: 0 }; }
  // Sub-step the vehicle so slow frames don't lose distance while the clock runs at full speed.
  const n = Math.ceil(dt / VEHICLE_MAX_DT);
  // Only a real crash costs anything; leaning on a wall at walking pace while turning is free.
  let bumped = false;
  const w = WEATHER[s.weather.kind];
  const qm = def.mods?.(s.quest);
  const mods = { grip: w.grip * (qm?.grip ?? 1), speedMul: w.speedMul * (qm?.speedMul ?? 1), ...(qm?.air ? { air: true } : {}), ...(qm?.fly ? { turn: qm.fly.turn, accel: qm.fly.accel, cruise: qm.fly.cruise } : {}), ...(qm?.hover ? { hover: true } : {}) };
  if (qm?.glide) glide(s, qm.glide, dt);
  let dashLeft = ab?.dashSec ?? 0;
  for (let i = 0; i < n && !qm?.glide; i++) {
    if (ab && dashLeft > 0) {
      const h = Math.min(dt / n, dashLeft), d = stepVehicle(s.vehicle, input, h, env.index, { ...mods, dash: ABILITY.dash.speed });
      s.vehicle = d.v;
      dashLeft = dashLeft - h <= 1e-6 ? 0 : dashLeft - h;
      // A wall stops it (never a crash), at the end of this frame; otherwise you drive on at your own top speed.
      if (d.bumped) { dashLeft = 0; ab.dashSec = Math.min(ab.dashSec, dt); }
      else if (dashLeft === 0) s.vehicle = { ...s.vehicle, speed: MAX_SPEED * mods.speedMul };
      continue;
    }
    const moved = stepVehicle(s.vehicle, input, dt / n, env.index, mods);
    s.vehicle = moved.v;
    bumped ||= moved.impactSpeed >= CRASH_SPEED;
  }
  return { bumped, air: !!qm?.air };
}

export const isOver = (s: RunState) => s.quest.over !== false;
export const activeStops = (s: RunState): Stop[] => s.quest.stops.filter(st => st.status === 'active');

export function stepRun(s: RunState, input: RunInput, dtSec: number, env: QuestEnv): RunState {
  if (isOver(s)) return s;
  const dt = Math.min(Math.max(dtSec, 0), MAX_DT);
  const def = QUESTS[s.quest.kind];
  // A countdown (race) holds everything but the quest itself.
  if (def.holding?.(s.quest)) {
    def.tick?.(s.quest, dt, env, { pos: s.vehicle.pos, heading: s.vehicle.heading, fire: false, speed: 0, crashed: false });
    return s;
  }
  s.elapsedSec += dt;

  const ab = s.quest.abilities;
  if (ab && input.dash && pressDash(ab, s.vehicle.pos, s.vehicle.heading)) def.unstick?.(s.quest);
  if (ab && input.ability) pressSkill(ab, s.quest, s.vehicle.pos, s.vehicle.heading);
  const { bumped, air } = driveStep(s, input, dt, env), w = WEATHER[s.weather.kind];
  let penalty = 0, mood = w.moodPerSec * dt;
  // Road shooters fire; a hit costs time and upsets the food (Survival counts hearts instead, in its own tick).
  let shot = false;
  if (s.quest.enemies) {
    const v = s.vehicle, solid = (p: Vec2) => { const t = surfaceAt(env.index, p); return t === 'building' || t === 'water'; };
    shot = stepEnemies(s.quest.enemies, dt, v.pos, { x: Math.cos(v.heading) * v.speed, y: Math.sin(v.heading) * v.speed }, solid, hullAt(v.pos, v.heading, bodyOf(s.quest, env)), ab, s.quest.enemies.enemies.some(e => e.kind === 'rammer' || e.kind === 'minelayer') ? roadGraph(env.map) : undefined, air || !!s.quest.arsenal?.wet).hit;
    if (shot) {
      mood += SHOT_MOOD; s.vehicle = { ...s.vehicle, wobbleSec: SHOT_WOBBLE_SEC };
      // Delivery quests: a heart per hit, knocked out at none (Survival and Breakthrough count their own hearts).
      const c = s.quest.counters;
      if (c.lives !== undefined) { c.lives = Math.max(0, c.lives - 1); if (c.lives === 0 && !s.quest.over) s.quest.over = 'defeated'; }
    }
    // No long quiet stretches: shooters left far behind come round ahead (Survival and Breakthrough do this themselves).
    if ((ENEMY_QUESTS as readonly string[]).includes(s.quest.kind)) keepNear(s.quest.enemies, env.map, v.pos, v.heading, dt);
  }
  // Storm gusts shove you sideways every few seconds.
  if (w.gusts) {
    s.weather.gustInSec -= dt;
    if (s.weather.gustInSec <= 0) {
      const rng = takeRng(s.quest);
      s.weather.gustInSec = GUST_MIN_SEC + rng() * (GUST_MAX_SEC - GUST_MIN_SEC);
      s.vehicle = { ...s.vehicle, heading: s.vehicle.heading + (rng() < 0.5 ? -1 : 1) * GUST_TURN, wobbleSec: GUST_WOBBLE_SEC };
    }
  }
  s.bumpCooldownSec = Math.max(0, s.bumpCooldownSec - dt);
  const crashed = bumped && s.bumpCooldownSec === 0;
  if (crashed) { penalty += BUMP_PENALTY_SEC; mood += BUMP_MOOD; s.bumpCooldownSec = 1; }

  s.chaos.forEach((ev, i) => {
    if (!s.chaosStarted[i] && s.elapsedSec >= ev.startAtSec) { s.chaosStarted[i] = true; ev.active = true; }
    const fx = ev.update(dt, s.vehicle);
    penalty += fx.timePenaltySec; mood += fx.moodDelta;
    if (fx.bumped) s.vehicle = { ...s.vehicle, speed: s.vehicle.speed * -0.3, wobbleSec: 0.6 };
    if (input.honk && ev.active && ev.onHonk) penalty += ev.onHonk(s.vehicle).timePenaltySec;
  });

  if (def.noTimePenalties) penalty = 0;
  s.packageMood = Math.max(0, Math.min(100, s.packageMood + mood));
  s.quest.timeLeftSec = Math.max(0, s.quest.timeLeftSec - dt - penalty);
  revealAround(s.fog, s.vehicle.pos);

  // Space doubles as the fire button in quests that shoot; elsewhere it's the beep.
  def.tick?.(s.quest, dt, env, { pos: s.vehicle.pos, heading: s.vehicle.heading, fire: input.honk, speed: s.vehicle.speed, crashed, shot, special: input.special, swap: input.swap });
  if (ab) tickAbilities(ab, dt);
  for (const stop of s.quest.stops.slice()) {
    if (s.quest.over !== false || def.locked?.(s.quest)) break;
    if (stop.status !== 'active' || dist(s.vehicle.pos, stop.target) > (def.arriveM ?? ARRIVE_M)) continue;
    const fx = def.onArrive(s.quest, stop, env, { pos: s.vehicle.pos, packageMood: s.packageMood });
    if (fx.resetMood) s.packageMood = 100;
    if (fx.newChaosWindowSec !== undefined) {
      // New order: drop hazards that haven't started yet or are already over; keep the ones still out there.
      const keep = s.chaos.map((ev, i) => s.chaosStarted[i] && ev.active && ev.obstacles.length > 0);
      s.chaos = s.chaos.filter((_, i) => keep[i]);
      s.chaosStarted = s.chaos.map(() => true);
      // A sleeping cat never leaves on its own, so don't add another while one is still out there.
      const catOut = s.chaos.some(ev => ev.kind === 'giantCat');
      const defs = catOut ? CHAOS_DEFS.filter(d => d.kind !== 'giantCat') : CHAOS_DEFS;
      const fresh = pickChaos(env.map, takeRng(s.quest), env.level, fx.newChaosWindowSec, defs, s.elapsedSec);
      s.chaos.push(...fresh);
      s.chaosStarted.push(...fresh.map(() => false));
    }
  }
  if (s.quest.over === false && s.quest.timeLeftSec <= 0) s.quest.over = 'timeout';
  return s;
}

/**
 * Arrows for the active stops, nearest first (at most 4). Angles are world angles.
 * Runaway pup: one arrow to where the last woof came from; once the pup is close, to the pup itself (a phone screen
 * is narrower than SEE_M, so a nearby pup can still be off screen).
 */
export function goalArrows(s: RunState): { angle: number; distM: number; role: Stop['role'] | 'woof' | 'pup' | 'upgrade' | 'outpost' | 'hq'; num: number }[] {
  const p = s.vehicle.pos, pup = s.quest.pup;
  // Survival: the upgrade crate, while one is out.
  const crate = s.quest.arsenal?.items.find(it => it.kind === 'upgrade');
  if (crate && s.quest.over === false) return [{ angle: Math.atan2(crate.pos.y - p.y, crate.pos.x - p.x), distM: dist(p, crate.pos), role: 'upgrade', num: 0 }];
  // Destroy the HQ: the outposts still standing, then the headquarters.
  const raid = s.quest.raid;
  if (raid) {
    if (s.quest.over !== false) return [];
    const to = raid.hq.open ? [raid.hq.pos] : raid.sites.filter(x => !x.down).map(x => x.pos);
    return to.map(q => ({ angle: Math.atan2(q.y - p.y, q.x - p.x), distM: dist(p, q), role: raid.hq.open ? 'hq' as const : 'outpost' as const, num: 0 })).sort((a, b) => a.distM - b.distM).slice(0, MAX_ARROWS);
  }
  if (pup) {
    if (s.quest.over !== false) return [];
    const near = dist(p, pup.pos) <= SEE_M, at = near ? pup.pos : pup.heard;
    return at ? [{ angle: Math.atan2(at.y - p.y, at.x - p.x), distM: dist(p, at), role: near ? 'pup' : 'woof', num: 0 }] : [];
  }
  return activeStops(s)
    .map(st => ({ angle: Math.atan2(st.target.y - p.y, st.target.x - p.x), distM: dist(p, st.target), role: st.role, num: st.num }))
    .sort((a, b) => a.distM - b.distM)
    .slice(0, MAX_ARROWS);
}

export type { Vec2 };
