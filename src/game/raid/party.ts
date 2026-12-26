import { surfaceAt } from '../../map/spatial';
import type { Vec2 } from '../../map/types';
import { DEFAULT_SKILL, deflecting, newAbilities, noteStopped, dashing, pressDash, pressSkill, tickAbilities } from '../abilities';
import { TIERS, aloft, newArsenal, setTier, tierDef, type ArsItem } from '../arsenal';
import type { Web } from '../battle/types';
import { takeGift, type Body } from '../bosses';
import { HIT_INVULN_SEC, START_GRACE_SEC, newField, stepEnemies, type EnemyField } from '../enemies';
import { newFlight } from '../flight';
import { pushFx, type Fx } from '../fx';
import { hullAt } from '../hull';
import { raidStep, stepHeat, warm } from '../quests/heat';
import { bodyOf } from '../ride';
import { driveOn, flightDisc, monstersOn, placeFallen, shootOn, streetSupplies } from '../quests/arsenalRun';
import { mainNetwork, nearestMainNode, nearestNode, roadGraph } from '../quests/roadGraph';
import type { QuestEnv, QuestState, TickCtx } from '../quests/types';
import type { StreetMonster } from '../streetMonsters';
import { RAID, newRaid, stepRaid, type RaidState } from './raid';

/**
 * Destroy the HQ with friends: one raid, 2 to 4 players on the same side. Each has their own quest (vehicle, hearts, gun,
 * skill, moment of safety); the enemies, monsters and what lies on the streets are shared. Every enemy, shot and monster is stepped once,
 * against whoever is nearest. Run by the host's device only.
 */
export const PARTY = { most: 4, outSec: 8, safeSec: 3, forgetM: 400, ownM: 150 };
/** What a player's device sends. `jump`: how often it knows it was put somewhere else (older positions don't count). Presses are true once. */
export type PartyInput = { pos: Vec2; heading: number; speed: number; fire: boolean; jump: number; dash?: boolean; skill?: boolean; special?: boolean; swap?: boolean };
export type PartyPlayer = {
  id: string; name: string; pos: Vec2; heading: number; speed: number; fire: boolean;
  /** Their own arsenal, abilities and moment of safety. Its lists of enemies, monsters and items are only borrowed during a step. */
  q: QuestState;
  /** Knocked out for this much longer (0: playing). */
  outSec: number; jump: number; /** Their device has left (they may come back). */ gone: boolean; outposts: number;
};
export type RaidParty = {
  raid: RaidState; players: PartyPlayer[]; field: EnemyField;
  street: { monsters: StreetMonster[]; items: ArsItem[]; webs: Web[]; nextId: number };
  sec: number; over: false | 'complete' | 'defeated';
};
export type PartyResults = { won: boolean; sec: number; outposts: number; of: number; players: { id: string; name: string; kills: number; outposts: number; coins: number; mvp: boolean }[] };

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

export function newParty(env: QuestEnv, seed: number, who: { id: string; name: string }[], level: number): RaidParty {
  const field = newField(seed ^ 0x6d2b79f5), { raid, start } = newRaid(env, field, seed, level, who.length), spots = around(env, start, who.length);
  const players = who.map(({ id, name }, i): PartyPlayer => {
    const arsenal = newArsenal((seed ^ 0x2545f491) + i * 7919), abilities = newAbilities(DEFAULT_SKILL);
    arsenal.missiles = RAID.missiles; abilities.uses = 0;
    return {
      id, name, pos: spots[i], heading: 0, speed: 0, fire: false, outSec: 0, jump: 0, gone: false, outposts: 0,
      q: { kind: 'raid', stops: [], timeLeftSec: 1e6, totalTimeSec: 1e6, over: false, seed: seed + i, counters: { hearts: arsenal.hearts, sec: 0 }, enemies: newField(1, START_GRACE_SEC), arsenal, abilities, raid },
    };
  });
  return { raid, players, field, street: { monsters: [], items: [], webs: [], nextId: 1 }, sec: 0, over: false };
}

/** `n` places on the streets by `p`, a vehicle's length apart. */
export function around(env: QuestEnv, p: Vec2, n: number): Vec2[] {
  const g = roadGraph(env.map), main = mainNetwork(g), from = nearestMainNode(g, p), out: Vec2[] = [{ ...g.nodes[from] }];
  // Along the streets out of the nearest corner, corner by corner.
  const seen = new Set([from]), queue = [from];
  while (queue.length && out.length < n && seen.size < 200) {
    const i = queue.shift()!;
    for (const { to, len } of g.adj[i]) {
      for (let m = 13; m <= len && out.length < n; m += 13) {
        const a = g.nodes[i], b = g.nodes[to], q = { x: a.x + ((b.x - a.x) * m) / len, y: a.y + ((b.y - a.y) * m) / len };
        if (out.every(o => dist(o, q) >= 12)) out.push(q);
      }
      if (main[to] && !seen.has(to)) { seen.add(to); queue.push(to); }
    }
  }
  while (out.length < n) out.push({ ...out[0] });
  return out;
}

/** A player's device has gone: they're out of it until it is heard from again. */
export function dropPlayer(p: RaidParty, id: string): void { const x = p.players.find(y => y.id === id); if (x) { x.gone = true; x.fire = false; clearAir(x); } }

/** Nothing of theirs is left in the air (nobody would be stepping it). */
function clearAir(x: PartyPlayer): void {
  const a = x.q.arsenal!, ab = x.q.abilities!;
  a.shots = []; a.missileList = []; a.bombList = []; a.poofs = []; a.holeList = []; a.beam = 0; a.grab = null; a.jumping = a.wet = false; ab.bounces = []; ab.decoy = null;
}

/** Hands a player the shared lists (all of them, or the part that is theirs to step). */
function lend(p: RaidParty, x: PartyPlayer): void {
  const f = x.q.enemies!, a = x.q.arsenal!, { field, street } = p;
  f.enemies = field.enemies; f.bullets = field.bullets; f.melons = field.melons; f.rockets = field.rockets; f.mines = field.mines; f.mineBlasts = field.mineBlasts; f.nextId = field.nextId; f.seed = field.seed;
  a.monsters = street.monsters; a.items = street.items; a.webs = street.webs; a.nextId = street.nextId;
}
function giveBack(p: RaidParty, x: PartyPlayer): void {
  const f = x.q.enemies!, a = x.q.arsenal!, { field, street } = p;
  field.enemies = f.enemies; field.bullets = f.bullets; field.melons = f.melons; field.rockets = f.rockets; field.mines = f.mines; field.mineBlasts = f.mineBlasts; field.nextId = f.nextId; field.seed = f.seed;
  street.monsters = a.monsters; street.items = a.items; street.webs = a.webs; street.nextId = a.nextId;
}
/** Each thing goes to the player it is nearest to. */
function share<T>(list: readonly T[], up: PartyPlayer[], at: (t: T) => Vec2): T[][] {
  const out: T[][] = up.map(() => []);
  for (const t of list) { const q = at(t); let best = 0, bd = Infinity; up.forEach((x, i) => { const m = dist(x.pos, q); if (m < bd) { bd = m; best = i; } }); out[best].push(t); }
  return out;
}

const standing = (p: RaidParty) => p.field.enemies.filter(e => e.site !== undefined).length;

export function stepParty(p: RaidParty, dt: number, env: QuestEnv, inputs: Record<string, PartyInput | undefined>): void {
  if (p.over) return;
  p.sec += dt;
  const g = roadGraph(env.map), solid = (q: Vec2) => { const t = surfaceAt(env.index, q); return t === 'building' || t === 'water'; };
  const press = new Map<string, PartyInput>();
  for (const x of p.players) {
    const i = inputs[x.id];
    x.q.counters.sec = p.sec;
    // Back after a dropped connection: where they were, in what they had.
    if (i && x.gone) { x.gone = false; if (x.outSec === 0) { x.jump += 1; x.speed = 0; x.q.enemies!.invulnSec = PARTY.safeSec; } }
    if (x.gone) continue;
    if (x.outSec > 0) { x.outSec = Math.max(0, x.outSec - dt); if (x.outSec === 0) comeBack(p, x, env); continue; }
    if (!i || i.jump !== x.jump) continue;
    x.pos = { ...i.pos }; x.heading = i.heading; x.speed = i.speed; x.fire = i.fire;
    press.set(x.id, i);
  }
  const up = p.players.filter(x => !x.gone && x.outSec === 0), heat = stepHeat(raidStep(p.raid), env.trueSize);
  for (const x of p.players) warm(x.q.enemies!, x.q.arsenal!, heat);
  const ctx = (x: PartyPlayer, shot = false): TickCtx => ({ pos: x.pos, heading: x.heading, speed: x.speed, fire: x.fire, crashed: false, shot, special: press.get(x.id)?.special, swap: press.get(x.id)?.swap });
  const out = (x: PartyPlayer) => knockOut(x);
  // What they pressed.
  for (const x of up) {
    const i = press.get(x.id), ab = x.q.abilities!;
    if (i?.dash && pressDash(ab, x.pos, x.heading)) x.q.arsenal!.stuckSec = 0;
    if (i?.skill) { lend(p, x); pressSkill(ab, x.q, x.pos, x.heading); giveBack(p, x); }
  }
  // The machines and their shots, each against whoever is nearest (a boss's attacks: against everyone).
  const shot = new Set<PartyPlayer>();
  if (up.length) {
    const f = p.field, parts = { enemies: share(f.enemies, up, e => e.pos), bullets: share(f.bullets, up, b => b.pos), melons: share(f.melons, up, m => m.to), rockets: share(f.rockets, up, r => r.pos), mines: share(f.mines, up, m => m.pos) };
    const next: Pick<EnemyField, 'enemies' | 'bullets' | 'melons' | 'rockets' | 'mines' | 'mineBlasts'> = { enemies: [], bullets: [], melons: [], rockets: [], mines: [], mineBlasts: [] };
    const body = (x: PartyPlayer): Body => ({
      me: x.pos, hull: hullAt(x.pos, x.heading, bodyOf(x.q, env)), ab: x.q.abilities,
      touch: () => {
        const own = x.q.enemies!, ab = x.q.abilities;
        if (dashing(ab) || own.graceSec > 0) return;
        if (deflecting(ab)) { if (!ab!.stopped) noteStopped(ab!, x.pos); return; }
        if (own.invulnSec > 0) return;
        own.invulnSec = HIT_INVULN_SEC; own.hits += 1; pushFx(own.fx, { k: 'hurt', pos: { ...x.pos } }); shot.add(x);
      },
    });
    up.forEach((x, i) => {
      const own = x.q.enemies!;
      own.enemies = parts.enemies[i]; own.bullets = parts.bullets[i]; own.melons = parts.melons[i]; own.rockets = parts.rockets[i]; own.mines = parts.mines[i]; own.mineBlasts = [];
      own.nextId = f.nextId; own.seed = f.seed;
      const vel = { x: Math.cos(x.heading) * x.speed, y: Math.sin(x.heading) * x.speed };
      if (stepEnemies(own, dt, x.pos, vel, solid, hullAt(x.pos, x.heading, bodyOf(x.q, env)), x.q.abilities, g, aloft(x.q.arsenal!), up.filter(y => y !== x).map(body)).hit) shot.add(x);
      f.nextId = own.nextId; f.seed = own.seed;
      for (const k of ['enemies', 'bullets', 'melons', 'rockets', 'mines', 'mineBlasts'] as const) (next[k] as unknown[]).push(...own[k]);
    });
    Object.assign(f, next);
  }
  // Everyone's gun, missiles and bombs.
  for (const x of up) {
    const sites = standing(p);
    lend(p, x);
    const ok = shootOn(x.q, dt, env, ctx(x, shot.has(x)));
    giveBack(p, x);
    x.outposts += sites - standing(p);
    if (!ok) out(x);
  }
  // The monsters and webs, each after whoever is nearest.
  let on = up.filter(x => x.outSec === 0);
  if (on.length) {
    const mine = share(p.street.monsters, on, m => m.pos), webs = share(p.street.webs, on, w => w.pos), after: StreetMonster[] = [], left: Web[] = [];
    on.forEach((x, i) => {
      const a = x.q.arsenal!;
      lend(p, x); a.monsters = mine[i]; a.webs = webs[i];
      const ok = monstersOn(x.q, dt, env, ctx(x));
      after.push(...a.monsters); left.push(...a.webs);
      a.monsters = p.street.monsters; a.webs = p.street.webs; giveBack(p, x);
      if (!ok) out(x);
    });
    p.street.monsters = after; p.street.webs = left;
  }
  on = up.filter(x => x.outSec === 0);
  for (const x of on) { const sites = standing(p); lend(p, x); const ok = driveOn(x.q, dt, env, ctx(x)); giveBack(p, x); x.outposts += sites - standing(p); if (!ok) out(x); }
  const won = stepRaid(p.raid, { field: p.field, street: p.street, players: p.players.map(x => ({ pos: x.pos, ars: x.q.arsenal!, out: x.gone || x.outSec > 0 })) }, dt, env);
  if (won) p.over = 'complete';
  const gift = takeGift(p.field.enemies);
  for (const x of p.players) {
    const a = x.q.arsenal!;
    lend(p, x);
    placeFallen(a, g, p.sec);
    if (on.includes(x) && x.outSec === 0) {
      if (gift) a.items.push({ id: a.nextId++, kind: 'repair', pos: { ...g.nodes[nearestNode(g, x.pos)] } });
      // What lies far off doesn't count against a new disc here.
      const far = a.items.filter(it => dist(it.pos, x.pos) > PARTY.ownM);
      a.items = a.items.filter(it => dist(it.pos, x.pos) <= PARTY.ownM);
      if (p.raid.alert > 0 && TIERS[a.tier] !== 'gunship') flightDisc(a, env.map, x.pos);
      streetSupplies(a, dt, env.map, x.pos);
      a.items = [...far, ...a.items];
    }
    giveBack(p, x);
    x.q.counters.hearts = a.hearts;
    tickAbilities(x.q.abilities!, dt);
  }
  if (on.length) p.street.items = p.street.items.filter(it => on.some(x => dist(x.pos, it.pos) <= PARTY.forgetM));
  if (!p.over && p.players.some(x => !x.gone) && p.players.every(x => x.gone || x.outSec > 0)) p.over = 'defeated';
}

function knockOut(x: PartyPlayer): void {
  const a = x.q.arsenal!;
  x.outSec = PARTY.outSec; x.q.over = false; x.fire = false; clearAir(x);
  a.hearts = 0; a.stuckSec = 0; a.air = newFlight(); a.boosts = { armour: 0, speed: 0, rapid: 0 }; a.power = null; a.banner = null;
}

/** Back beside the nearest teammate still going, one vehicle below the team's best. */
function comeBack(p: RaidParty, x: PartyPlayer, env: QuestEnv): void {
  const mates = p.players.filter(y => y !== x && !y.gone && y.outSec === 0).sort((a, b) => dist(a.pos, x.pos) - dist(b.pos, x.pos)), a = x.q.arsenal!;
  const best = mates.length ? Math.max(...mates.map(y => y.q.arsenal!.tier)) : a.tier;
  setTier(a, Math.max(0, best - 1)); a.banner = null; a.hearts = tierDef(a).hearts;
  if (mates.length) x.pos = around(env, mates[0].pos, 3).find(q => dist(q, mates[0].pos) >= 7) ?? { ...mates[0].pos };
  x.speed = 0; x.jump += 1; x.q.enemies!.invulnSec = PARTY.safeSec; x.q.over = false;
}

/** Everything that happened since last asked, and to whom. */
export function takePartyFx(p: RaidParty): [string, Fx][] {
  const out: [string, Fx][] = p.field.fx.splice(0).map(e => ['', e]);
  for (const x of p.players) for (const list of [x.q.enemies!.fx, x.q.arsenal!.fx, x.q.abilities!.fx]) out.push(...list.splice(0).map((e): [string, Fx] => [x.id, e]));
  return out;
}

const HQ_COINS = 60, PER_KILL = 2, OUTPOST_WORTH = 10;
export function partyResults(p: RaidParty): PartyResults {
  const down = p.raid.sites.filter(s => s.down).length, won = p.over === 'complete';
  const worth = (x: PartyPlayer) => x.q.arsenal!.kills + OUTPOST_WORTH * x.outposts, top = p.players.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  return {
    won, sec: p.sec, outposts: down, of: p.raid.sites.length,
    players: p.players.map(x => ({ id: x.id, name: x.name, kills: x.q.arsenal!.kills, outposts: x.outposts, coins: RAID.coins * down + (won ? HQ_COINS : 0) + PER_KILL * x.q.arsenal!.kills, mvp: x === top })),
  };
}
