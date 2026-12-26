import { describe, it, expect } from 'vitest';
import { BOLT, addEnemy, newField, stepEnemies } from '../../../src/game/enemies';
import { SHOOTER_HP, newCarry } from '../../../src/game/breakthrough';
import { newParty, stepParty } from '../../../src/game/raid/party';
import { createFog } from '../../../src/game/fog';
import { HEAT, heatOf, skyHeat, stepHeat } from '../../../src/game/quests/heat';
import type { QuestEnv, QuestKind } from '../../../src/game/quests/types';
import { startRun, stepRun } from '../../../src/game/run';
import { stepStreetMonsters, type StreetCtx } from '../../../src/game/streetMonsters';
import { createSpatialIndex } from '../../../src/map/spatial';
import { loadFixtureMap } from '../../fixtures';

const map = loadFixtureMap(), env = (trueSize = false): QuestEnv => ({ map, index: createSpatialIndex(map), featured: new Set(), level: 1, trueSize }), idle = { throttle: 0, steer: 0, honk: false };
describe('Survival gets more dangerous the longer you last', () => {
  it('the start is as it was; then faster shots, quicker guns, faster monsters and tougher machines, on and on', () => {
    for (const t of [0, HEAT.calmSec]) expect(heatOf(t)).toEqual({ fast: 1, rate: 1, chase: 1, hp: 0, leads: false });
    const [a, b, c] = [90, 240, 600].map(t => heatOf(t)); for (const k of ['fast', 'rate', 'chase', 'hp'] as const) { expect(b[k], k).toBeGreaterThan(a[k]); expect(c[k], k).toBeGreaterThan(b[k]); }
    expect(b.leads).toBe(true); expect(heatOf(1e5).fast).toBeLessThan(2); expect(heatOf(1e5).hp).toBe(HEAT.hpMost);
  });
  it('in 3D, where less of you can be hit, it climbs faster', () => { for (const k of ['fast', 'rate', 'chase'] as const) expect(heatOf(120, true)[k]).toBeGreaterThan(heatOf(120)[k]); expect(heatOf(20, true)).toEqual(heatOf(20)); });
  it('a hot gun fires sooner, and its shot flies faster', () => {
    const shots = (heat?: { fast: number; rate: number }) => { const f = newField(1); f.heat = heat; addEnemy(f, 'turret', { x: 50, y: 0 }); let n = 0, fast = 0; const seen = new Set<object>(); for (let i = 0; i < 600; i++) { f.invulnSec = 9; stepEnemies(f, 1 / 60, { x: 0, y: 0 }, { x: 0, y: 0 }, () => false); for (const b of f.bullets) if (!seen.has(b.vel)) { seen.add(b.vel); n++; fast = Math.hypot(b.vel.x, b.vel.y); } } return { n, fast }; };
    const cool = shots(), hot = shots({ fast: 1.5, rate: 1.5 }); expect(cool.fast).toBeCloseTo(BOLT.speed); expect(hot.fast).toBeCloseTo(BOLT.speed * 1.5); expect(hot.n).toBeGreaterThan(cool.n * 1.35);
  });
  it('a hot sniper aims where you will be', () => {
    const dir = (leads: boolean) => { const f = newField(1); f.leads = leads; const e = addEnemy(f, 'sniper', { x: 0, y: 40 }); e.cd = 0; for (let i = 0; i < 20; i++) stepEnemies(f, 1 / 60, { x: 0, y: 0 }, { x: 20, y: 0 }, () => false); return Math.cos(e.aim!.dir); };
    expect(dir(false)).toBeCloseTo(0); expect(dir(true)).toBeGreaterThan(0.15);
  });
  it('monsters chase you faster', () => {
    const went = (chase?: number) => { const m = { id: 1, kind: 'bat' as const, pos: { x: 40, y: 0 }, hp: 1, next: -1, awake: true, frozenSec: 0 }, c = { pos: { x: 0, y: 0 }, heading: 0, speed: 0, crushTier: 0, chase, safe: () => true, hurtYou() {}, killed() {} } as StreetCtx; stepStreetMonsters({ monsters: [m], webs: [], stuckSec: 0, nextId: 2, poofs: [], fx: [] }, 1, env(), c); return 40 - m.pos.x; };
    expect(went(1.5)).toBeCloseTo(went() * 1.5);
  });
  const at = (kind: QuestKind, sec: number, trueSize = false) => { const e = env(trueSize); let s = startRun(e, createFog(map), 5, kind); const f = s.quest.enemies!; f.invulnSec = 1e9; f.enemies = []; s.quest.counters.sec = sec; s.quest.counters.spawnIn = 0; s.quest.arsenal!.giantAt = s.quest.arsenal!.airshipAt = Infinity; s = stepRun(s, idle, 1 / 30, e); return s.quest.enemies!; };
  it('late in a run its machines are hot and tougher; so are Flight Survival’s', () => {
    const late = at('survival', 300), early = at('survival', 5); expect(early.enemies[0].hp).toBe(SHOOTER_HP[early.enemies[0].kind]); expect(late.enemies[0].hp).toBe(SHOOTER_HP[late.enemies[0].kind] + heatOf(300).hp); expect(late.heat!.fast).toBeCloseTo(heatOf(300).fast); expect(at('survival', 120, true).heat!.fast).toBeGreaterThan(at('survival', 120).heat!.fast); expect(at('sky', 300).heat!.fast).toBeCloseTo(skyHeat(300).fast); expect(at('sky', 300).enemies[0].hp).toBe(SHOOTER_HP[at('sky', 300).enemies[0].kind] + skyHeat(300).hp); expect(at('sky', 5).heat).toEqual({ fast: 1, rate: 1 });
  });
  it('Flight Survival’s machines arrive as they did', () => {
    const e = env(), r = startRun(e, createFog(map), 5, 'sky'), q = r.quest; q.counters.sec = 300; q.counters.spawnIn = 0; q.arsenal!.monsterIn = 0; q.arsenal!.giantAt = q.arsenal!.airshipAt = Infinity; stepRun(r, idle, 1 / 30, e);
    expect(q.counters.spawnIn).toBe(10); expect(q.arsenal!.monsterIn).toBeCloseTo(12, 0);
  });
});

describe('Destroy the HQ and Breakthrough in 3D', () => {
  it('step by step hotter in 3D; on the flat map as ever', () => {
    expect(stepHeat(3, false)).toBeUndefined(); const l = [0, 1, 3, 6].map(n => stepHeat(n, true)!); for (let i = 1; i < l.length; i++) for (const k of ['fast', 'rate', 'chase'] as const) expect(l[i][k], k).toBeGreaterThan(l[i - 1][k]);
    expect(l[0].fast).toBeLessThan(1.2); expect(l[0].leads).toBe(false); expect(l[1].leads).toBe(true); expect(stepHeat(99, true)!.fast).toBeLessThan(1.7);
  });
  it('the raid: by its alert and level', () => {
    const run = (trueSize: boolean, alert: number, raidLevel = 1) => { const e = { ...env(trueSize), raidLevel }; let s = startRun(e, createFog(map), 5, 'raid'); s.quest.raid!.alert = alert; s = stepRun(s, idle, 1 / 30, e); return s.quest; };
    expect(run(false, 2).enemies!.heat).toBeUndefined(); expect(run(true, 2).enemies!.heat!.fast).toBeCloseTo(stepHeat(4, true)!.fast); expect(run(true, 0, 3).enemies!.heat!.fast).toBeCloseTo(stepHeat(2, true)!.fast); expect(run(true, 2).enemies!.leads).toBe(true); expect(run(true, 2).arsenal!.chase).toBeGreaterThan(1);
  });
  it('friends attack the same headquarters', () => {
    const p = (trueSize: boolean) => { const e = env(trueSize), x = newParty(e, 5, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] as never, 1); x.raid.alert = 2; const a = x.players[0]; stepParty(x, 1 / 30, e, { a: { pos: a.pos, heading: 0, speed: 0, fire: false, jump: a.jump } as never }); return a.q.enemies!; };
    expect(p(false).heat).toBeUndefined(); expect(p(true).heat!.fast).toBeCloseTo(stepHeat(4, true)!.fast);
  });
  it('Breakthrough: by its stage', () => {
    const run = (trueSize: boolean, stage: number) => { const e = { ...env(trueSize), carry: { ...newCarry('taxi'), stage } }; let s = startRun(e, createFog(map), 5, 'breakthrough'); s = stepRun(s, idle, 1 / 30, e); return s.quest.enemies!; };
    expect(run(false, 4).heat).toBeUndefined(); expect(run(true, 4).heat!.fast).toBeCloseTo(stepHeat(3, true)!.fast); expect(run(true, 1).leads).toBe(false);
  });
});
