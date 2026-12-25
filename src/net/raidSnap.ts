import type { Abilities } from '../game/abilities';
import { newAbilities } from '../game/abilities';
import { craftOf, newArsenal, type Arsenal } from '../game/arsenal';
import type { BShot } from '../game/breakthrough';
import { newField, type Enemy, type EnemyField } from '../game/enemies';
import { isHq } from '../game/bossKinds';
import type { Fx } from '../game/fx';
import type { QuestState } from '../game/quests/types';
import { fmtTime } from '../game/quests/race';
import type { PartyPlayer, PartyResults, RaidParty } from '../game/raid/party';
import { STRINGS } from '../strings';
import type { RaidState } from '../game/raid/raid';
import type { StreetMonster } from '../game/streetMonsters';
import type { Vec2 } from '../map/types';

/**
 * Destroy the HQ with friends, on the wire and on the screen. Every device draws a raid from an ordinary raid quest (`raidQuest`), so the
 * solo screen shows it as it is: the host builds that quest from its own raid, a guest from the snapshots.
 */
export type Mate = { id: string; name: string; pos: Vec2; heading: number; speed: number; tier: number; air: boolean; hearts: number; invuln: number; outSec: number; gone: boolean; jump: number; kills: number; outposts: number; gun: number };
type Own = Pick<Arsenal, 'tier' | 'hearts' | 'gun' | 'missiles' | 'bombs' | 'holes' | 'power' | 'beam' | 'scifi' | 'swapped' | 'grab' | 'special' | 'boosts' | 'air' | 'banner' | 'fireCd' | 'stuckSec' | 'kills'>;
type Wire = { id: string; name: string; pos: Vec2; heading: number; speed: number; invuln: number; outSec: number; gone?: true; jump: number; outposts: number; own: Own; ab: Partial<Abilities>; shots: Num[]; missiles: Arsenal['missileList']; bombs: Arsenal['bombList']; holes: Arsenal['holeList']; poofs: Arsenal['poofs'] };
type Num = number[];
export type RaidSnap = {
  sec: number; alert: number; down: Num; open: 0 | 1;
  enemies: Partial<Enemy>[]; bullets: [string, ...number[]][]; melons: EnemyField['melons']; rockets: EnemyField['rockets']; mines: EnemyField['mines'];
  monsters: Partial<StreetMonster>[]; webs: Num[]; items: Arsenal['items']; players: Wire[]; fx: [string, Fx][];
};
/** What the screen needs, from either side. */
export type RaidView = { sec: number; alert: number; down: Num; open: boolean; field: EnemyField; monsters: StreetMonster[]; webs: Arsenal['webs']; items: Arsenal['items']; players: ViewPlayer[] };
export type ViewPlayer = Mate & { own: Own; ab: Abilities; shots: BShot[]; missiles: Arsenal['missileList']; bombs: Arsenal['bombList']; holes: Arsenal['holeList']; poofs: Arsenal['poofs'] };

/** Only what's this near somebody is sent (outposts and the headquarters always are). */
const SEND_M = 190;
const LOOKS = ['fire', 'spark', 'ray', 'slime'] as const;
const MOST = { bullets: 60, shots: 14, poofs: 6, items: 60, fx: 40 };
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Numbers to 0.01 (positions to 0.1); what's off, empty or missing isn't sent. */
export function trim<T>(v: T, key = ''): T {
  if (typeof v === 'number') { const k = key === 'x' || key === 'y' ? 10 : 100; return (Number.isFinite(v) ? Math.round(v * k) / k : 0) as T; }
  if (Array.isArray(v)) return v.map(x => trim(x)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== false && x !== null).map(([k, x]) => [k, trim(x, k)])) as T;
  return v;
}

const ownOf = (a: Arsenal): Own => ({ tier: a.tier, hearts: a.hearts, gun: a.gun, missiles: a.missiles, bombs: a.bombs, holes: a.holes, power: a.power, beam: a.beam, scifi: a.scifi, swapped: a.swapped, grab: a.grab, special: a.special, boosts: a.boosts, air: a.air, banner: a.banner, fireCd: a.fireCd, stuckSec: a.stuckSec, kills: a.kills });
const abOf = ({ skill, dashSec, dashCd, deflectSec, stopped, skillCd, uses, decoy, bounces }: Abilities): Partial<Abilities> => ({ skill, dashSec, dashCd, deflectSec, stopped, skillCd, uses, decoy, bounces });
const enemyOf = ({ home: _h, soft: _s, again: _a, waveCd: _w, burst: _b, post: _p, patrol: _q, cd, boss, ...e }: Enemy): Partial<Enemy> => ({
  ...e, ...(e.kind === 'rocketTruck' ? { cd } : {}), ...(boss ? { boss: { ...boss, n: 0, cd: 0, cd2: 0 } } : {}),
});
const monsterOf = ({ home: _h, post: _p, next: _n, cd: _c, leapt: _l, called: _k, hatched: _t, patrol: _q, ...m }: StreetMonster): Partial<StreetMonster> => m;

/** The raid as a message; `fx`: what happened since the last one. `share` (0–1) of the far-off and the short-lived is kept, to fit. */
export function packRaid(p: RaidParty, fx: [string, Fx][], share = 1): RaidSnap {
  const near = (q: Vec2) => Math.min(...p.players.filter(x => !x.gone).map(x => dist(x.pos, q))), reach = SEND_M * share, most = (n: number) => Math.max(1, Math.round(n * share));
  const f = p.field, wire = (x: PartyPlayer): Wire => {
    const a = x.q.arsenal!;
    return {
      id: x.id, name: x.name, pos: x.pos, heading: x.heading, speed: x.speed, invuln: x.q.enemies!.invulnSec, outSec: x.outSec, ...(x.gone ? { gone: true as const } : {}), jump: x.jump, outposts: x.outposts,
      own: ownOf(a), ab: abOf(x.q.abilities!), missiles: a.missileList, bombs: a.bombList, holes: a.holeList, poofs: a.poofs.slice(-most(MOST.poofs)),
      shots: a.shots.slice(-most(MOST.shots)).map(s => [s.pos.x, s.pos.y, s.dir.x, s.dir.y, s.leftM, s.power, s.ball ? 2 : s.big ? 1 : 0]),
    };
  };
  return trim({
    sec: p.sec, alert: p.raid.alert, down: p.raid.sites.map(s => (s.down ? 1 : 0)), open: p.raid.hq.open ? 1 : 0,
    enemies: f.enemies.filter(e => e.site !== undefined || isHq(e.kind) || near(e.pos) <= reach).map(enemyOf),
    bullets: f.bullets.slice(-most(MOST.bullets)).map(b => [b.kind, b.pos.x, b.pos.y, b.vel.x, b.vel.y, b.leftM, ...(b.look ? [LOOKS.indexOf(b.look)] : [])] as [string, ...number[]]),
    melons: f.melons, rockets: f.rockets, mines: f.mines.filter(m => near(m.pos) <= reach),
    monsters: p.street.monsters.filter(m => near(m.pos) <= reach).map(monsterOf), webs: p.street.webs.map(w => [w.pos.x, w.pos.y, w.dir.x, w.dir.y, w.leftM]),
    items: p.street.items.length <= most(MOST.items) ? p.street.items : p.street.items.map(it => ({ it, m: near(it.pos) })).sort((a, b) => a.m - b.m).slice(0, most(MOST.items)).map(x => x.it), players: p.players.map(wire), fx: fx.slice(-most(MOST.fx)),
  }) as RaidSnap;
}

const mateOf = (x: Omit<Wire, 'shots' | 'missiles' | 'bombs' | 'holes' | 'poofs' | 'ab'>): Mate => ({
  id: x.id, name: x.name, pos: x.pos, heading: x.heading, speed: x.speed, tier: x.own.tier, air: craftOf(x.own) !== null, hearts: x.own.hearts, invuln: x.invuln, outSec: x.outSec, gone: !!x.gone, jump: x.jump, kills: x.own.kills, outposts: x.outposts, gun: x.own.gun,
});

export function unpackRaid(s: RaidSnap): RaidView {
  const field = newField(1);
  field.enemies = s.enemies.map(e => ({ cd: 9, burst: 0, waveCd: 0, phase: 0, ...e }) as Enemy);
  field.bullets = s.bullets.map(([kind, x, y, vx, vy, leftM, look]) => ({ ...(look === undefined ? {} : { look: LOOKS[look] }), kind, pos: { x, y }, vel: { x: vx, y: vy }, r: 1, leftM, flownM: 9 }) as EnemyField['bullets'][number]);
  field.melons = s.melons; field.rockets = s.rockets; field.mines = s.mines;
  return {
    sec: s.sec, alert: s.alert, down: s.down, open: !!s.open, field, items: s.items,
    monsters: s.monsters.map(m => ({ next: -1, awake: false, frozenSec: 0, ...m }) as StreetMonster), webs: s.webs.map(([x, y, dx, dy, leftM]) => ({ pos: { x, y }, dir: { x: dx, y: dy }, leftM })),
    players: s.players.map((x): ViewPlayer => {
      const own = { ...x.own, banner: x.own.banner ?? null, power: x.own.power ?? null, grab: x.own.grab ?? null, air: { ...x.own.air, up: !!x.own.air.up, glide: x.own.air.glide ?? null } };
      return {
        ...mateOf({ ...x, own }), own, missiles: x.missiles, bombs: x.bombs, holes: x.holes, poofs: x.poofs, ab: { ...newAbilities('deflect'), ...x.ab },
        shots: x.shots.map(([px, py, dx, dy, leftM, power, big]) => ({ pos: { x: px, y: py }, dir: { x: dx, y: dy }, leftM, power, big: big === 1, flownM: 9, ...(big === 2 ? { ball: true as const } : {}) })),
      };
    }),
  };
}

/** The host's own screen, straight from its raid. */
export function viewRaid(p: RaidParty): RaidView {
  return {
    sec: p.sec, alert: p.raid.alert, down: p.raid.sites.map(s => (s.down ? 1 : 0)), open: p.raid.hq.open, field: p.field, monsters: p.street.monsters, webs: p.street.webs, items: p.street.items,
    players: p.players.map((x): ViewPlayer => {
      const a = x.q.arsenal!, own = ownOf(a);
      return { ...mateOf({ id: x.id, name: x.name, pos: x.pos, heading: x.heading, speed: x.speed, invuln: x.q.enemies!.invulnSec, outSec: x.outSec, ...(x.gone ? { gone: true as const } : {}), jump: x.jump, outposts: x.outposts, own }), own, ab: x.q.abilities!, shots: a.shots, missiles: a.missileList, bombs: a.bombList, holes: a.holeList, poofs: a.poofs };
    }),
  };
}

/** What only the one it happened to sees and hears. (Your own dash shows the moment you press it, not when the host says so.) */
const OWN_FX: ReadonlySet<Fx['k']> = new Set(['hurt', 'block', 'pickup', 'takeOff', 'touchDown']);
export const fxFor = (me: string, all: readonly [string, Fx][]): Fx[] => all.filter(([who, e]) => (who === me ? e.k !== 'dash' : !OWN_FX.has(e.k))).map(([, e]) => e);

/** The raid quest `me`'s screen draws and drives by: their own arsenal and skill, with everybody's shots in the air. */
export function raidQuest(v: RaidView, me: string, plan: RaidState, fx: Fx[]): QuestState {
  const mine = v.players.find(x => x.id === me) ?? v.players[0], all = v.players;
  const field: EnemyField = { ...v.field, invulnSec: mine.invuln, graceSec: 0, fx };
  const arsenal: Arsenal = {
    ...newArsenal(1), ...mine.own, items: v.items, monsters: v.monsters, webs: v.webs, fx: [],
    shots: all.flatMap(x => x.shots), missileList: all.flatMap(x => x.missiles), bombList: all.flatMap(x => x.bombs), holeList: all.flatMap(x => x.holes), poofs: all.flatMap(x => x.poofs),
  };
  return {
    kind: 'raid', stops: [], timeLeftSec: 1e6, totalTimeSec: 1e6, over: false, seed: 0, counters: { hearts: mine.own.hearts, sec: v.sec }, enemies: field, arsenal, abilities: { ...mine.ab, fx: [] },
    raid: { ...plan, alert: v.alert, hq: { ...plan.hq, open: v.open, /* (The Sky carrier takes off.) */ pos: v.field.enemies.find(e => isHq(e.kind))?.pos ?? plan.hq.pos }, sites: plan.sites.map((s, i) => ({ ...s, down: !!v.down[i] })) },
  };
}

/** The results list: the raid, then everyone, best first. */
export function raidLines(r: PartyResults, me: string): string[] {
  const worth = (p: PartyResults['players'][number]) => p.kills + 10 * p.outposts, ranked = r.players.map((p, i) => ({ p, i })).sort((a, b) => worth(b.p) - worth(a.p) || a.i - b.i);
  return [r.won ? STRINGS.raidWon(fmtTime(r.sec)) : STRINGS.mpRaidOutposts(r.outposts, r.of), ...ranked.map(({ p }, i) => STRINGS.mpRankRaid(i + 1, p.name, p.id === me, p.kills, p.outposts, p.mvp))];
}
