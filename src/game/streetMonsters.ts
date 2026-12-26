import { surfaceAt } from '../map/spatial';
import type { Vec2 } from '../map/types';
import { ABILITY, chasesDecoy, dashTouch, dashing, deflecting, noteStopped, throwBack, touchDecoy, type Abilities } from './abilities';
import { LAND_R, MONSTERS, MONSTER_HIT_R, STUCK_SEC, WEB_EVERY_SEC, WEB_HIT_R, WEB_RANGE_M, bodyWithin, flyOn, flyWebs, spit, takeOff, webCaught } from './battle/battle';
import type { Web } from './battle/types';
import { pushFx, type Fx } from './fx';
import { HULL, distToHull, hullAt, monsterTouches, type BodySize } from './hull';
import { armourStops, chainBlast, mourn, outOfReach, splitInto, stepBrew, stepFuse, stepMole, stunned, turnBeetle } from './monsterTricks';
import { NEW } from './newEnemies';
import { bumped, isSkyKind, isStone, risesAgain, tailAt } from './skyMonsters';
import { CHASE_REACH_M, nearestNode, type RoadGraph, roadGraph, stepAway, stepOnRoads } from './quests/roadGraph';
import type { Monster, Poof, QuestEnv } from './quests/types';
import { CRUSH_SPEED } from './vehicles';

/** A monster in the streets sleeps until you come close (`awake`), and can be slowed by the ice-cream van (`frozenSec`). */
export type StreetMonster = Monster & { awake: boolean; frozenSec: number;
  /** Destroy the HQ: the outpost it guards and its place there, resting (you're too far from that outpost), called for help, on patrol. */
  post?: number; home?: Vec2; idle?: true; hatched?: true; called?: true; patrol?: true };
/** Breakthrough's stage and Survival's arsenal both hold these. `stuckSec`: how long a web still holds you. */
export type Street = { monsters: StreetMonster[]; webs: Web[]; stuckSec: number; nextId: number; poofs: Poof[]; fx: Fx[] };
/** You, and what each mode does when something happens. */
export type StreetCtx = {
  pos: Vec2; heading: number; speed: number;
  /** Monsters up to this tier are flattened at speed (0 = none). */
  crushTier: number;
  ab?: Abilities;
  /** You're flying: they take off too. */
  air?: boolean;
  /** Your body for hits, if not the usual. */
  body?: BodySize;
  /** How many times faster than usual they come after you. */
  chase?: number;
  /** Webs don't hold your ride. */
  skims?: boolean;
  /** Still in the moment of safety after a hit. */
  safe(): boolean;
  /** Lose a heart (and start that moment). */
  hurtYou(): void;
  /** One you popped: count it, and maybe leave an item (`drops`). */
  killed(m: StreetMonster, drops: boolean): void;
};

export const WAKE_M = 45, CHASE_MUL = 1.3;
const POOF_SEC = 0.5;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const solidAt = (env: QuestEnv, p: Vec2) => { const t = surfaceAt(env.index, p); return t === 'building' || t === 'water'; };

/** It's gone, in a puff. */
function pop(s: Street, m: StreetMonster) {
  s.monsters = s.monsters.filter(x => x !== m);
  s.poofs.push({ pos: { ...m.pos }, ttl: POOF_SEC });
  mourn(s.monsters, m);
  for (const x of splitInto(m, () => s.nextId++)) s.monsters.push({ ...x, awake: true, frozenSec: 0 });
}

/** One you popped. */
function kill(s: Street, m: StreetMonster, c: StreetCtx, drops: boolean) {
  if (m.kind === 'boomBug') { explode(s, m, c); c.killed(m, drops); return; }
  pop(s, m);
  pushFx(s.fx, { k: 'pop', pos: { ...m.pos } });
  // One a Swamp witch brought back has already counted.
  if (!m.back) c.killed(m, drops);
}

/**
 * A Boom bug goes off, with every other one its blast reaches: the rest of the monsters in reach are hurt (and count for
 * you), and you lose one heart at most, or none if you're dashing, deflecting or still safe from the last hit.
 */
function explode(s: Street, first: StreetMonster, c: StreetCtx) {
  const { bugs, hurt } = chainBlast(first, s.monsters), { ab } = c;
  for (const m of bugs) { pop(s, m); pushFx(s.fx, { k: 'bugBlast', pos: { ...m.pos } }); if (m !== first) c.killed(m, true); }
  for (const { m, n } of hurt) hurtStreetMonster(s, m, n, c);
  const reaches = (at: Vec2, heading: number, size?: BodySize) => bugs.some(m => distToHull(m.pos, hullAt(at, heading, size)) <= NEW.boomBug.blastM - HULL.r);
  if (ab?.decoy && reaches(ab.decoy.pos, ab.decoy.heading)) touchDecoy(ab);
  if (!reaches(c.pos, c.heading, c.body) || dashing(ab) || c.safe()) return;
  if (deflecting(ab)) { noteStopped(ab!, first.pos); return; }
  c.hurtYou();
}

/** A shot at a Beetle's armour does nothing (but wakes it). */
export function clonks(s: Street, m: StreetMonster, shotDir: Vec2): boolean {
  if (!armourStops(m, shotDir) && !isStone(m)) return false;
  m.awake = true; pushFx(s.fx, { k: 'clonk', pos: { ...m.pos } });
  return true;
}

/** `m` loses `n` hit points (its armour or the shot's way don't matter any more). */
export function hurtStreetMonster(s: Street, m: StreetMonster, n: number, c: StreetCtx): void {
  if (isStone(m)) return;
  m.hp -= n; m.awake = true; m.brew = undefined;
  if (m.hp <= 0 && !risesAgain(m)) kill(s, m, c, true);
}

/** Deflect throws it away from you, never into a building (bats fly over). */
function shove(m: StreetMonster, env: QuestEnv, c: StreetCtx) {
  throwBack(m, c.pos, p => m.kind !== 'bat' && !c.air && solidAt(env, p)); noteStopped(c.ab!, m.pos);
}

/** A frog coming down close to you hurts, and is gone. */
function land(s: Street, m: StreetMonster, env: QuestEnv, c: StreetCtx) {
  if (c.safe() || !bodyWithin(c, m.pos, LAND_R) || dashing(c.ab)) return;
  if (deflecting(c.ab)) { shove(m, env, c); return; }
  pop(s, m); c.hurtYou();
}

/** `step` metres straight at `to`, or away from it. */
function straight(m: StreetMonster, to: Vec2, step: number) {
  const dd = dist(m.pos, to), k = dd > 1e-9 ? Math.min(step, dd) / dd : 0;
  m.pos = { x: m.pos.x + (to.x - m.pos.x) * k, y: m.pos.y + (to.y - m.pos.y) * k };
}
/** On the wing: straight at you over the houses while you fly, then on to the nearest street, where it walks again. */
function wing(g: RoadGraph, m: StreetMonster, goal: Vec2, step: number, c: StreetCtx) {
  m.next = -1;
  if (!c.air) {
    const i = nearestNode(g, m.pos);
    if (i >= 0) straight(m, g.nodes[i], step);
    if (i < 0 || dist(m.pos, g.nodes[i]) < 0.05) m.wings = false;
    return;
  }
  if (m.kind !== 'witch') { straight(m, goal, step); return; }
  const { keepM, slackM } = NEW.witch, away = dist(m.pos, c.pos);
  if (away > keepM + slackM) straight(m, c.pos, step);
  else if (away < keepM - slackM) straight(m, { x: 2 * m.pos.x - c.pos.x + 0.1, y: 2 * m.pos.y - c.pos.y }, step);
}

/** A Mole on its way to you (or the decoy): where you're going, not where you are. Coming up right by you hurts. */
function digs(s: Street, m: StreetMonster, dt: number, env: QuestEnv, c: StreetCtx, bait: Vec2 | null) {
  const N = NEW.mole, lead = Math.max(-N.leadM, Math.min(N.leadM, c.speed * N.leadSec));
  const aim = bait ?? { x: c.pos.x + Math.cos(c.heading) * lead, y: c.pos.y + Math.sin(c.heading) * lead };
  const was = m.dig?.state, out = stepMole(m, dt, aim, MONSTERS.mole.speed * CHASE_MUL * (c.chase ?? 1) * (m.frozenSec > 0 ? 0.5 : 1), p => !!c.air || !solidAt(env, p));
  if (m.dig!.state === 'rise' && was !== 'rise') pushFx(s.fx, { k: 'rumble', pos: { ...m.pos } });
  if (!out) return;
  pushFx(s.fx, { k: 'burstOut', pos: { ...m.pos } });
  if (c.ab?.decoy && bodyWithin(c.ab.decoy, m.pos, N.burstM)) touchDecoy(c.ab);
  if (c.safe() || dashing(c.ab) || !bodyWithin(c, m.pos, N.burstM)) return;
  if (deflecting(c.ab)) shove(m, env, c); else c.hurtYou();
}

/** The monster a shot at `p` meets, if any (one in the air or under the ground is missed). */
export const monsterAt = (s: Street, p: Vec2): StreetMonster | undefined =>
  s.monsters.find(x => !outOfReach(x) && (dist(x.pos, p) <= MONSTER_HIT_R * MONSTERS[x.kind].size || tailAt(x, p, MONSTER_HIT_R)));

/** One step: monsters wake when you come close, then chase you (bats fly straight); touching one hurts, unless you drive over it. */
export function stepStreetMonsters(s: Street, dt: number, env: QuestEnv, c: StreetCtx): void {
  const g = roadGraph(env.map), { ab } = c, body = hullAt(c.pos, c.heading, c.body);
  s.stuckSec = Math.max(0, s.stuckSec - dt);
  s.webs = flyWebs(s.webs, dt, env, w => webCaught(w, !c.skims && bodyWithin(c, w, WEB_HIT_R) ? c : undefined, ab, () => { s.stuckSec = STUCK_SEC; }), c.air);
  for (const m of [...s.monsters]) {
    if (!s.monsters.includes(m)) continue;   // a blast got it earlier in this step
    if (m.idle) continue;
    m.frozenSec = Math.max(0, m.frozenSec - dt);
    m.stunSec = Math.max(0, (m.stunSec ?? 0) - dt);
    if (m.harmlessSec) m.harmlessSec = Math.max(0, m.harmlessSec - dt);
    const { tier, size } = MONSTERS[m.kind], bait = chasesDecoy(ab, m.pos), goal = bait ?? c.pos;
    if (!m.awake && (bait || dist(m.pos, c.pos) <= WAKE_M)) m.awake = true;
    if (m.stunSec === 0) turnBeetle(m, goal, dt);
    if (!m.awake) continue;
    if (c.air && m.kind !== 'bat' && m.kind !== 'mole') m.wings = true;
    if (m.stunSec === 0 && stepFuse(m, dt, goal)) { explode(s, m, c); continue; }
    if (m.stunSec > 0) stunned(m, p => !!c.air || !solidAt(env, p));
    else if (m.kind === 'mole') digs(s, m, dt, env, c, bait);
    if (outOfReach(m) && m.kind === 'mole') continue;
    const again = stepBrew(m, dt, () => s.nextId++);
    if (again) { s.monsters.push({ ...again, awake: true, frozenSec: 0 }); pushFx(s.fx, { k: 'brewed', pos: { ...again.pos } }); }
    if (m.stunSec === 0) {
      if (m.hop) { if (flyOn(m, dt)) land(s, m, env, c); continue; }
      if (m.kind === 'frog' && !m.wings && takeOff(m, goal, dt, env, true)) continue;
      if (m.kind === 'spider') {
        m.cd = Math.max(0, (m.cd ?? WEB_EVERY_SEC) - dt);
        if (m.cd === 0 && dist(goal, m.pos) <= WEB_RANGE_M) { spit(s, m.pos, Math.atan2(goal.y - m.pos.y, goal.x - m.pos.x)); m.cd = WEB_EVERY_SEC; }
      }
    } else if (m.hop) continue;   // caught in mid-air
    const speed = MONSTERS[m.kind].speed * CHASE_MUL * (c.chase ?? 1) * (m.frozenSec > 0 ? 0.5 : 1);
    if (m.stunSec > 0) { /* an EMP has it: it stays where it is */ }
    else if (m.kind === 'mole' || m.brew) { /* dazed, or stirring its pot */ }
    else if (isSkyKind(m.kind)) { /* it steers itself: stepSkyMonsters */ }
    else if (m.wings) wing(g, m, goal, speed * dt, c);
    else if (m.kind === 'witch') {
      const away = dist(m.pos, c.pos), { keepM, slackM } = NEW.witch;
      if (away > keepM + slackM) stepOnRoads(g, m, c.pos, speed, dt, CHASE_REACH_M); else if (away < keepM - slackM) stepAway(g, m, c.pos, speed, dt);
    }
    else if (m.kind === 'bat') {
      const dd = dist(m.pos, goal), st = Math.min(dd, speed * dt);
      if (dd > 1e-9) m.pos = { x: m.pos.x + ((goal.x - m.pos.x) / dd) * st, y: m.pos.y + ((goal.y - m.pos.y) / dd) * st };
    } else stepOnRoads(g, m, goal, speed, dt, CHASE_REACH_M);
    if (ab?.decoy && monsterTouches(m.pos, size, hullAt(ab.decoy.pos, ab.decoy.heading))) {
      if (m.kind === 'boomBug') { explode(s, m, c); continue; }
      touchDecoy(ab);
    }
    if (!monsterTouches(m.pos, size, body)) continue;
    if (c.crushTier >= tier && Math.abs(c.speed) > CRUSH_SPEED) { kill(s, m, c, false); continue; }
    if (ab && dashing(ab)) { if (dashTouch(ab, `m${m.id}`)) hurtStreetMonster(s, m, ABILITY.dash.damage, c); continue; }
    if (ab && deflecting(ab)) { shove(m, env, c); continue; }
    if (m.kind === 'boomBug') { explode(s, m, c); continue; }
    // A dazed Mole and a Swamp witch do you no harm.
    if (c.safe() || m.harmlessSec || m.kind === 'mole' || m.kind === 'witch') continue;
    if (!bumped(m)) pop(s, m);
    c.hurtYou();
  }
}
