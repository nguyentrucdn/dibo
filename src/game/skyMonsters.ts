import type { Vec2 } from '../map/types';
import type { StreetMonster } from './streetMonsters';
import type { EnemyField } from './enemies';
import type { Monster, MonsterKind, SkyMonsterKind } from './quests/types';

/**
 * The monsters that live in the sky: only in Flight Survival. They steer themselves (the street ones just come at you), and
 * what they throw flies with the machines' shots, so Deflect, the EMP and the moment of safety after a hit work on it
 * too. Metres, seconds, radians.
 */
export const SKY = {
  /** In threes, weaving. */
  wasp: { tier: 2, hp: 1, speed: 15, turn: 3.2, size: 0.7, swarm: 3, swayRad: 0.8 },
  /** Drifts, then sparks fly off it all round. */
  jelly: { tier: 2, hp: 3, speed: 5, turn: 1, size: 1.2, everySec: 5, chargeSec: 1.3, reachM: 55, sparks: 12, sparkSpeed: 13, sparkM: 45 },
  /** Stays in front of you, stares, then a ray. */
  eye: { tier: 2, hp: 3, speed: 13, turn: 2, size: 1.1, keepM: 40, everySec: 5, aimSec: 1.2, lockSec: 0.35, reachM: 65, raySpeed: 70, rayM: 85 },
  /** Turns to stone every few seconds: nothing hurts it then, but it can't move. */
  gargoyle: { tier: 3, hp: 5, speed: 17, turn: 1.8, size: 1.2, flySec: 3.5, stoneSec: 2 },
  /** Hangs in front of you, then dives through where you're going; rises once from its egg. */
  phoenix: { tier: 3, hp: 4, speed: 17, turn: 2, size: 1.3, keepM: 50, everySec: 4.5, windSec: 0.8, diveSpeed: 42, diveSec: 2, reachM: 70, eggSec: 3, eggHp: 2 },
  /** Keeps ahead of you and breathes a fan of fire. */
  dragon: { tier: 4, hp: 12, speed: 18, turn: 1.6, size: 1.9, keepM: 38, everySec: 4.5, windSec: 0.9, reachM: 70, balls: 5, fan: 0.9, ballSpeed: 24, ballM: 80 },
  /** Long: every part of it can be hit, its head bites. */
  serpent: { tier: 4, hp: 10, speed: 18, turn: 1.25, size: 1.4, swayRad: 0.55, links: 11, linkM: 2.6 },
} as const satisfies Record<SkyMonsterKind, { hp: number; speed: number; turn: number; size: number; [k: string]: number }>;
/** These survive bumping into you, then leave you be for this long. */
const BUMP_SEC = 2;
/** How far to the side of your way those that face you sway. */
const FRONT_RAD = 0.42;
const TOUGH: readonly MonsterKind[] = ['gargoyle', 'dragon', 'serpent', 'phoenix'];
const MOST: Partial<Record<MonsterKind, number>> = { dragon: 1, serpent: 1, phoenix: 1, eye: 2, jelly: 2, gargoyle: 2 };

export const isSkyKind = (k: MonsterKind): k is SkyMonsterKind => k in SKY;
export const roomInSky = (all: readonly Monster[], k: MonsterKind): boolean => MOST[k] === undefined || all.filter(m => m.kind === k).length < MOST[k]!;
/** Which of them can turn up after `sec` seconds. */
export const skyKinds = (sec: number): SkyMonsterKind[] =>
  ([[20, 'wasp'], [40, 'jelly'], [65, 'eye'], [95, 'gargoyle'], [125, 'phoenix'], [155, 'dragon'], [190, 'serpent']] as [number, SkyMonsterKind][]).flatMap(([from, k]) => (sec >= from ? [k] : []));

/** What one is up to: its way (rad), its clock, and what it's doing (`wind`: about to strike, the way `aim` says). */
export type SkyMind = { dir: number; sec: number; age: number; state: 'fly' | 'wind' | 'dive' | 'stone' | 'egg'; aim?: number };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
/** Whether one is stone just now: shots clink off it. */
export const isStone = (m: Monster): boolean => m.sky?.state === 'stone';
/** Out of hit points: a Phoenix leaves an egg, once. True: it isn't gone yet. */
export function risesAgain(m: Monster): boolean {
  if (m.kind !== 'phoenix' || m.reborn) return false;
  m.reborn = true; m.hp = SKY.phoenix.eggHp; m.harmlessSec = SKY.phoenix.eggSec; m.sky = { dir: m.sky?.dir ?? 0, sec: 0, age: m.sky?.age ?? 0, state: 'egg' };
  return true;
}
/** It has bumped into you. True: it's too tough to go pop. */
export function bumped(m: Monster): boolean { if (!TOUGH.includes(m.kind)) return false; m.harmlessSec = BUMP_SEC; return true; }
/** Any part of a Serpent behind its head within `r` of `p`. */
export const tailAt = (m: Monster, p: Vec2, r: number): boolean => !!m.trail?.some(q => dist(q, p) <= r * 0.8);

type You = { pos: Vec2; heading: number; speed: number };
const shot = (f: EnemyField, from: Vec2, dir: number, speed: number, r: number, leftM: number, look: 'fire' | 'spark' | 'ray') => f.bullets.push({ kind: look === 'ray' ? 'bolt' : 'pellet', pos: { ...from }, vel: { x: Math.cos(dir) * speed, y: Math.sin(dir) * speed }, r, leftM, flownM: 0, look });

/** One step of each: it flies its way and does its trick. (Touching you, being hit and stunned are streetMonsters'.) */
export function stepSkyMonsters(list: readonly StreetMonster[], f: EnemyField, dt: number, you: You): void {
  for (const m of list) {
    if (!isSkyKind(m.kind)) continue;
    const s = (m.sky ??= { dir: Math.atan2(you.pos.y - m.pos.y, you.pos.x - m.pos.x), sec: 0, age: (m.id % 7) * 0.9, state: 'fly' }), T = SKY[m.kind];
    if ((m.stunSec ?? 0) > 0) { if (s.state === 'wind' || s.state === 'dive') { s.state = 'fly'; s.sec = 0; } continue; }
    const slow = m.frozenSec > 0 ? 0.5 : 1, far = dist(m.pos, you.pos), to = Math.atan2(you.pos.y - m.pos.y, you.pos.x - m.pos.x);
    s.sec += dt * slow; s.age += dt * slow;
    const lead = (ahead: number) => Math.atan2(you.pos.y + Math.sin(you.heading) * you.speed * ahead - m.pos.y, you.pos.x + Math.cos(you.heading) * you.speed * ahead - m.pos.x);
    const steer = (want: number, speed: number, turn: number = T.turn) => { const most = turn * dt * slow; s.dir = wrap(s.dir + Math.max(-most, Math.min(most, wrap(want - s.dir)))); m.pos = { x: m.pos.x + Math.cos(s.dir) * speed * dt * slow, y: m.pos.y + Math.sin(s.dir) * speed * dt * slow }; };
    /** Holds a place in front of you, `keep` metres off, swaying from side to side and looking at you: what it's about to do, you can see. */
    const face = (keep: number) => {
      const a = you.heading + Math.sin(s.age * 0.7 + m.id) * FRONT_RAD, x = you.pos.x + Math.cos(a) * keep - m.pos.x, y = you.pos.y + Math.sin(a) * keep - m.pos.y, d = Math.hypot(x, y) || 1, st = Math.min(d, Math.max(T.speed, Math.abs(you.speed) * 1.15) * Math.min(1, 0.25 + d / 12) * dt * slow);
      m.pos = { x: m.pos.x + (x / d) * st, y: m.pos.y + (y / d) * st }; s.dir = to;
    };
    const set = (state: SkyMind['state'], aim?: number) => { s.state = state; s.sec = 0; s.aim = aim; };
    switch (m.kind) {
      case 'wasp': steer(to + Math.sin(s.age * 4 + m.id * 2) * SKY.wasp.swayRad, T.speed); break;
      case 'jelly': {
        const J = SKY.jelly;
        if (s.state === 'fly') { steer(to, T.speed); if (s.sec >= J.everySec && far <= J.reachM) set('wind'); }
        else if (s.sec >= J.chargeSec) { for (let i = 0; i < J.sparks; i++) shot(f, m.pos, (i / J.sparks) * Math.PI * 2 + s.age, J.sparkSpeed, 1.2, J.sparkM, 'spark'); set('fly'); }
        break;
      }
      case 'eye': {
        const E = SKY.eye;
        if (s.state === 'fly') { face(E.keepM); if (s.sec >= E.everySec && far <= E.reachM) set('wind', to); break; }
        // It follows you with its look, then holds quite still: that's when to turn away.
        if (s.sec < E.aimSec - E.lockSec) { face(E.keepM); s.aim = lead(0.35); }
        s.dir = s.aim!;
        if (s.sec >= E.aimSec) { shot(f, m.pos, s.aim!, E.raySpeed, 1.3, E.rayM, 'ray'); set('fly'); }
        break;
      }
      case 'gargoyle':
        if (s.state === 'stone') { if (s.sec >= SKY.gargoyle.stoneSec) set('fly'); break; }
        steer((m.harmlessSec ?? 0) > 0 ? to + Math.PI : to, T.speed); if (s.sec >= SKY.gargoyle.flySec) set('stone');
        break;
      case 'phoenix': {
        const P = SKY.phoenix;
        if (s.state === 'egg') { if (s.sec >= P.eggSec) { m.hp = P.hp; set('fly'); } break; }
        if (s.state === 'fly') { face(P.keepM); if (s.sec >= P.everySec && far <= P.reachM) set('wind', to); break; }
        if (s.state === 'wind') { face(P.keepM); s.aim = lead(far / P.diveSpeed); s.dir = wrap(s.dir + wrap(s.aim - s.dir) * Math.min(1, dt * 7)); if (s.sec >= P.windSec) { s.dir = s.aim; set('dive', s.aim); } break; }
        steer(s.aim!, P.diveSpeed); if (s.sec >= P.diveSec) set('fly');
        break;
      }
      case 'dragon': {
        const D = SKY.dragon;
        if (s.state === 'fly') { face(D.keepM); if (s.sec >= D.everySec && far <= D.reachM) set('wind', to); break; }
        s.aim = to; face(D.keepM);
        if (s.sec >= D.windSec) { const a = lead(far / D.ballSpeed * 0.6); for (let i = 0; i < D.balls; i++) shot(f, m.pos, a + ((i / (D.balls - 1)) - 0.5) * D.fan, D.ballSpeed, 1.7, D.ballM, 'fire'); set('fly'); }
        break;
      }
      case 'serpent': steer(((m.harmlessSec ?? 0) > 0 ? to + Math.PI : lead(0.5)) + Math.sin(s.age * 2.2) * SKY.serpent.swayRad, T.speed); break;
    }
    if (m.kind === 'serpent') {
      // Each link is pulled along by the one before it.
      const { links, linkM } = SKY.serpent, trail = (m.trail ??= Array.from({ length: links }, (_, i) => ({ x: m.pos.x - Math.cos(s.dir) * linkM * (i + 1), y: m.pos.y - Math.sin(s.dir) * linkM * (i + 1) })));
      let head = m.pos; for (let i = 0; i < trail.length; i++) { const q = trail[i], d = dist(q, head) || 1; trail[i] = { x: head.x + ((q.x - head.x) / d) * linkM, y: head.y + ((q.y - head.y) / d) * linkM }; head = trail[i]; }
    }
  }
}
