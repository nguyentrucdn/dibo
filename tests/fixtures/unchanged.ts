import { readFileSync } from 'node:fs';
import { newAbilities, pressDash, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { newCarry, startBreakthrough, stepBreakthrough } from '../../src/game/breakthrough';
import { fieldForRun, stepEnemies } from '../../src/game/enemies';
import { hullAt } from '../../src/game/hull';
import { startBattle, stepBattle } from '../../src/game/battle/battle';
import type { BattleMode } from '../../src/game/battle/types';
import { QUESTS } from '../../src/game/quests';
import type { QuestEnv } from '../../src/game/quests/types';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

/** A short fingerprint of plain data (FNV-1a over its JSON). */
export const print = (v: unknown) => { let h = 0x811c9dc5; for (const c of JSON.stringify(v)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return h.toString(16); };
const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
export const hanoiEnv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };

/** The road shooters of a delivery run at `level`. */
export const deliveryField = (level: number) => { const f = fieldForRun(hanoi, 1234 + level, level, { x: 0, y: 0 }, [{ x: 100, y: 50 }]); return f.enemies.map(e => [e.kind, e.pos, e.cd]); };

/** A match between two players who circle and fire, from wave `from`, kept going however many break in. Returns the kinds of monster seen and the final state. */
export function playMatch(mode: BattleMode, seed: number, sec: number, from = 0) {
  const { battle: b, starts } = startBattle(hanoiEnv, seed, mode, [{ id: 'a', name: 'A', role: 'defender' }, { id: 'b', name: 'B', role: mode === 'versus' ? 'attacker' : 'defender' }]);
  const kinds = new Set<string>();
  b.wave = from; b.bossDue = from === 3;
  for (let i = 0; i < sec * 20; i++) {
    b.over = false; b.breakIns = 0; b.timeLeftSec = 100;
    // Whatever reaches the wall is taken away, so the waves keep coming.
    if (mode === 'coop') b.monsters = b.monsters.filter(m => Math.hypot(m.pos.x - b.castle.pos.x, m.pos.y - b.castle.pos.y) > b.castle.r + 9);
    const at = (id: string, r: number) => ({ pos: { x: starts[id].x + Math.cos(i / 60) * r, y: starts[id].y + Math.sin(i / 60) * r }, heading: i / 15, fire: true, skill: i % 200 === 0 });
    stepBattle(b, 1 / 20, hanoiEnv, { a: at('a', 12), b: at('b', 20) });
    for (const p of b.players) { p.hearts = 3; p.weapon = 4; }
    for (const m of b.monsters) kinds.add(m.kind);
  }
  return { kinds: [...kinds].sort(), end: print(b), wave: b.wave };
}

/** A Breakthrough stage driven towards the flag for 60 s, firing, with a dash and a skill now and then. */
export function playStage(stage: number, seed: number, skill: SkillId = 'deflect') {
  const { state: b, field: f, start, flag } = startBreakthrough(hanoiEnv, seed, { ...newCarry('truck'), stage, weapon: 3 }), ab = newAbilities(skill);
  let pos = { ...start };
  for (let i = 0; i < 60 * 30; i++) {
    const heading = Math.atan2(flag.y - start.y, flag.x - start.x) + Math.sin(i / 40);
    pos = { x: pos.x + Math.cos(heading) * 0.2, y: pos.y + Math.sin(heading) * 0.2 };
    if (i % 170 === 0) pressDash(ab, pos, heading);
    if (i % 90 === 45) pressSkill(ab, { enemies: f, breakthrough: b } as never, pos, heading);
    const shot = stepEnemies(f, 1 / 30, pos, { x: 0, y: 0 }, () => false, hullAt(pos, heading), ab).hit;
    stepBreakthrough(b, f, 1 / 30, hanoiEnv, { pos, heading, speed: 6, fire: true, shot, abilities: ab });
    tickAbilities(ab, 1 / 30); b.hearts = 6;
  }
  return print([b.monsters.map(m => [m.id, m.kind, m.pos, m.hp, m.awake]), b.zaps, b.items, b.seed, b.shield, f.enemies.map(e => [e.id, e.hp]), f.hits]);
}

/** Survival's machines for a parked, untouchable player: every spawn's kind and place, over `sec` seconds. */
export function survivalSpawns(seed: number, sec: number): string {
  const env = hanoiEnv, { quest: q, start } = QUESTS.survival.start(env, seed), seen = new Map<number, unknown>();
  for (let t = 0; t < sec; t += 1 / 20) {
    q.arsenal!.hearts = 9; q.over = false;
    QUESTS.survival.tick!(q, 1 / 20, env, { pos: start, heading: 0, fire: false, speed: 0, crashed: false });
    for (const e of q.enemies!.enemies) if (!seen.has(e.id)) seen.set(e.id, [e.id, e.kind, e.pos.x.toFixed(2), e.pos.y.toFixed(2)]);
  }
  return print([...seen.values()]);
}
