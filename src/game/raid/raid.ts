import { surfaceAt } from '../../map/spatial';
import type { Vec2 } from '../../map/types';
import { STRINGS } from '../../strings';
import { WEAPON_KINDS } from '../weaponData';
import { BANNER_SEC, TIERS, hasScifi, rollItem, setTier, tierDef, type Arsenal, type ArsItem } from '../arsenal';
import { MONSTERS } from '../battle/battle';
import { BIG, GIANTS, makeBoss, makeGiant } from '../bosses';
import { HQ_TOWERS, KIND, hqAt, isHq, type HqKind } from '../bossKinds';
import { SHOOTER_HP } from '../breakthrough';
import { addEnemy, roadsideSpot, type Enemy, type EnemyField } from '../enemies';
import { pushFx } from '../fx';
import { calmHeli } from '../helicopter';
import { roomForMonster } from '../monsterTricks';
import { roomFor } from '../newEnemies';
import { mainNetwork, nearestMainNode, roadGraph, type RoadGraph } from '../quests/roadGraph';
import { survivalKinds, survivalMachines, survivalMonsters } from '../quests/survivalKinds';
import type { QuestEnv } from '../quests/types';
import { createRng } from '../rng';
import type { StreetMonster } from '../streetMonsters';
import { APART_M, FROM_HQ_M, FROM_START_M, raidLayout } from './layout';

/**
 * Destroy the HQ: you attack. Three outposts call for help and send patrols; each one you destroy gives everyone the
 * next vehicle and raises the alert. With the last, the headquarters' dome goes down. Plain data; the rules take a list
 * of players (one, when you're alone).
 */
export const RAID = {
  outposts: 3, outpostHp: 60, towerHp: 40, apartM: APART_M, fromStartM: FROM_START_M, fromHqM: FROM_HQ_M,
  /** Guards at the first outpost you go for, the second, and so on. */
  machines: [2, 3, 4], monsters: [3, 4, 5],
  /** Guards appear before you can see them, wake when you're near, and let you go once you're this far from their outpost. */
  placeM: 170, wakeM: 60, leashM: 120,
  /** Nobody is this near: what gave up goes back home, unseen. */
  unseenM: 130, seenM: 90,
  callEverySec: 8, callFirstSec: 2, calledMost: [2, 3, 4], clearM: 30, patrolClearM: 70, attackedSec: 8,
  patrol: 2, patrolMost: 6, patrolSec: [30, 27, 23, 20], quietM: 100, lostM: 250, machineShare: 0.25,
  /** Camps on the way: a few machines and monsters on a street corner, with things to take. */
  camp: { machines: [1, 2, 2, 3], monsters: [2, 2, 3, 3], items: 2, clearM: 90, apartM: 90, most: 6 },
  /** You set out with these, for the guards of the first outpost. */
  missiles: 6,
  /** Each level adds this much health, up to twice; so does each friend. From this level there's a fourth outpost (the Gunship), and more time for the stars. */
  perLevel: 0.15, levelMost: 2, perFriend: 0.5, fourFrom: 3, moreSec: 90,
  items: 2, coins: 15, starSec: [420, 600] as const,
  /** What can turn up at each alert, as if Survival had lasted this long. */
  alertSec: [50, 125, 185, 245, 300],
};

export type RaidSite = { pos: Vec2; down: boolean; /** Its guards are out. */ guarded: boolean; hp: number; /** Still calling for help for this long, and until the next one comes. */ alarmSec: number; callIn: number };
export type RaidState = { level: number; sites: RaidSite[]; /** Between the outposts (`out`: its people are). */ camps: { pos: Vec2; out: boolean }[]; hq: { pos: Vec2; open: boolean; kind: HqKind; /** The hive's core: until its next monster. */ hatchIn: number }; alert: number; patrolIn: number; giantOut: boolean; seed: number; /** How many players it was laid out for, and whose turn it is for a patrol. */ team: number; turn: number };
/** One of the attackers. */
export type RaidPlayer = { pos: Vec2; ars: Arsenal; /** Knocked out: still gets what the team wins, but nobody comes after them. */ out?: boolean };
/** Everything a raid's rules touch. The monsters are the streets', shared by all. */
export type RaidWorld = { field: EnemyField; street: { monsters: StreetMonster[]; items: ArsItem[]; nextId: number }; players: RaidPlayer[] };

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const rngOf = (r: RaidState) => () => { r.seed = (Math.imul(r.seed, 1103515245) + 12345) >>> 0; return r.seed / 2 ** 32; };
const pick = <T>(xs: readonly T[], x: number) => xs[Math.floor(x * xs.length) % xs.length];
const byAlert = (r: RaidState, xs: readonly number[]) => xs[Math.min(r.alert, xs.length - 1)];
/** From level 2, tougher kinds from the start. */
const secFor = (r: RaidState) => RAID.alertSec[Math.min(r.alert + Math.min(r.level - 1, 2), RAID.alertSec.length - 1)];
/** How much more health outposts, gun towers and the core have. */
export const toughness = (level: number, team: number) => Math.min(RAID.levelMost, 1 + RAID.perLevel * (level - 1)) * (1 + RAID.perFriend * (team - 1));
export const outpostsAt = (level: number) => RAID.outposts + (level >= RAID.fourFrom ? 1 : 0);
/** The times for 3 and 2 stars: a fourth outpost gives you longer. */
export const starTimes = (outposts: number) => RAID.starSec.map(s => s + RAID.moreSec * (outposts - RAID.outposts));

/** Where a headquarters' tower stands: at its side of it, or the nearest place round it that is not in a house (your shots wouldn't reach it there). */
function towerSpot(env: QuestEnv, hq: Vec2, a: number, there: readonly Enemy[]): Vec2 {
  const at = (turn: number, m: number) => ({ x: hq.x + Math.cos(a + turn) * m, y: hq.y + Math.sin(a + turn) * m }), M = BIG.hq.towerM, spots: { p: Vec2; far: number }[] = [];
  for (let k = -12; k <= 12; k++) for (const m of [M, M - 3, M + 3, M + 6]) { const p = at((k * Math.PI) / 12, m); spots.push({ p, far: dist(p, at(0, M)) }); }
  return spots.sort((x, y) => x.far - y.far).find(({ p }) => surfaceAt(env.index, p) !== 'building' && there.every(e => e.pos === hq || dist(e.pos, p) >= 8))?.p ?? at(0, M);
}

/** Puts the outposts and the headquarters into `field`. */
export function newRaid(env: QuestEnv, field: EnemyField, seed: number, level = 1, team = 1): { raid: RaidState; start: Vec2 } {
  const { start, hq, sites } = raidLayout(env, seed, outpostsAt(level)), tough = toughness(level, team), type = hqAt(level), outpostHp = Math.round(RAID.outpostHp * tough);
  sites.forEach((p, i) => { const e = addEnemy(field, 'outpost', p); e.site = i; e.hp = e.maxHp = outpostHp; });
  const core = addEnemy(field, type, hq);
  makeBoss(core, 1); core.hp = core.boss!.maxHp = Math.round(BIG.hq.hp * tough); core.idle = core.locked = true;
  HQ_TOWERS[type].forEach((kind, i) => {
    const t = addEnemy(field, kind, towerSpot(env, hq, Math.PI / 4 + (i * Math.PI) / 2, field.enemies));
    t.tower = t.idle = t.locked = true; if (type === 'silo' || type === 'hive') t.cd = 1 + (i % 2) * (type === 'silo' ? 3 : 2) + (type === 'hive' ? i : 0);
    t.hp = t.maxHp = Math.round(RAID.towerHp * tough);
  });
  return {
    start,
    raid: {
      level, team, turn: 0, hq: { pos: { ...hq }, open: false, kind: type, hatchIn: 2 }, alert: 0, patrolIn: RAID.patrolSec[0], giantOut: false, seed: (seed ^ 0x2f0b4c47) >>> 0 || 1,
      camps: campsOn(roadGraph(env.map), start, hq, sites),
      sites: sites.map(pos => ({ pos: { ...pos }, down: false, guarded: false, hp: outpostHp, alarmSec: 0, callIn: RAID.callFirstSec })),
    },
  };
}

/** Street corners half way from the start to each outpost, between outposts, and on to the headquarters, clear of all of those. */
function campsOn(g: RoadGraph, start: Vec2, hq: Vec2, sites: Vec2[]): RaidState['camps'] {
  const out: RaidState['camps'] = [], C = RAID.camp;
  const ways: [Vec2, Vec2][] = [...sites.map((s): [Vec2, Vec2] => [start, s]), ...sites.flatMap((s, i) => sites.slice(i + 1).map((t): [Vec2, Vec2] => [s, t])), ...sites.map((s): [Vec2, Vec2] => [s, hq])];
  for (const [a, b] of ways) {
    if (out.length >= C.most) break;
    const pos = g.nodes[nearestMainNode(g, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })];
    if ([start, hq, ...sites].every(p => dist(p, pos) >= C.clearM) && out.every(c => dist(c.pos, pos) >= C.apartM)) out.push({ pos: { ...pos }, out: false });
  }
  return out;
}

/** One step. True once the headquarters is gone. */
export function stepRaid(r: RaidState, w: RaidWorld, dt: number, env: QuestEnv): boolean {
  const g = roadGraph(env.map), up = w.players.filter(x => !x.out), near = (p: Vec2) => Math.min(...up.map(x => dist(x.pos, p)));
  r.sites.forEach((s, i) => {
    if (s.down) return;
    const e = w.field.enemies.find(x => x.site === i);
    if (!e) { falls(r, w, i); return; }
    if (!s.guarded && near(s.pos) <= RAID.placeM) { s.guarded = true; placeGuards(r, w, i, env, g); }
    if (s.guarded && !r.giantOut && r.sites.filter(x => !x.down).length === 1) { r.giantOut = true; placeGiant(r, w, i, env, near); }
    callHelp(r, w, i, e, dt, g, near);
  });
  r.camps.forEach((c, k) => { const m = near(c.pos); if (!c.out && !r.hq.open && m <= RAID.placeM && m >= RAID.clearM) { c.out = true; placeCamp(r, w, k, env, g); } });
  if (!up.length) return false;
  leash(r, w, near);
  patrols(r, w, dt, env, g, near);
  if (!r.hq.open) return false;
  const core = w.field.enemies.find(e => isHq(e.kind));
  if (core) r.hq.pos = { ...core.pos };
  if (r.hq.kind === 'hive') hatch(r, w, dt, g, near);
  if (core?.locked && !w.field.enemies.some(e => e.tower)) core.locked = undefined;
  return !core;
}

/** An outpost is gone: everyone moves up a vehicle and is repaired, the alert goes up, and after the last the dome drops. */
function falls(r: RaidState, w: RaidWorld, i: number) {
  const s = r.sites[i];
  s.down = true; r.alert += 1;
  // The fourth gives the Gunship.
  const best = TIERS.indexOf(r.alert > RAID.outposts ? 'gunship' : 'mbt');
  const last = r.sites.every(x => x.down);
  w.players.forEach((p, n) => {
    if (p.ars.tier < best) setTier(p.ars, p.ars.tier + 1); else p.ars.hearts = Math.max(p.ars.hearts, tierDef(p.ars).hearts);
    p.ars.banner = { text: last ? STRINGS.raidDome : STRINGS.raidOutpostDown(tierDef(p.ars).name), sec: last ? 2 * BANNER_SEC : BANNER_SEC };
    if (n === 0) p.ars.fallen.push({ pos: { ...s.pos }, items: RAID.items * w.players.length, boss: false, arms: w.players.length });
  });
  // For whoever would rather have the sci-fi one.
  const swaps = w.players.filter(p => hasScifi(p.ars.tier)).length;
  if (swaps) w.players[0].ars.fallen[w.players[0].ars.fallen.length - 1].swaps = swaps;
  if (!last) return;
  r.hq.open = true;
  for (const e of w.field.enemies) if (isHq(e.kind) || e.tower) { e.idle = undefined; if (e.tower) e.locked = undefined; }
  pushFx(w.field.fx, { k: 'domeDown', pos: { ...r.hq.pos } });
}

/** A street corner `minM`–`maxM` from `p` that `ok`s, if there is one. */
function cornerIf(g: RoadGraph, rnd: () => number, p: Vec2, minM: number, maxM: number, ok: (q: Vec2) => boolean): Vec2 | null {
  const main = mainNetwork(g), some = g.nodes.filter((n, i) => { const m = main[i] ? dist(n, p) : Infinity; return m >= minM && m <= maxM && ok(n); });
  return some.length ? { ...pick(some, rnd()) } : null;
}

/** A street corner `minM`–`maxM` from `p` (or the nearest one there is). */
function corner(g: RoadGraph, rnd: () => number, p: Vec2, minM: number, maxM: number): Vec2 {
  const main = mainNetwork(g), some = g.nodes.filter((n, i) => { const m = main[i] ? dist(n, p) : Infinity; return m >= minM && m <= maxM; });
  return { ...(some.length ? pick(some, rnd()) : g.nodes[nearestMainNode(g, p)]) };
}

function addMonster(r: RaidState, w: RaidWorld, pos: Vec2, marks: Partial<StreetMonster>) {
  const rnd = rngOf(r), kinds = survivalMonsters(secFor(r)).filter(k => roomForMonster(w.street.monsters, k, pos));
  if (!kinds.length) return;
  const kind = pick(kinds, rnd());
  w.street.monsters.push({ id: w.street.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1, awake: false, frozenSec: 0, ...marks });
}

function placeGuards(r: RaidState, w: RaidWorld, i: number, env: QuestEnv, g: RoadGraph) {
  const rnd = rngOf(r), { pos } = r.sites[i], sec = secFor(r);
  for (let t = 0, n = 0; t < 60 && n < byAlert(r, RAID.machines) + r.team - 1; t++) {
    const p = roadsideSpot(env.map, createRng(rnd() * 2 ** 31), pos, 12, 45) ?? roadsideSpot(env.map, createRng(rnd() * 2 ** 31), pos, 5, 100);
    // Not on top of one another, if there's any room.
    if (!p || (t < 40 && w.field.enemies.some(e => dist(e.pos, p) < 8))) continue;
    const any = pick(survivalMachines(sec), rnd()), kind = roomFor(w.field, any, p) ? any : pick(survivalKinds(sec), rnd()), e = addEnemy(w.field, kind, p);
    e.hp = SHOOTER_HP[kind] + r.alert; e.post = i; e.home = { ...p }; e.idle = true; n++;
  }
  // Somewhere to patch up, a little way off.
  for (let n = 0; n < w.players.length; n++) w.street.items.push({ id: w.street.nextId++, kind: 'repair', pos: corner(g, rnd, pos, 65, 100) });
  for (let n = 0; n < byAlert(r, RAID.monsters) + r.team - 1; n++) { const p = corner(g, rnd, pos, 10, 60); addMonster(r, w, p, { post: i, home: { ...p } }); }
}

/** A Monster hive: its egg sacs hatch monsters, and so does its core once it's open; only so many at once, never on top of anyone. */
function hatch(r: RaidState, w: RaidWorld, dt: number, g: RoadGraph, near: (p: Vec2) => number) {
  const N = KIND.hive, room = () => w.street.monsters.filter(m => m.hatched).length < N.most + N.morePerFriend * (r.team - 1);
  const out = (p: Vec2) => { const at = near(p) >= N.clearM ? p : cornerIf(g, rngOf(r), p, 10, 60, q => near(q) >= N.clearM); if (at) addMonster(r, w, at, { hatched: true, awake: true, harmlessSec: N.harmlessSec }); };
  // Asleep while nobody is near.
  if (near(r.hq.pos) > 110) return;
  for (const e of w.field.enemies) {
    if (e.kind !== 'eggSac' || (e.frozenSec ?? 0) > 0) continue;
    e.cd -= dt; e.open = e.cd <= N.swellSec && room() ? Math.max(0.01, e.cd) : undefined;
    if (e.cd <= 0) { e.cd = N.sacSec; if (room()) out(e.pos); }
  }
  const core = w.field.enemies.find(e => e.kind === 'hive');
  if (!core || core.locked || (core.frozenSec ?? 0) > 0 || (r.hq.hatchIn -= dt) > 0) return;
  r.hq.hatchIn = core.boss!.phase === 3 ? N.lastSec : N.coreSec;
  if (room()) out(core.pos);
}

/** A camp: who's there, and what they guard. (Its post comes after the outposts'.) */
function placeCamp(r: RaidState, w: RaidWorld, k: number, env: QuestEnv, g: RoadGraph) {
  const C = RAID.camp, rnd = rngOf(r), { pos } = r.camps[k], post = r.sites.length + k, sec = secFor(r);
  for (let t = 0, n = 0; t < 40 && n < byAlert(r, C.machines) + r.team - 1; t++) {
    const p = roadsideSpot(env.map, createRng(rnd() * 2 ** 31), pos, 6, 35);
    if (!p || w.field.enemies.some(e => dist(e.pos, p) < 8)) continue;
    const kind = pick(survivalKinds(sec), rnd()), e = addEnemy(w.field, kind, p);
    e.hp = SHOOTER_HP[kind] + r.alert; e.post = post; e.home = { ...p }; e.idle = true; n++;
  }
  for (let n = 0; n < byAlert(r, C.monsters) + r.team - 1; n++) { const p = corner(g, rnd, pos, 0, 45); addMonster(r, w, p, { post, home: { ...p } }); }
  for (let n = 0; n < C.items * w.players.length; n++) {
    const a = (n / (C.items * w.players.length)) * Math.PI * 2;
    w.street.items.push({ id: w.street.nextId++, kind: n % 2 ? pick(WEAPON_KINDS, rnd()) : rollItem(rnd()), pos: { x: pos.x + Math.cos(a) * 3.5, y: pos.y + Math.sin(a) * 3.5 } });
  }
}

/** The last outpost has a giant. */
function placeGiant(r: RaidState, w: RaidWorld, i: number, env: QuestEnv, near: (p: Vec2) => number) {
  const rnd = rngOf(r), { pos } = r.sites[i], seed = createRng(rnd() * 2 ** 31);
  // Not on top of anyone who is already there.
  let p: Vec2 | null = null;
  for (let t = 0; t < 40 && !(p && near(p) >= RAID.clearM); t++) p = roadsideSpot(env.map, seed, pos, 18, t < 20 ? 45 : 80) ?? roadsideSpot(env.map, seed, pos, 5, 120);
  if (!p) return;
  const kind = pick(GIANTS, rnd()), e = addEnemy(w.field, kind, p);
  e.hp = SHOOTER_HP[kind] + r.alert; makeGiant(e); e.post = i; e.home = { ...p }; e.idle = true;
  if (near(p) <= RAID.seenM) pushFx(w.field.fx, { k: 'bigIn', pos: { ...p }, kind });
}

/** An outpost under attack calls a monster every few seconds. */
function callHelp(r: RaidState, w: RaidWorld, i: number, e: Enemy, dt: number, g: RoadGraph, near: (p: Vec2) => number) {
  const s = r.sites[i], hp = e.hp ?? 0;
  s.alarmSec = hp < s.hp ? RAID.attackedSec : Math.max(0, s.alarmSec - dt);
  s.hp = hp;
  if (s.alarmSec === 0) return;
  s.callIn -= dt;
  if (s.callIn > 0) return;
  s.callIn = RAID.callEverySec;
  if (w.street.monsters.filter(m => m.called && m.post === i).length >= byAlert(r, RAID.calledMost)) return;
  // Never on top of anyone.
  const p = cornerIf(g, rngOf(r), s.pos, 25, 60, q => near(q) >= RAID.clearM) ?? cornerIf(g, rngOf(r), s.pos, 10, 100, q => near(q) >= RAID.clearM);
  if (!p) return;
  addMonster(r, w, p, { post: i, home: { ...p }, called: true, awake: true });
}

/** An outpost's guards sleep until you're near, let you go when you're far from it, and are back home once nobody can see. */
function leash(r: RaidState, w: RaidWorld, near: (p: Vec2) => number) {
  const far = [...r.sites, ...r.camps].map(s => near(s.pos) > RAID.leashM);
  for (const e of w.field.enemies) {
    if (e.post === undefined || !e.home) continue;
    if (!far[e.post]) { if (e.idle && near(e.pos) <= RAID.wakeM) e.idle = undefined; continue; }
    if (!e.idle) { e.idle = true; e.aim = e.zap = e.wind = e.ram = e.lay = undefined; e.burst = 0; e.again = false; calmHeli(e); }
    if (near(e.pos) > RAID.unseenM) e.pos = { ...e.home };
  }
  w.street.monsters = w.street.monsters.filter(m => {
    if (m.post === undefined || !m.home) return near(m.pos) <= RAID.lostM;
    if (!far[m.post]) { m.idle = undefined; return true; }
    if (m.hop) return true;
    if (!m.idle) { m.idle = true; m.awake = false; m.fuse = m.brew = m.dig = undefined; }
    if (near(m.pos) > RAID.unseenM) { m.pos = { ...m.home }; m.next = -1; }
    return true;
  });
  w.field.enemies = w.field.enemies.filter(e => !e.patrol || near(e.pos) <= RAID.lostM);
}

/** Two at a time come for you on the way (for each player in turn), but not while you're at an outpost or the headquarters is open. */
function patrols(r: RaidState, w: RaidWorld, dt: number, env: QuestEnv, g: RoadGraph, near: (p: Vec2) => number) {
  if (r.hq.open || r.sites.some(s => !s.down && near(s.pos) <= RAID.quietM)) return;
  r.patrolIn -= dt;
  if (r.patrolIn > 0) return;
  r.patrolIn = byAlert(r, RAID.patrolSec);
  const out = w.field.enemies.filter(e => e.patrol).length + w.street.monsters.filter(m => m.patrol).length;
  if (out + RAID.patrol > RAID.patrolMost + 2 * (r.team - 1)) return;
  const rnd = rngOf(r), up = w.players.filter(p => !p.out);
  if (!up.length) return;
  const at = up[r.turn++ % up.length].pos;
  for (let n = 0; n < RAID.patrol; n++) {
    const p = cornerIf(g, rnd, at, 80, 140, q => near(q) >= RAID.patrolClearM);
    if (!p) continue;
    const kinds = survivalMachines(secFor(r)).filter(k => (k === 'rammer' || k === 'helicopter') && roomFor(w.field, k, p));
    if (n === 0 && kinds.length && rnd() < RAID.machineShare) {
      const kind = pick(kinds, rnd()), e = addEnemy(w.field, kind, p); e.hp = SHOOTER_HP[kind] + r.alert; e.patrol = true;
    } else addMonster(r, w, p, { patrol: true, awake: true });
  }
}
