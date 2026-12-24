import type { Vec2 } from '../map/types';
import type { Enemy, EnemyField } from './enemies';
import { pushFx, type Fx } from './fx';
import type { Monster, QuestState } from './quests/types';
import { bodyR, flies } from './bosses';
import { distToHull, type Hull } from './hull';

/**
 * Dash and the chosen skill (Deflect, EMP, Decoy) for the solo fighting quests: Defend the castle, Breakthrough and
 * Survival. Plain data on the quest (`q.abilities`); a quest without it plays exactly as before.
 */
export type SkillId = 'deflect' | 'emp' | 'decoy';
export const SKILL_IDS: SkillId[] = ['deflect', 'emp', 'decoy'];
export const DEFAULT_SKILL: SkillId = 'deflect';
export const isSkill = (v: unknown): v is SkillId => SKILL_IDS.includes(v as SkillId);

/** Every number, in seconds, metres, m/s and hit points. Recharges count from the press. */
export const ABILITY = {
  dash: { sec: 0.35, speed: 45, recharge: 5, damage: 2 },
  /** `rechargeHit`: the recharge if it stopped something. */
  deflect: { sec: 0.6, damage: 3, throwM: 10, bounceSpeed: 60, seekM: 80, recharge: 8, rechargeHit: 4 },
  emp: { r: 25, freezeSec: 3, bossSec: 1, recharge: 15 },
  /** `touchEverySec`: a monster leaning on it counts as a hit this often at most. */
  decoy: { sec: 5, chaseM: 30, hits: 3, touchEverySec: 1, recharge: 15 },
};

export type Decoy = { pos: Vec2; heading: number; leftSec: number; hits: number; touchCd: number };
/** A shot on its way back to a shooter (`target`: its id). */
export type Bounce = { pos: Vec2; target: number };
export type Abilities = {
  skill: SkillId;
  dashSec: number; dashCd: number;
  /** Who this dash has already hit. */
  dashHits: string[];
  deflectSec: number;
  /** This Deflect has stopped something (so it recharges faster). */
  stopped: boolean;
  skillCd: number;
  /** Survival: how many times you can still use the skill you collected. Not set: a picked skill, which recharges. */
  uses?: number;
  decoy: Decoy | null;
  bounces: Bounce[];
  /** What happened, for effects and sound only. */
  fx: Fx[];
};

export const newAbilities = (skill: SkillId): Abilities => ({
  skill, dashSec: 0, dashCd: 0, dashHits: [], deflectSec: 0, stopped: false, skillCd: 0, decoy: null, bounces: [], fx: [],
});

/** Survival: what one disc gives, and the seconds between two uses (so a double tap doesn't waste one). */
export const USES_PER_PICKUP = 3, USE_GAP_SEC = 1;
/** You drove over a skill disc: full again if it's the one you have, otherwise it takes its place. */
export function collectSkill(ab: Abilities, skill: SkillId): void { ab.skill = skill; ab.uses = USES_PER_PICKUP; ab.skillCd = 0; }

export const dashing = (ab?: Abilities): boolean => !!ab && ab.dashSec > 0;
/** Dash wins when both are on: shots pass through rather than bounce. */
export const deflecting = (ab?: Abilities): boolean => !!ab && ab.deflectSec > 0 && !dashing(ab);

/** Starts a dash; false (and nothing happens) while it's recharging. */
export function pressDash(ab: Abilities, pos: Vec2, heading: number): boolean {
  if (ab.dashCd > 0) return false;
  ab.dashSec = ABILITY.dash.sec; ab.dashCd = ABILITY.dash.recharge; ab.dashHits = [];
  pushFx(ab.fx, { k: 'dash', pos: { ...pos }, dir: heading });
  return true;
}

/** Uses the chosen skill; false (and nothing happens) while it's recharging. */
export function pressSkill(ab: Abilities, q: QuestState, pos: Vec2, heading: number): boolean {
  if (ab.skillCd > 0 || ab.uses === 0) return false;
  if (ab.uses === undefined) ab.skillCd = ABILITY[ab.skill].recharge; else { ab.uses -= 1; ab.skillCd = USE_GAP_SEC; }
  ab.stopped = false;
  if (ab.skill === 'deflect') {
    ab.deflectSec = ABILITY.deflect.sec;
    pushFx(ab.fx, { k: 'deflect', pos: { ...pos } });
  } else if (ab.skill === 'emp') {
    emp(q, pos);
    pushFx(ab.fx, { k: 'emp', pos: { ...pos }, r: ABILITY.emp.r });
  }
  else {
    ab.decoy = { pos: { ...pos }, heading, leftSec: ABILITY.decoy.sec, hits: 0, touchCd: 0 };
    pushFx(ab.fx, { k: 'decoy', pos: { ...pos } });
  }
  return true;
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** A boss is wide: its edge in reach is enough. */
const BOSS_EDGE_M = 8;
/** Everything within reach freezes: shooters drop what they were doing, monsters stop, shots and webs vanish. */
function emp(q: QuestState, pos: Vec2) {
  const { r, freezeSec, bossSec } = ABILITY.emp, inside = (p: Vec2) => dist(p, pos) <= r;
  const f = q.enemies;
  if (f) {
    for (const e of f.enemies) {
      if (dist(e.pos, pos) > r + (e.boss ? BOSS_EDGE_M : 0)) continue;
      e.frozenSec = Math.max(e.frozenSec ?? 0, e.boss ? bossSec : freezeSec);
      e.wind = undefined; e.again = false; e.aim = undefined; e.zap = undefined; e.burst = 0; e.ram = undefined; if (e.heli) e.heli.state = 'fly'; e.cd = Math.max(e.cd, 1);
    }
    f.bullets = f.bullets.filter(b => !inside(b.pos));
    f.melons = f.melons.filter(m => !inside(m.to));
    f.rockets = f.rockets.filter(r => !inside(r.pos));
    f.mines = f.mines.filter(m => !inside(m.pos));
  }
  for (const m of [...(q.breakthrough?.monsters ?? []), ...(q.arsenal?.monsters ?? []), ...(q.fight?.monsters ?? [])]) if (inside(m.pos)) m.stunSec = m.kind === 'king' ? bossSec : freezeSec;
  for (const s of [q.fight, q.breakthrough, q.arsenal]) if (s) s.webs = s.webs.filter(w => !inside(w.pos));
}

/** Deflect stopped something: the first time, the recharge gets shorter. */
export function noteStopped(ab: Abilities, pos: Vec2): void {
  pushFx(ab.fx, { k: 'bounce', pos: { ...pos } });
  if (ab.stopped) return;
  ab.stopped = true;
  if (ab.uses !== undefined) return;
  ab.skillCd = Math.max(0, ab.skillCd - (ABILITY.deflect.recharge - ABILITY.deflect.rechargeHit));
}

const nearest = (f: EnemyField, p: Vec2): Enemy | undefined =>
  f.enemies.filter(e => !e.locked && dist(e.pos, p) <= ABILITY.deflect.seekM).sort((a, b) => dist(a.pos, p) - dist(b.pos, p))[0];

/** Sends a stopped shot back to the nearest shooter (with none in reach it just vanishes). */
export function bounceBack(ab: Abilities, f: EnemyField, from: Vec2): void {
  const e = nearest(f, from);
  if (e) ab.bounces.push({ pos: { ...from }, target: e.id });
}

/** Bounced shots fly to their shooters; returns the ones reached this step (each takes ABILITY.deflect.damage). */
export function stepBounces(ab: Abilities, f: EnemyField, dt: number): Enemy[] {
  const reached: Enemy[] = [], step = ABILITY.deflect.bounceSpeed * dt;
  ab.bounces = ab.bounces.filter(b => {
    const e = f.enemies.find(x => x.id === b.target) ?? nearest(f, b.pos);
    if (!e) return false;
    b.target = e.id;
    const d = dist(b.pos, e.pos);
    if (d <= step + 1) { reached.push(e); return false; }
    b.pos = { x: b.pos.x + ((e.pos.x - b.pos.x) / d) * step, y: b.pos.y + ((e.pos.y - b.pos.y) / d) * step };
    return true;
  });
  return reached;
}

function popDecoy(ab: Abilities) {
  if (ab.decoy) pushFx(ab.fx, { k: 'decoyPop', pos: { ...ab.decoy.pos } });
  ab.decoy = null;
}

/** Something hit the decoy; the last hit it can take pops it. */
export function hitDecoy(ab: Abilities): void {
  if (ab.decoy && ++ab.decoy.hits >= ABILITY.decoy.hits) popDecoy(ab);
}

/** A monster leaning on the decoy: a hit, but only once in a while, so one hugging it doesn't pop it at once. */
export function touchDecoy(ab: Abilities): void {
  if (!ab.decoy || ab.decoy.touchCd > 0) return;
  ab.decoy.touchCd = ABILITY.decoy.touchEverySec;
  hitDecoy(ab);
}

/** Where a monster at `p` should go instead of after you or the castle: the decoy, if it's close enough to fall for. */
export const chasesDecoy = (ab: Abilities | undefined, p: Vec2): Vec2 | null =>
  (ab?.decoy && dist(ab.decoy.pos, p) <= ABILITY.decoy.chaseM ? ab.decoy.pos : null);

/** How close a shooter is to your hull for a dash to hit it (m). */
export const DASH_REACH_M = 1.6;
/** Whether a dash runs into machine `e` (one in the air is out of reach; big ones reach out farther). */
export const dashReaches = (e: Enemy, body: Hull): boolean => !flies(e) && !e.locked && distToHull(e.pos, body) <= DASH_REACH_M + bodyR(e) - 3;
/** True the first time this dash meets `key` ('e' + a shooter's id, 'm' + a monster's). */
export function dashTouch(ab: Abilities, key: string): boolean {
  if (ab.dashHits.includes(key)) return false;
  ab.dashHits.push(key);
  return true;
}

/** Directions a throw tries, nearest to "straight away from you" first (radians to either side, then over your head). */
const THROW_TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4, Math.PI];

/**
 * Deflect throws a monster away from `from`: straight back if there's room for the whole throw, otherwise whichever way
 * lands it farthest from you. It flies over anything (like a frog's leap); `blocked`: somewhere it can't land.
 */
export function throwBack(m: Monster, from: Vec2, blocked: (p: Vec2) => boolean): void {
  const away = dist(m.pos, from) > 1e-9 ? Math.atan2(m.pos.y - from.y, m.pos.x - from.x) : 0;
  let best = m.pos, bestM = dist(m.pos, from);
  for (const turn of THROW_TURNS) {
    const dx = Math.cos(away + turn), dy = Math.sin(away + turn);
    let n = ABILITY.deflect.throwM;
    while (n > 0 && blocked({ x: m.pos.x + dx * n, y: m.pos.y + dy * n })) n--;
    const p = { x: m.pos.x + dx * n, y: m.pos.y + dy * n };
    if (dist(p, from) > bestM) { best = p; bestM = dist(p, from); }
    if (turn === 0 && n === ABILITY.deflect.throwM) break;
  }
  m.pos = { ...best };
  m.next = -1;   // it finds its way again from where it landed
}

/** Below this a clock has run out (sums of frame times never land exactly on 0). */
const EPS = 1e-6;
const down = (v: number, dt: number) => (v - dt <= EPS ? 0 : v - dt);

/** Runs the clocks, once per frame after everything else, so an ability lasts the whole frame it's pressed in. */
export function tickAbilities(ab: Abilities, dt: number): void {
  ab.dashSec = down(ab.dashSec, dt); ab.dashCd = down(ab.dashCd, dt);
  ab.deflectSec = down(ab.deflectSec, dt); ab.skillCd = down(ab.skillCd, dt);
  if (!ab.decoy) return;
  ab.decoy.touchCd = down(ab.decoy.touchCd, dt);
  ab.decoy.leftSec = down(ab.decoy.leftSec, dt);
  if (ab.decoy.leftSec === 0) popDecoy(ab);
}

/** How charged each button is: 0 just used … 1 ready. */
export function rechargeShare(ab: Abilities): { dash: number; skill: number } {
  const full = ab.uses !== undefined ? USE_GAP_SEC : ab.skill === 'deflect' && ab.stopped ? ABILITY.deflect.rechargeHit : ABILITY[ab.skill].recharge;
  const share = (cd: number, total: number) => Math.max(0, Math.min(1, 1 - cd / total));
  return { dash: share(ab.dashCd, ABILITY.dash.recharge), skill: share(ab.skillCd, full) };
}
