import { flies, isBuilding } from '../game/bosses';
import { ENEMY, type Enemy } from '../game/enemies';
import { MONSTERS } from '../game/battle/battle';
import type { Monster } from '../game/quests/types';
import type { Vec2 } from '../map/types';

/** At most this many darts; monsters count from this near (m). */
const MOST = 5, MONSTER_M = 32, REACH_M = 95;
export type Threat = { angle: number; near: number; monster: boolean };
/** Seen from behind you, much is out of the picture: who could hurt you from there, nearest first. (On the flat map you saw them all.) */
export function threatsTo(me: Vec2, enemies: readonly Enemy[], monsters: readonly Monster[], seen: (p: Vec2) => boolean): Threat[] {
  const far = (p: Vec2) => Math.hypot(p.x - me.x, p.y - me.y), list: { pos: Vec2; m: number; of: number; monster: boolean }[] = [];
  for (const e of enemies) { const of = Math.min(REACH_M, Math.max(35, ENEMY[e.kind].rangeM)); if (!e.idle && !(isBuilding(e) && e.site !== undefined) && (far(e.pos) < of || (flies(e) && far(e.pos) < REACH_M))) list.push({ pos: e.pos, m: far(e.pos), of, monster: false }); }
  for (const x of monsters) if (x.dig?.state !== 'under' && far(x.pos) < MONSTER_M + 4 * MONSTERS[x.kind].size) list.push({ pos: x.pos, m: far(x.pos), of: MONSTER_M, monster: true });
  return list.filter(t => !seen(t.pos)).sort((a, b) => a.m - b.m).slice(0, MOST).map(t => ({ angle: Math.atan2(t.pos.y - me.y, t.pos.x - me.x), near: Math.max(0, Math.min(1, 1 - t.m / t.of)), monster: t.monster }));
}
