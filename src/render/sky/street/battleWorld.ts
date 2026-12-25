import type { Abilities } from '../../../game/abilities';
import { TIERS, craftOf, rideAt, spent, type Arsenal, type ArsItemKind, type SkyLook } from '../../../game/arsenal';
import { MONSTERS, leaping, vanished } from '../../../game/battle/battle';
import type { BattlePlayer, Puddle, Web } from '../../../game/battle/types';
import type { ItemKind } from '../../../game/breakthrough';
import type { EnemyField } from '../../../game/enemies';
import type { Castle, Monster, MonsterKind } from '../../../game/quests/types';
import type { RunState } from '../../../game/run';
import type { DrawnBattle } from '../../../net/protocol';
import type { ViewPlayer } from '../../../net/raidSnap';
import type { Vec2 } from '../../../map/types';
import { rideOf, type Ride } from './rides';

/** Anybody who fights: you, a teammate, another player's tank or monster. */
export type Fighter = {
  id: string; me: boolean; pos: Vec2; heading: number; speed: number; ride: Ride; craft: SkyLook | null; gun: number;
  /** Knocked out: not to be seen. Just hit: blinks. */ out: boolean; safe: boolean; name?: string;
  /** An attacker in a match. */ monster?: MonsterKind; ghost?: boolean; leaps?: boolean;
  stuckSec: number; stunSec: number; wobble: number; ab?: Abilities;
  /** Its sci-fi weapon, laser, shield and the UFO's grip. */ arms?: Pick<Arsenal, 'power' | 'beam' | 'grab' | 'boosts' | 'missiles'>;
};
/** Something to pick up. `ride`, `craft`: it is this you'd get. */
export type Disc = { id: number; pos: Vec2; icon: string; color: number; big?: true; name?: string; ride?: Ride; craft?: SkyLook; ending?: boolean };
/** One frame of a battle, whichever game it is: what stands, flies and lies about. */
export type World = {
  fighters: Fighter[]; field?: EnemyField; monsters: readonly Monster[]; discs: Disc[]; webs: readonly Web[]; puddles: readonly Puddle[]; shots: readonly { pos: Vec2; dir: Vec2; power?: number; ball?: true; big?: boolean }[];
  /** How your gun looks (its level); not given: by each shot's own power. */ gun?: number;
  missiles: Arsenal['missileList']; bombs: Arsenal['bombList']; holes: Arsenal['holeList']; castle?: Castle; flag?: Vec2;
  /** Monsters show how strong a blaster they need, against yours. */ blaster?: number; players: readonly BattlePlayer[];
};
export type Looks = { icon: Record<ArsItemKind, string>; color: Record<ArsItemKind, number> };
const PICKUPS: Record<ItemKind, { icon: string; color: number }> = { repair: { icon: '❤️', color: 0xe53935 }, blaster: { icon: '⚡', color: 0xffb300 }, engine: { icon: '⏩', color: 0xff6d00 }, shield: { icon: '🛡️', color: 0x1e88e5 } };
const CRAFT_LOOK = { heli: 'heli', jet: 'jet', star: 'star', ufo: 'saucer' } as const;
const flying = (a: Pick<Arsenal, 'tier' | 'scifi' | 'air' | 'sky'>): SkyLook | null => { const c = craftOf(a); return c && CRAFT_LOOK[c]; };
const NOTHING: Pick<World, 'monsters' | 'discs' | 'webs' | 'puddles' | 'shots' | 'missiles' | 'bombs' | 'holes' | 'players'> = { monsters: [], discs: [], webs: [], puddles: [], shots: [], missiles: [], bombs: [], holes: [], players: [] };

/** The discs on Survival's streets. */
export function discsOf(a: Arsenal, looks: Looks): Disc[] {
  return a.items.filter(it => !spent(a, it)).map(it => {
    const d: Disc = { id: it.id, pos: it.pos, icon: looks.icon[it.kind], color: looks.color[it.kind] }, up = it.kind === 'upgrade' || it.kind === 'scifi';
    if (up) d.big = true;
    const def = up ? rideAt(a.tier + 1, it.kind === 'scifi') : it.kind === 'swap' ? rideAt(a.tier, !a.scifi[a.tier]) : undefined;
    if (!def) return d;
    d.name = def.name; const tier = up ? a.tier + 1 : a.tier, scifi = up ? it.kind === 'scifi' : !a.scifi[a.tier];
    if (TIERS[tier] === 'gunship') d.craft = scifi ? 'star' : 'heli'; else d.ride = rideOf({ tier, scifi: TIERS.map(() => scifi) });
    return d;
  });
}
/** A solo battle, or a raid with friends (`mates`; `out`: you are knocked out). */
export function worldOf(run: RunState, looks: Looks, mates: readonly ViewPlayer[] = [], out = false): World {
  const q = run.quest, v = run.vehicle, a = q.arsenal, b = q.breakthrough, f = q.fight, ab = q.abilities;
  const me: Fighter = {
    id: 'me', me: true, pos: v.pos, heading: v.heading, speed: v.speed, wobble: v.wobbleSec, ride: a ? rideOf(a) : b ? b.vehicle : 'tank', craft: a ? flying(a) : null, gun: a ? a.gun : b ? b.weapon : q.counters.weapon ?? 1,
    out, safe: (q.enemies?.invulnSec ?? 0) > 0 || (f?.players[0]?.invulnSec ?? 0) > 0, stuckSec: a?.stuckSec ?? b?.stuckSec ?? f?.players[0]?.stuckSec ?? 0, stunSec: 0, ab, arms: a,
  };
  const team = mates.map((m): Fighter => ({ id: m.id, me: false, pos: m.pos, heading: m.heading, speed: m.speed, wobble: 0, ride: rideOf(m.own), craft: flying(m.own), gun: m.gun, out: m.outSec > 0, safe: m.invuln > 0, name: m.name, stuckSec: m.own.stuckSec, stunSec: 0, ab: m.ab, arms: m.own }));
  const w: World = { ...NOTHING, fighters: [me, ...team], field: q.enemies };
  if (a) Object.assign(w, { monsters: a.monsters, webs: a.webs, shots: a.shots, gun: team.length ? undefined : a.gun, missiles: a.missileList, bombs: a.bombList, holes: a.holeList, discs: discsOf(a, looks) } satisfies Partial<World>);
  if (b) Object.assign(w, { monsters: b.monsters, webs: b.webs, shots: b.shots, gun: b.weapon, discs: b.items.map(it => ({ id: it.id, pos: it.pos, ...PICKUPS[it.kind] })), flag: q.stops.find(s => s.status !== 'done')?.target } satisfies Partial<World>);
  if (f) Object.assign(w, battleOf(f, me.gun), { gun: me.gun });
  return w;
}
const battleOf = (f: Pick<DrawnBattle, 'monsters' | 'shots' | 'items' | 'castle' | 'webs'>, blaster: number): Partial<World> => ({
  monsters: f.monsters, shots: f.shots, webs: f.webs, castle: f.castle, blaster,
  discs: f.items.map(it => ({ id: it.id, pos: it.pos, icon: '⚡', color: 0xffc400, ending: it.ttl < 5 })),
});
/** A match with friends: `view` as the host tells it, and you where you are. */
export function worldOfMatch(view: DrawnBattle, me: string, v: RunState['vehicle']): World {
  const mine = view.players.find(p => p.id === me), players = view.players.map(p => (p.id === me ? { ...p, pos: v.pos, heading: v.heading } : p));
  const fighters = players.map((p): Fighter => ({
    id: p.id, me: p.id === me, pos: p.pos, heading: p.heading, speed: p.id === me ? v.speed : 0, wobble: p.id === me ? v.wobbleSec : 0, ride: 'tank', craft: null, gun: p.weapon, out: p.respawnSec > 0, safe: p.invulnSec > 0, stuckSec: p.stuckSec, stunSec: p.stunSec,
    ...(p.id === me ? {} : { name: p.name }), ...(p.role === 'attacker' && p.look ? { monster: p.look, ghost: vanished(p), leaps: leaping(p) } : {}),
  }));
  return { ...NOTHING, ...battleOf(view, mine?.role === 'defender' ? mine.weapon : 4), fighters: fighters.sort((a, b) => Number(b.me) - Number(a.me)), puddles: view.puddles, players };
}
/** How many pips a monster shows, and whether your blaster is too weak for it. */
export const pipsOf = (kind: MonsterKind, blaster: number | undefined): { n: number; tough: boolean } => { const n = MONSTERS[kind].tier; return blaster === undefined || n < 2 ? { n: 0, tough: false } : { n, tough: blaster < n }; };
