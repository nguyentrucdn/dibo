import { describe, it, expect } from 'vitest';
import { addEnemy, newField, stepEnemies, type EnemyField } from '../../src/game/enemies';
import { ABILITY, newAbilities, pressDash, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { NEW } from '../../src/game/newEnemies';
import { hullAt } from '../../src/game/hull';
import { roadGraph } from '../../src/game/quests/roadGraph';
import type { QuestState } from '../../src/game/quests/types';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';

/** One long street along y = 0, a side street down x = 100, and a house in their corner (x 20–90, y 10–60). */
const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 400 }, pois: [],
  roads: [
    { id: 'a', cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 41 }, (_, i) => ({ x: -200 + 10 * i, y: 0 })) },
    { id: 'b', cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 16 }, (_, i) => ({ x: 100, y: 10 * i })) },
  ],
  areas: [{ id: 'house', kind: 'building', ring: [{ x: 20, y: 10 }, { x: 90, y: 10 }, { x: 90, y: 60 }, { x: 20, y: 60 }] }],
};
const index = createSpatialIndex(map), roads = roadGraph(map);
const solid = (p: Vec2) => surfaceAt(index, p) === 'building';
const O = { x: 0, y: 0 };

const setup = (at: Vec2, skill: SkillId = 'emp') => {
  const f = newField(1), e = addEnemy(f, 'rammer', at), ab = newAbilities(skill); e.hp = 3;
  let hits = 0;
  const step = (me: Vec2 = O, dt = 1 / 60) => { f.invulnSec = 0; if (stepEnemies(f, dt, me, O, solid, hullAt(me, 0), ab, roads).hit) hits++; tickAbilities(ab, dt); };
  /** Step until `until`, at most `sec` seconds; returns how long it took. */
  const until = (cond: () => boolean, me: Vec2 = O, sec = 20, dt = 1 / 60) => { let t = 0; while (!cond() && t < sec) { step(me, dt); t += dt; } return t; };
  return { f, e, ab, step, until, hits: () => hits, state: () => e.ram?.state };
};
const q = (f: EnemyField) => ({ enemies: f }) as unknown as QuestState;

describe('the Rammer', () => {
  it('drives the streets towards you, never through a building', () => {
    const s = setup({ x: 100, y: 105 });
    s.until(() => { expect(solid(s.e.pos)).toBe(false); return s.state() === 'rev'; });
    expect(s.state()).toBe('rev'); expect(s.e.pos.y).toBeLessThan(5);
    expect(Math.hypot(s.e.pos.x, s.e.pos.y)).toBeLessThanOrEqual(NEW.rammer.revAtM);
  });
  it('revs for 1 s, and only with a clear line to you', () => {
    const s = setup({ x: 55, y: 80 }), me = { x: 55, y: 0 };      // 80 m by eye, the house between
    s.e.pos = { x: 55, y: 62 }; s.e.ram = { state: 'drive', leftSec: 0, dir: 0, leftM: 0, next: -1 };
    s.step({ x: 55, y: 30 }); expect(s.state()).toBe('drive');
    const c = setup({ x: 39, y: 0 }); c.step(); expect(c.state()).toBe('rev');
    expect(c.until(() => c.state() === 'charge')).toBeCloseTo(1, 1); expect(me).toBeTruthy();
  });
  it('charges the way it was facing when it began to rev, however far you go; 45 m, then stalls for 2 s', () => {
    const s = setup({ x: 39, y: 0 }); s.step();
    s.until(() => s.state() === 'charge', { x: 0, y: -60 });
    const from = { ...s.e.pos };
    s.until(() => s.state() === 'stall', { x: 0, y: -60 });
    expect(s.e.pos.x).toBeCloseTo(from.x - 45, 0); expect(s.e.pos.y).toBeCloseTo(0, 5);
    expect(s.hits()).toBe(0);
    expect(s.until(() => s.state() !== 'stall', { x: 0, y: -60 })).toBeCloseTo(2, 1);
  });
  it('a wall ends the charge and stalls it, without going in, even on slow frames', () => {
    for (const dt of [1 / 60, 0.1]) {
      const s = setup({ x: 5, y: 30 }); s.e.ram = { state: 'charge', leftSec: 0, dir: 0, leftM: 45, next: -1 };
      s.until(() => s.state() === 'stall', { x: 0, y: -100 }, 3, dt);
      expect(solid(s.e.pos)).toBe(false); expect(s.e.pos.x).toBeGreaterThan(17);
    }
  });
  it('a charge that reaches you hits once and stalls; driving, revving or stalled it never hurts', () => {
    const s = setup({ x: 30, y: 0 }); s.until(() => s.state() === 'stall');
    expect(s.hits()).toBe(1);
    for (const state of ['drive', 'rev', 'stall'] as const) {
      const c = setup({ x: 2, y: 0 }); c.e.ram = { state, leftSec: 0.5, dir: Math.PI, leftM: 0, next: -1 };
      for (let i = 0; i < 20; i++) c.step();
      expect(c.hits(), state).toBe(0);
    }
  });
  it('a dash lets it pass; Deflect pushes it back 6 m and stalls it', () => {
    const near = (skill: SkillId) => { const s = setup({ x: 6, y: 0 }, skill); s.e.ram = { state: 'charge', leftSec: 0, dir: Math.PI, leftM: 30, next: -1 }; return s; };
    const a = near('emp'); pressDash(a.ab, O, 0); for (let i = 0; i < 20; i++) a.step();
    expect(a.hits()).toBe(0); expect(a.e.pos.x).toBeLessThan(-3);
    const b = near('deflect'); pressSkill(b.ab, q(b.f), O, 0); b.step();
    expect(b.hits()).toBe(0); expect(b.state()).toBe('stall'); expect(b.ab.stopped).toBe(true); expect(b.e.pos.x).toBeGreaterThan(9);
  });
  it('charges the decoy instead of you, which counts one hit', () => {
    const s = setup({ x: 60, y: 0 }, 'decoy'); pressSkill(s.ab, q(s.f), { x: 30, y: 0 }, 0);
    s.until(() => s.state() === 'stall', { x: 60, y: -20 });
    expect(s.ab.decoy!.hits).toBe(1); expect(s.hits()).toBe(0); expect(s.e.pos.x).toBeLessThan(60);
  });
  it('frozen mid-charge, it starts again from driving', () => {
    const s = setup({ x: 20, y: 0 }); s.e.ram = { state: 'charge', leftSec: 0, dir: Math.PI, leftM: 40, next: -1 };
    pressSkill(s.ab, q(s.f), O, 0); const at = { ...s.e.pos };
    for (let i = 0; i < 170; i++) s.step();
    expect(s.e.pos).toEqual(at); expect(s.hits()).toBe(0);
    s.until(() => !!s.state()); expect(['drive', 'rev']).toContain(s.state()); expect(ABILITY.emp.freezeSec).toBe(3);
  });
  it('only the two nearest come at you', () => {
    const s = setup({ x: 80, y: 0 }); const far = [120, 150].map(x => addEnemy(s.f, 'rammer', { x, y: 0 }));
    for (let i = 0; i < 60; i++) s.step();
    expect(s.e.pos.x).toBeLessThan(75); expect(far[0].pos.x).toBeLessThan(115); expect(far[1].pos.x).toBe(150);
  });
});
