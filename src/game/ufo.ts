import { nearestDrivablePoint } from '../map/spatial';
import type { Vec2 } from '../map/types';
import { ABILITY, dashing } from './abilities';
import { blast, craftOf, streetCtx, tierDef, type ArsCtx, type Arsenal } from './arsenal';
import { flies, isBig, isBuilding } from './bosses';
import type { Enemy, EnemyField } from './enemies';
import { JET, STOMP, UFO } from './flight';
import { pushFx } from './fx';
import { calmHeli } from './helicopter';
import { outOfReach } from './monsterTricks';
import type { QuestEnv } from './quests/types';

/** What the jet, the UFO and the Mech do by themselves: bombs dropped through a dash, and a beam that picks small enemies up and throws them, and
 *  a jump that slams the ground. */

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** It drops whatever it was doing. */
export function calm(e: Enemy): void {
  e.idle = undefined; e.cd = Math.max(e.cd, 0.5); e.aim = undefined; e.zap = undefined; e.burst = 0; e.ram = undefined; e.wind = undefined; e.lay = undefined; calmHeli(e);
}

export function stepCraft(a: Arsenal, f: EnemyField, dt: number, env: QuestEnv, ctx: ArsCtx): void {
  const craft = craftOf(a), ab = ctx.abilities;
  if (craft === 'jet' && dashing(ab)) {
    const due = 1 + Math.floor((ABILITY.dash.sec - ab!.dashSec) / JET.everySec);
    if (a.carpet < due) { a.carpet = due; a.bombList.push({ pos: { ...ctx.pos }, fuse: JET.fuse, jet: true }); }
  } else a.carpet = 0;
  // The Mech comes down from its jump.
  if (!a.air.up && tierDef(a).stomps && dashing(ab)) a.jumping = true;
  else if (a.jumping) { a.jumping = false; if (!a.air.up) { pushFx(a.fx, { k: 'stomp', pos: { ...ctx.pos } }); blast(a, f, ctx.pos, STOMP.r, STOMP.dmg, streetCtx(a, f, ctx), false); } }
  a.grabCd = Math.max(0, a.grabCd - dt);
  if (a.grab) holdOrThrow(a, f, dt, env, ctx, craft === 'ufo' && !a.air.glide);
  else if (craft === 'ufo' && !a.air.glide && a.grabCd === 0) {
    const es = f.enemies.filter(e => !isBig(e) && !isBuilding(e) && !flies(e) && !e.locked).map(e => ({ e: e.id, pos: e.pos })), ms = a.monsters.filter(m => !outOfReach(m) && !m.hop).map(m => ({ m: m.id, pos: m.pos }));
    const best = [...es, ...ms].filter(x => dist(x.pos, ctx.pos) <= UFO.reachM).sort((x, y) => dist(x.pos, ctx.pos) - dist(y.pos, ctx.pos))[0];
    if (best) { const { pos, ...who } = best; a.grab = { ...who, sec: UFO.liftSec, at: { ...pos } }; pushFx(a.fx, { k: 'lift', pos: { ...pos } }); }
  }
}

function holdOrThrow(a: Arsenal, f: EnemyField, dt: number, env: QuestEnv, ctx: ArsCtx, on: boolean) {
  const g = a.grab!, e = g.e !== undefined ? f.enemies.find(x => x.id === g.e) : undefined, m = g.m !== undefined ? a.monsters.find(x => x.id === g.m) : undefined, it = e ?? m;
  if (!it) { a.grab = null; a.grabCd = UFO.restSec; return; }
  g.sec -= dt;
  if (!g.to) {
    // Up under the saucer, wherever it goes.
    const k = Math.min(1, dt * 10); g.at = { x: g.at.x + (ctx.pos.x - g.at.x) * k, y: g.at.y + (ctx.pos.y - g.at.y) * k };
    // (When your flight ends, it falls to the nearest street.)
    if (g.sec <= 0 || !on) {
      const m2 = on ? UFO.throwM : 0, far = { x: ctx.pos.x + Math.cos(ctx.heading) * m2, y: ctx.pos.y + Math.sin(ctx.heading) * m2 };
      g.to = nearestDrivablePoint(env.index, far, 200)?.p ?? far; g.sec = UFO.throwSec;
    }
  } else {
    const k = Math.min(1, dt / Math.max(dt, g.sec + dt)); g.at = { x: g.at.x + (g.to.x - g.at.x) * k, y: g.at.y + (g.to.y - g.at.y) * k };
    if (g.sec <= 0) g.at = { ...g.to };
  }
  it.pos = { ...g.at };
  if (e) calm(e);
  if (m) { m.next = -1; m.awake = true; m.stunSec = Math.max(m.stunSec ?? 0, 0.2); m.harmlessSec = Math.max(m.harmlessSec ?? 0, 0.3); }
  if (!g.to || g.sec > 0) return;
  a.grab = null; a.grabCd = UFO.restSec;
  blast(a, f, g.to, UFO.blastR, UFO.dmg, streetCtx(a, f, ctx));
}
