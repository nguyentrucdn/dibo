import { describe, it, expect } from 'vitest';
import { newAbilities, pressDash, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { flies } from '../../src/game/bosses';
import { SHOOTER_HP, newCarry, stageMachines, startBreakthrough } from '../../src/game/breakthrough';
import { addEnemy, newField, stepEnemies } from '../../src/game/enemies';
import { hullAt } from '../../src/game/hull';
import { NEW, roomFor } from '../../src/game/newEnemies';
import { QUESTS } from '../../src/game/quests';
import { survivalMachines } from '../../src/game/quests/survival';
import type { QuestState } from '../../src/game/quests/types';
import { MAX_SPEED } from '../../src/game/vehicle';
import { VEHICLES } from '../../src/game/vehicles';
import type { Vec2 } from '../../src/map/types';
import { O, d, env, stage } from '../fixtures/street';

const N = NEW.helicopter, FRAME = 1 / 60;
/** A Helicopter and you. Everywhere is a building: it doesn't care. */
const duel = (at: Vec2 = { x: 30, y: 0 }, skill: SkillId = 'emp') => {
  const f = newField(1), e = addEnemy(f, 'helicopter', at), ab = newAbilities(skill); let hits = 0;
  e.hp = 4; e.cd = 0;
  const step = (me: Vec2 = O, heading = 0) => { if (stepEnemies(f, FRAME, me, O, () => true, hullAt(me, heading), ab).hit) hits++; tickAbilities(ab, FRAME); };
  const until = (state: string, max = 10, me: Vec2 = O) => { let t = 0; while (e.heli?.state !== state && t < max) { step(me); t += FRAME; } return t; };
  return { f, e, ab, step, until, hits: () => hits };
};

describe('Helicopter', () => {
  it('its numbers, and when it comes', () => {
    expect(N).toMatchObject({ hp: 4, speed: 14, keepM: 30, everySec: 5, markSec: 1, stripM: 30, halfW: 2, hoverSec: 1.5 }); expect(SHOOTER_HP.helicopter).toBe(4);
    expect([3, 4].map(s => stageMachines(s).includes('helicopter'))).toEqual([false, true]);
    expect([149, 150].map(s => survivalMachines(s).includes('helicopter'))).toEqual([false, true]);
  });
  it('flies over buildings to about 30 m from you, and swings round in front', () => {
    const s = duel({ x: 90, y: 60 }), ys: number[] = [];
    for (let i = 0; i < 60 * 25; i++) { s.e.cd = 9; s.step(); if (i > 60 * 8) { ys.push(s.e.pos.y); expect(d(s.e.pos, O)).toBeGreaterThan(20); expect(d(s.e.pos, O)).toBeLessThan(40); } }
    expect(Math.min(...ys)).toBeLessThan(-10); expect(Math.max(...ys)).toBeGreaterThan(10);
  });
  it('marks a strip for a second, which doesn’t follow you, then hurts once if you stay', () => {
    const s = duel(); s.until('mark'); const { a, b } = s.e.heli!, was = JSON.stringify([a, b]);
    expect(d(a, b)).toBeCloseTo(30); expect(d({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, O)).toBeLessThan(0.1);
    const t = s.until('run', 3, { x: 0, y: 1 }); expect(t).toBeGreaterThan(0.95); expect(t).toBeLessThan(1.05);
    expect(s.hits()).toBe(0); expect(JSON.stringify([s.e.heli!.a, s.e.heli!.b])).toBe(was);
    s.until('hover'); expect(s.hits()).toBe(1);
  });
  it('the strip always crosses your way, so in a street with houses on both sides driving on gets you out', () => {
    const top = MAX_SPEED * Math.min(...Object.values(VEHICLES).map(v => v.speed));
    for (let k = 0; k < 24; k++) for (const way of [1, -1]) {
      const from = (k / 24) * Math.PI * 2, s = duel({ x: Math.cos(from) * 30, y: Math.sin(from) * 30 }); s.until('mark');
      expect(Math.abs(Math.sin(s.e.heli!.dir))).toBeGreaterThan(Math.sin(0.85));
      // From a standing start, after 0.3 s to react, the slowest vehicle at half its speed: straight on, or straight back.
      const me = { x: 0, y: 0 }; let v = 0;
      for (let i = 0; i < 60 * 4 && s.e.heli!.state !== 'hover'; i++) { if (i > 18) v = Math.min(top / 2, v + 10 * FRAME); me.x += way * v * FRAME; s.step(me); }
      expect(s.hits()).toBe(0);
    }
  });
  it('hovers still for 1.5 s after a run, and marks again 5 s after the last time', () => {
    const s = duel(); s.until('mark'); let t = 0; const tick = () => { s.step({ x: 0, y: 40 }); t += FRAME; };
    while (s.e.heli!.state !== 'hover') tick();
    const at = { ...s.e.pos }, from = t; while (s.e.heli!.state === 'hover') { expect(d(s.e.pos, at)).toBeLessThan(0.01); tick(); }
    expect(t - from).toBeGreaterThan(1.45); expect(t - from).toBeLessThan(1.55);
    while (s.e.heli!.state !== 'mark' && t < 20) tick(); expect(t).toBeGreaterThan(4.9); expect(t).toBeLessThan(9);
  });
  it('out of range it only comes closer', () => { const s = duel({ x: 140, y: 0 }); for (let i = 0; i < 120; i++) { s.step(); expect(s.e.heli!.state).toBe('fly'); } expect(s.e.pos.x).toBeLessThan(115); });
  it('only the nearest one comes at you', () => {
    const s = duel(), far = addEnemy(s.f, 'helicopter', { x: 100, y: 0 }); far.cd = 0;
    for (let i = 0; i < 600; i++) s.step(); expect(far.pos).toEqual({ x: 100, y: 0 });
    expect(roomFor(s.f, 'helicopter', { x: 60, y: 0 })).toBe(false);
  });
  it('Deflect sends its shots back at it; a dash lets them through; EMP stops it; the decoy draws the strip', () => {
    const s = duel(undefined, 'deflect'); addEnemy(s.f, 'turret', { x: 3, y: 5 }).cd = 99; s.until('run'); while (s.ab.bounces.length === 0 && s.e.heli!.state === 'run') { s.ab.deflectSec = 0.5; s.step(); }
    expect(s.ab.bounces.map(b => b.target)).toEqual([s.e.id]); expect(s.hits()).toBe(0);
    const t = duel(); t.until('run'); while (t.e.heli!.state === 'run') { t.ab.dashSec = 0.3; t.step(); } expect(t.hits()).toBe(0);
    const u = duel({ x: 20, y: 0 }); u.until('mark'); pressDash(u.ab, O, 0); pressSkill(u.ab, { enemies: u.f } as unknown as QuestState, O, 0);
    const at = { ...u.e.pos }; for (let i = 0; i < 120; i++) u.step(); expect(u.e.pos).toEqual(at); expect(u.e.heli!.state).toBe('fly'); expect(u.hits()).toBe(0);
    const w = duel(undefined, 'decoy'); pressSkill(w.ab, {} as QuestState, { x: 20, y: 20 }, 0); w.until('mark'); const { a, b } = w.e.heli!;
    expect(d({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: 20, y: 20 })).toBeLessThan(0.1); w.until('hover'); expect(w.ab.decoy?.hits).toBe(1); expect(w.hits()).toBe(0);
  });
});

describe('a Helicopter is in the air', () => {
  it('like the Airship', () => { const f = newField(1); expect((['helicopter', 'airship', 'spinner', 'turret'] as const).map(k => flies(addEnemy(f, k, O)))).toEqual([true, true, false, false]); });
  it('goo reaches it over the roofs, a dash doesn’t', () => {
    const s = stage(), e = s.gun('helicopter', { x: 25, y: 25 }, 4), a = Math.PI / 4; e.frozenSec = 1e9;
    s.b.shots.push({ pos: { x: 4, y: 4 }, dir: { x: Math.cos(a), y: Math.sin(a) }, leftM: 50, power: 1, big: false, flownM: 9 }); s.run(1); expect(e.hp).toBe(3);
    e.pos = { x: 8, y: 0 }; s.dash(); expect(e.hp).toBe(3);
  });
  it('goo still stops at walls when the only one is far away', () => {
    const s = stage(); s.gun('helicopter', { x: 400, y: 200 }, 4).frozenSec = 1e9;
    s.b.shots.push({ pos: { x: 4, y: 4 }, dir: { x: Math.SQRT1_2, y: Math.SQRT1_2 }, leftM: 50, power: 1, big: false, flownM: 9 }); s.run(0.5); expect(s.b.shots).toHaveLength(0);
  });
  it('Survival: missiles reach it; bombs and the MBT’s tracks don’t', () => {
    const q = QUESTS.survival.start(env, 5).quest, a = q.arsenal!, f = q.enemies!; f.enemies = []; f.graceSec = 0; a.monsterIn = a.streetIn = a.skillIn = q.counters.spawnIn = 1e9;
    const e = addEnemy(f, 'helicopter', { x: 30, y: 30 }); e.hp = 20; e.frozenSec = 1e9;
    const go = (sec: number, o = {}, speed = 0) => { for (let i = 0; i < sec * 60; i++) QUESTS.survival.tick!(q, FRAME, env, { pos: O, heading: 0, fire: false, speed, crashed: false, ...(i === 0 ? o : {}) }); };
    a.missiles = 1; go(2.5, { special: true }); expect(e.hp).toBe(14);
    e.pos = { x: 4, y: 0 }; a.bombs = 1; a.special = 'bombs'; go(2, { special: true }); expect(e.hp).toBe(14);
    a.tier = 3; go(0.2, {}, 20); expect(f.enemies).toContain(e);
  });
  it('Breakthrough stages keep their size, with at most one near any spot', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { field } = startBreakthrough(env, seed, { ...newCarry('taxi'), stage: 6 }), hs = field.enemies.filter(e => e.kind === 'helicopter');
      for (const x of hs) for (const y of hs) if (x !== y) expect(d(x.pos, y.pos)).toBeGreaterThan(2 * NEW.nearM);
    }
  });
});
