import { describe, it, expect } from 'vitest';
import { newAbilities, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { SHOOTER_HP, stageMachines } from '../../src/game/breakthrough';
import { addEnemy, newField, stepEnemies, type EnemyField } from '../../src/game/enemies';
import { HULL, distToHull, hullAt } from '../../src/game/hull';
import { shootMine } from '../../src/game/minelayer';
import { NEW, roomFor } from '../../src/game/newEnemies';
import { QUESTS } from '../../src/game/quests';
import { roadGraph } from '../../src/game/quests/roadGraph';
import { survivalMachines } from '../../src/game/quests/survival';
import type { QuestState } from '../../src/game/quests/types';
import { nearestRoadPoint, surfaceAt } from '../../src/map/spatial';
import type { Vec2 } from '../../src/map/types';
import { O, d, env, stage } from '../fixtures/street';
import { hanoiEnv } from '../fixtures/unchanged';

const N = NEW.minelayer, FRAME = 1 / 60;
const drive = (e = env, at: Vec2 = { x: 50, y: 0 }, skill: SkillId = 'emp') => {
  const f = newField(1), truck = addEnemy(f, 'minelayer', at), ab = newAbilities(skill), g = roadGraph(e.map); let hits = 0; truck.hp = 3;
  const solid = (p: Vec2) => { const s = surfaceAt(e.index, p); return s === 'building' || s === 'water'; };
  const step = (me: Vec2 = O, heading = 0) => { if (stepEnemies(f, FRAME, me, O, solid, hullAt(me, heading), ab, g).hit) hits++; tickAbilities(ab, FRAME); };
  return { f, truck, ab, step, solid, hits: () => hits };
};
const mine = (f: EnemyField, pos: Vec2, armSec = 0) => { const m = { id: f.nextId++, pos, armSec, leftSec: 20 }; f.mines.push(m); return m; };

describe('Minelayer', () => {
  it('its numbers, and when it comes', () => {
    expect(N).toMatchObject({ hp: 3, speed: 12, everySec: 3, armSec: 1, lifeSec: 20, apartM: 15, most: 8, blastM: 5 }); expect(SHOOTER_HP.minelayer).toBe(3);
    expect([4, 5].map(s => stageMachines(s).includes('minelayer'))).toEqual([false, true]); expect([89, 90].map(s => survivalMachines(s).includes('minelayer'))).toEqual([false, true]);
    const f = newField(1); addEnemy(f, 'minelayer', O); expect(roomFor(f, 'minelayer', { x: 90, y: 0 })).toBe(false);
  });
  it('drives the streets to stay ahead of you, dropping mines; never close to you, never more than 8, gone after 20 s', () => {
    for (const [e, from] of [[env, { x: -300, y: 0 }], [hanoiEnv, { ...roadGraph(hanoiEnv.map).nodes[400] }]] as const) {
      const s = drive(e, { x: from.x + 50, y: from.y }), me = { ...from }, known = new Map<number, number>(); let ahead = 0, laid = 0, n = 0;
      for (let i = 0; i < 60 * 60; i++) {
        if (e === env) me.x += 8 * FRAME;
        s.step(me); s.f.invulnSec = 9;
        for (const m of s.f.mines) if (!known.has(m.id)) { known.set(m.id, i); laid++; expect(d(m.pos, me)).toBeGreaterThanOrEqual(N.apartM); expect(m.armSec).toBeGreaterThan(0.95); }
        for (const [id, at] of known) if (s.f.mines.some(m => m.id === id)) expect((i - at) / 60).toBeLessThan(20.1);
        expect(s.f.mines.length).toBeLessThanOrEqual(8);
        if (i > 600) { n++; if (s.truck.pos.x > me.x) ahead++; }
      }
      expect(laid).toBeGreaterThan(3); if (e === env) expect(ahead / n).toBeGreaterThan(0.8);
    }
  });
  it('always leaves a way past: the middle of the street is free beside every mine, and mines are 12 m apart', () => {
    const g = roadGraph(hanoiEnv.map); let laid = 0;
    for (const start of [100, 700, 1300]) {
      const s = drive(hanoiEnv, { ...g.nodes[start] }), seen = new Set<number>();
      for (let i = 0; i < 60 * 45; i++) {
        const c = g.nodes[start], a = i / 900; s.step({ x: c.x + Math.cos(a) * 60, y: c.y + Math.sin(a) * 60 }, a); s.f.invulnSec = 9;
        for (const m of s.f.mines) if (!seen.has(m.id)) {
          seen.add(m.id); laid++; const road = nearestRoadPoint(hanoiEnv.index, m.pos).p;
          expect(s.solid(road)).toBe(false); expect(d(road, m.pos)).toBeGreaterThan(N.touchM + HULL.r);
          for (const o of s.f.mines) if (o !== m) expect(d(o.pos, m.pos)).toBeGreaterThanOrEqual(12);
        }
      }
    }
    expect(laid).toBeGreaterThan(5);
  });
  it('a mine does nothing for its first second, then goes off when you touch it: one heart', () => {
    const s = drive(env, { x: 400, y: 0 }); s.f.enemies = []; mine(s.f, { x: 3, y: 0 }, 1);
    for (let i = 0; i < 58; i++) s.step(); expect(s.f.mines).toHaveLength(1); for (let i = 0; i < 5; i++) s.step(); expect(s.f.mines).toHaveLength(0); expect(s.hits()).toBe(1);
    mine(s.f, { x: 0, y: HULL.r + N.touchM + 0.3 }); s.step(); expect(s.f.mines).toHaveLength(1); expect(distToHull(s.f.mines[0].pos, hullAt(O, 0))).toBeGreaterThan(N.touchM);
  });
  it('Deflect takes it without harm, a dash passes over it, an EMP clears it and stops the truck', () => {
    const s = drive(env, { x: 400, y: 0 }, 'deflect'); s.f.enemies = []; mine(s.f, O); pressSkill(s.ab, {} as QuestState, O, 0); s.step(); expect(s.f.mines).toHaveLength(0); expect(s.hits()).toBe(0); expect(s.ab.bounces).toEqual([]);
    const t = drive(env, { x: 400, y: 0 }); mine(t.f, O); t.ab.dashSec = 0.3; t.step(); expect(t.f.mines).toHaveLength(1); expect(t.hits()).toBe(0);
    const u = drive(env, { x: 20, y: 0 }); mine(u.f, { x: 10, y: 0 }); pressSkill(u.ab, { enemies: u.f } as unknown as QuestState, O, 0); const at = { ...u.truck.pos }; for (let i = 0; i < 60; i++) u.step({ x: -9, y: 0 }); expect(u.f.mines).toHaveLength(0); expect(u.truck.pos).toEqual(at);
  });
});

describe('shooting a mine', () => {
  it('sets it off, hurting monsters within 5 m (they count for you), never you', () => {
    const f = newField(1); mine(f, { x: 10, y: 0 }); expect(shootMine(f, { x: 14, y: 0 })).toBe(false); expect(shootMine(f, { x: 9, y: 0 })).toBe(true); expect(f.mines).toHaveLength(0);
    const s = stage(); mine(s.f, { x: 12, y: 0 }); s.mon('slime', { x: 13, y: 4.8 }); s.mon('slime', { x: 12, y: 9 }); s.mon('brute', { x: 16.9, y: 0 });   // none is in the shot's way before the mine
    const hearts = s.b.hearts;
    s.step({ fire: true }); s.run(0.3); expect(s.f.mines).toHaveLength(0); expect(s.kinds()).toEqual(['slime', 'brute']); expect(s.b.monsters[1].hp).toBeLessThanOrEqual(6 - N.damage); expect(s.b.zaps).toBe(1); expect(s.b.hearts).toBe(hearts); expect(s.f.fx.filter(x => x.k === 'blast')).toHaveLength(1);
  });
  it('in Survival too, and a bomb sets it off', () => {
    const q = QUESTS.survival.start(env, 5).quest, a = q.arsenal!, f = q.enemies!; f.enemies = []; f.graceSec = 0; a.monsterIn = a.streetIn = a.skillIn = q.counters.spawnIn = 1e9; a.items = [];
    const go = (sec: number, o = {}) => { for (let i = 0; i < sec * 60; i++) QUESTS.survival.tick!(q, FRAME, env, { pos: O, heading: 0, fire: false, speed: 0, crashed: false, ...o }); };
    const slime = () => a.monsters.push({ id: 900 + a.monsters.length, kind: 'slime', pos: { x: 20, y: 4 }, hp: 1, next: -1, awake: true, frozenSec: 0 });
    mine(f, { x: 20, y: 0 }); slime(); go(0.6, { fire: true }); expect(f.mines).toHaveLength(0); expect(a.monsters).toHaveLength(0); expect(a.kills).toBe(1);
    mine(f, { x: 8, y: 0 }); a.bombs = 1; a.special = 'bombs'; go(FRAME, { special: true }); go(1.7); expect(f.mines).toHaveLength(0);
  });
});

import { createFog } from '../../src/game/fog';
import { startRun, stepRun } from '../../src/game/run';
describe('in a real run', () => {
  it('it drives and lays mines with no Rammer about', () => {
    const s = startRun(hanoiEnv, createFog(hanoiEnv.map), 4, 'survival'), q = s.quest, f = q.enemies!, p = s.vehicle.pos; f.enemies = []; f.graceSec = 0;
    const e = addEnemy(f, 'minelayer', { x: p.x + 40, y: p.y }); e.hp = 3; const at = { ...e.pos }; let far = 0, most = 0;
    for (let i = 0; i < 60 * 30; i++) { q.arsenal!.hearts = 3; q.counters.spawnIn = q.arsenal!.monsterIn = 1e9; stepRun(s, { throttle: 0, steer: 0, honk: false }, FRAME, hanoiEnv); far = Math.max(far, d(e.pos, at)); most = Math.max(most, f.mines.length); }
    expect(far).toBeGreaterThan(20); expect(most).toBeGreaterThan(0);
  });
});
