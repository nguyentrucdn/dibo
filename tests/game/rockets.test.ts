import { describe, it, expect } from 'vitest';
import { addEnemy, newField, stepEnemies, type EnemyField } from '../../src/game/enemies';
import { newAbilities, pressDash, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { NEW } from '../../src/game/newEnemies';
import { shootRocket, stepRockets, type Rocket } from '../../src/game/rockets';
import { newArsenal, stepCombat } from '../../src/game/arsenal';
import { newCarry, startBreakthrough, stepBreakthrough } from '../../src/game/breakthrough';
import { hullAt } from '../../src/game/hull';
import type { QuestState } from '../../src/game/quests/types';
import type { Vec2 } from '../../src/map/types';
import { hanoiEnv as env } from '../fixtures/unchanged';

const O = { x: 0, y: 0 }, open = () => false, d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const rocket = (pos: Vec2, dir: number): Rocket => ({ id: 1, pos: { ...pos }, dir, leftSec: 6 });
const setup = (skill: SkillId = 'emp', at: Vec2 = { x: 60, y: 0 }) => {
  const f = newField(1), e = addEnemy(f, 'rocketTruck', at), ab = newAbilities(skill); e.hp = 4;
  let hits = 0;
  const step = (me: Vec2 = O, dt = 1 / 60) => { if (stepEnemies(f, dt, me, O, open, hullAt(me, 0), ab).hit) hits++; tickAbilities(ab, dt); };
  return { f, e, ab, step, hits: () => hits };
};
const q = (f: EnemyField) => ({ enemies: f }) as unknown as QuestState;

describe('the Rocket truck', () => {
  it('fires one every 6 s while you’re within 70 m', () => {
    const s = setup(); s.e.cd = 0; let fired = 0;
    for (let i = 0; i < 60 * 13; i++) { s.f.rockets = []; s.step(); fired += s.f.rockets.length; }
    expect(fired).toBe(3);                                                     // at 0, 6 and 12 s
    const far = setup('emp', { x: 71, y: 0 }); far.e.cd = 0; far.step(); expect(far.f.rockets).toHaveLength(0);
  });
  it('its rocket follows you, and burns out after 6 s', () => {
    const rs = [rocket({ x: 60, y: 0 }, Math.PI)]; let me = O;
    for (let i = 0; i < 180; i++) { me = { x: 0, y: me.y + 0.15 }; stepRockets(rs, 1 / 60, me); }   // 9 m/s sideways
    expect(d(rs[0].pos, me)).toBeLessThan(26);
    for (let i = 0; i < 181; i++) stepRockets(rs, 1 / 60, { x: 1e4, y: 0 });
    expect(rs).toHaveLength(0);
  });
  it('turns slowly: it can’t follow a sharp turn at close range', () => {
    const rs = [rocket({ x: 12, y: 0 }, Math.PI)]; let me: Vec2 = O, near = 99;
    for (let i = 0; i < 120; i++) { me = { x: 0, y: me.y + 20 / 60 }; stepRockets(rs, 1 / 60, me); near = Math.min(near, d(rs[0].pos, me)); }
    expect(near).toBeGreaterThan(5);
  });
  it('costs one heart and is used up; a dash lets it pass', () => {
    const s = setup(); s.f.rockets = [rocket({ x: 10, y: 0 }, Math.PI)];
    for (let i = 0; i < 90; i++) s.step();
    expect(s.hits()).toBe(1); expect(s.f.rockets).toHaveLength(0);
    const p = setup(); p.f.rockets = [rocket({ x: 5, y: 0 }, Math.PI)]; pressDash(p.ab, O, 0);
    for (let i = 0; i < 15; i++) p.step();
    expect(p.hits()).toBe(0); expect(p.f.rockets).toHaveLength(1);
  });
  it('Deflect sends it back, EMP wipes it out, and it goes for the decoy', () => {
    const a = setup('deflect'); a.f.rockets = [rocket({ x: 5, y: 0 }, Math.PI)]; pressSkill(a.ab, q(a.f), O, 0);
    for (let i = 0; i < 15; i++) a.step();
    expect(a.hits()).toBe(0); expect(a.ab.bounces.map(b => b.target)).toEqual([a.e.id]);
    const b = setup('emp'); b.f.rockets = [rocket({ x: 20, y: 0 }, 0), rocket({ x: 30, y: 0 }, 0)]; pressSkill(b.ab, q(b.f), O, 0);
    expect(b.f.rockets.map(r => r.pos.x)).toEqual([30]);
    const c = setup('decoy'); pressSkill(c.ab, q(c.f), { x: 30, y: 30 }, 0); c.f.rockets = [rocket({ x: 60, y: 30 }, Math.PI)];
    for (let i = 0; i < 150; i++) c.step();
    expect(c.ab.decoy!.hits).toBe(1); expect(c.hits()).toBe(0); expect(c.f.rockets).toHaveLength(0);
  });
  it('your goo shoots it down, in Survival and in Breakthrough', () => {
    const f = newField(1), a = newArsenal(1); f.rockets = [rocket({ x: 9, y: 1 }, Math.PI)];
    for (let i = 0; i < 20; i++) stepCombat(a, f, 1 / 60, env, { pos: O, heading: 0, fire: i === 0, special: false, swap: false });
    expect(f.rockets).toHaveLength(0); expect(a.shots).toHaveLength(0);
    const b = startBreakthrough(env, 7, newCarry('taxi')); b.state.monsters = []; b.field.enemies = []; b.field.rockets = [rocket({ x: b.start.x + 9, y: b.start.y }, Math.PI)];
    for (let i = 0; i < 20; i++) stepBreakthrough(b.state, b.field, 1 / 60, env, { pos: b.start, heading: 0, speed: 0, fire: i === 0, shot: false });
    expect(b.field.rockets).toHaveLength(0);
    expect(shootRocket(f, O)).toBe(false); expect(NEW.rocketTruck.shotDownM).toBe(2);
  });
});
