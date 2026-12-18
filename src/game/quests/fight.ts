import { surfaceAt } from '../../map/spatial';
import type { Vec2 } from '../../map/types';
import { createRng, pick, type Rng } from '../rng';
import { STRINGS } from '../../strings';
import { chooseStart, dist, takeRng } from './common';
import type { Monster, QuestDef, QuestEnv, QuestState } from './types';

export const FIGHT_TIME_SEC = 120;
export const HEARTS = 3;
export const FIRE_COOLDOWN_SEC = 0.25;
/** The tank's barrel tip, ahead of its centre: shots start there. */
export const MUZZLE_M = 5;
export const SPAWN_MIN_M = 60, SPAWN_MAX_M = 150;
/** Hit/touch radii match the drawn size (monsters are drawn ~1.7× life size so they read on a phone). */
const SHOT_SPEED = 40, SHOT_RANGE_M = 60, HIT_R = 3.2, TOUCH_R = 3, INVULN_SEC = 1, POOF_SEC = 0.5;
const START_MONSTERS = 3;
const SPEED: Record<Monster['kind'], number> = { slime: 2.5, zombie: 2, ghost: 4 };
const HP: Record<Monster['kind'], number> = { slime: 1, zombie: 2, ghost: 1 };
const ZAP_COINS = 3, SURVIVE_COINS = 20;

export const maxAlive = (level: number) => 5 + level;
const spawnEvery = (level: number) => Math.max(1.2, 3.2 - 0.2 * level);
const solid = (env: QuestEnv, p: Vec2) => { const s = surfaceAt(env.index, p); return s === 'building' || s === 'water'; };

/** A drivable spot 60–150 m from `from` (sampled along roads), or null. */
function spawnSpot(env: QuestEnv, rng: Rng, from: Vec2): Vec2 | null {
  for (let i = 0; i < 80; i++) {
    const r = pick(rng, env.map.roads);
    const k = Math.floor(rng() * (r.pts.length - 1));
    const a = r.pts[k], b = r.pts[k + 1], t = rng();
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const dd = dist(p, from);
    if (dd >= SPAWN_MIN_M && dd <= SPAWN_MAX_M && !solid(env, p)) return p;
  }
  return null;
}

function spawn(q: QuestState, env: QuestEnv, rng: Rng, from: Vec2) {
  const f = q.fight!;
  const p = spawnSpot(env, rng, from);
  if (!p) return;
  const kinds: Monster['kind'][] = env.level >= 2 ? ['slime', 'zombie', 'ghost'] : ['slime', 'zombie'];
  const kind = pick(rng, kinds);
  f.monsters.push({ id: f.nextId++, kind, pos: p, hp: HP[kind] });
}

/** Move toward `to`; walkers slide along walls and never step into buildings or water. */
function walk(env: QuestEnv, m: Monster, to: Vec2, dt: number) {
  const dd = dist(m.pos, to);
  if (dd < 1e-6) return;
  const step = Math.min(dd, SPEED[m.kind] * dt);
  const dx = ((to.x - m.pos.x) / dd) * step, dy = ((to.y - m.pos.y) / dd) * step;
  if (m.kind === 'ghost') { m.pos = { x: m.pos.x + dx, y: m.pos.y + dy }; return; }
  for (const c of [{ x: m.pos.x + dx, y: m.pos.y + dy }, { x: m.pos.x + dx, y: m.pos.y }, { x: m.pos.x, y: m.pos.y + dy }])
    if (!solid(env, c)) { m.pos = c; return; }
}

/** Monster mayhem: survive 2 minutes, zap cartoon monsters with the goo blaster. */
export const fight: QuestDef = {
  kind: 'fight',
  noChaos: true,
  start(env, seed) {
    const rng = createRng(seed);
    const anyRoad = env.map.roads[Math.floor(rng() * env.map.roads.length)];
    const start = chooseStart(env, rng, anyRoad.pts[0]);
    const quest: QuestState = {
      kind: 'fight', stops: [], timeLeftSec: FIGHT_TIME_SEC, totalTimeSec: FIGHT_TIME_SEC, over: false,
      seed: Math.floor(rng() * 2 ** 32) >>> 0, counters: { hearts: HEARTS, zaps: 0 },
      fight: { monsters: [], shots: [], poofs: [], spawnInSec: spawnEvery(env.level), cooldownSec: 0, invulnSec: 0, nextId: 1 },
    };
    for (let i = 0; i < START_MONSTERS; i++) spawn(quest, env, rng, start);
    return { quest, start };
  },
  onArrive() { return {}; },
  tick(q, dt, env, { pos, heading, fire }) {
    const f = q.fight!;
    f.cooldownSec = Math.max(0, f.cooldownSec - dt);
    f.invulnSec = Math.max(0, f.invulnSec - dt);
    f.poofs = f.poofs.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);

    if (fire && f.cooldownSec === 0) {
      const dir = { x: Math.cos(heading), y: Math.sin(heading) };
      f.shots.push({ pos: { x: pos.x + dir.x * MUZZLE_M, y: pos.y + dir.y * MUZZLE_M }, dir, leftM: SHOT_RANGE_M });
      f.cooldownSec = FIRE_COOLDOWN_SEC;
    }

    // Shots fly in ≤ 1 m steps so they can't skip past a monster or through a thin wall.
    const zap = (m: Monster) => { f.monsters = f.monsters.filter(x => x !== m); f.poofs.push({ pos: { ...m.pos }, ttl: POOF_SEC }); q.counters.zaps += 1; };
    f.shots = f.shots.filter(s => {
      let travel = Math.min(SHOT_SPEED * dt, s.leftM);
      s.leftM -= travel;
      while (travel > 0) {
        const st = Math.min(1, travel); travel -= st;
        s.pos = { x: s.pos.x + s.dir.x * st, y: s.pos.y + s.dir.y * st };
        if (solid(env, s.pos)) return false;
        const hit = f.monsters.find(m => dist(m.pos, s.pos) <= HIT_R);
        if (hit) { hit.hp -= 1; if (hit.hp <= 0) zap(hit); return false; }
      }
      return s.leftM > 0;
    });

    for (const m of f.monsters) walk(env, m, pos, dt);
    const touching = f.monsters.find(m => dist(m.pos, pos) <= TOUCH_R);
    if (touching && f.invulnSec === 0) {
      f.monsters = f.monsters.filter(x => x !== touching);
      f.poofs.push({ pos: { ...touching.pos }, ttl: POOF_SEC });
      q.counters.hearts -= 1;
      f.invulnSec = INVULN_SEC;
      if (q.counters.hearts <= 0) { q.over = 'defeated'; return; }
    }

    f.spawnInSec -= dt;
    if (f.spawnInSec <= 0) {
      f.spawnInSec = spawnEvery(env.level);
      if (f.monsters.length < maxAlive(env.level)) spawn(q, env, takeRng(q), pos);
    }
  },
  result(q) {
    const zaps = q.counters.zaps;
    const survived = q.over !== 'defeated';
    const byZaps: 0 | 1 | 2 | 3 = zaps >= 30 ? 3 : zaps >= 15 ? 2 : zaps >= 5 ? 1 : 0;
    return {
      success: survived,
      stars: survived ? (Math.max(1, byZaps) as 1 | 2 | 3) : 0,
      coins: ZAP_COINS * zaps + (survived ? SURVIVE_COINS : 0),
      lines: [STRINGS.fightZapped(zaps), survived ? STRINGS.survived : STRINGS.knockedOut],
    };
  },
  hud(q) {
    return { task: STRINGS.fightTask, badge: STRINGS.fightBadge(q.counters.zaps, q.counters.hearts) };
  },
};
