import { flies, isBuilding } from '../game/bosses';
import { ENEMY, type Enemy } from '../game/enemies';
import { MONSTERS } from '../game/battle/battle';
import type { Monster } from '../game/quests/types';
import type { Vec2 } from '../map/types';

/** At most this many darts and marks; monsters count from this near (m). */
const MOST = 8, MOST_MARKS = 14, MONSTER_M = 42, CASTLE_M = 100, REACH_M = 95;
export type Threat = { angle: number; near: number; monster: boolean };
/** A mark over somebody in the picture (px), even when a house hides them. */
export type Mark = { x: number; y: number; near: number; monster: boolean };
type Danger = { who: Enemy | Monster; pos: Vec2; m: number; near: number; monster: boolean };
/** Who could hurt you from where they are, nearest first. Shots go through houses, so a house between you doesn't count.
 * `castle`: there is one to defend, so monsters far from you matter too. */
function dangers(me: Vec2, enemies: readonly Enemy[], monsters: readonly Monster[], castle: boolean): Danger[] {
  const reach = castle ? CASTLE_M : MONSTER_M, list: Danger[] = [], add = (who: Enemy | Monster, m: number, of: number, monster: boolean) => list.push({ who, pos: who.pos, m, near: Math.max(0, Math.min(1, 1 - m / of)), monster }), far = (p: Vec2) => Math.hypot(p.x - me.x, p.y - me.y);
  for (const e of enemies) { const m = far(e.pos), of = Math.min(REACH_M, Math.max(35, ENEMY[e.kind].rangeM)); if (!e.idle && !(isBuilding(e) && e.site !== undefined) && (m < of || (flies(e) && m < REACH_M))) add(e, m, of, false); }
  for (const x of monsters) { const m = far(x.pos); if (x.dig?.state !== 'under' && m < reach + 4 * MONSTERS[x.kind].size) add(x, m, reach, true); }
  return list.sort((a, b) => a.m - b.m);
}
/** Seen from behind you, much is out of the picture: which way they are. (On the flat map you saw them all.) */
export const threatsTo = (me: Vec2, enemies: readonly Enemy[], monsters: readonly Monster[], seen: (p: Vec2) => boolean, castle = false): Threat[] =>
  dangers(me, enemies, monsters, castle).filter(t => !seen(t.pos)).slice(0, MOST).map(t => ({ angle: Math.atan2(t.pos.y - me.y, t.pos.x - me.x), near: t.near, monster: t.monster }));
/** And those in the picture: `over` is where the mark goes (null: they aren't in it). */
export const marksOver = (me: Vec2, enemies: readonly Enemy[], monsters: readonly Monster[], over: (who: Enemy | Monster, monster: boolean) => { x: number; y: number } | null, castle = false): Mark[] =>
  dangers(me, enemies, monsters, castle).flatMap(t => { const at = over(t.who, t.monster); return at ? [{ ...at, near: t.near, monster: t.monster }] : []; }).slice(0, MOST_MARKS);
