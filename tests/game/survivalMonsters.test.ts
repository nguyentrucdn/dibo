import { describe, it, expect } from 'vitest';
import { newAbilities, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { SURVIVAL_TIERS, stepCombat } from '../../src/game/arsenal';
import { MONSTERS } from '../../src/game/battle/battle';
import { addEnemy } from '../../src/game/enemies';
import { createFog } from '../../src/game/fog';
import { QUESTS } from '../../src/game/quests';
import { survivalMonsters } from '../../src/game/quests/survival';
import { roadGraph } from '../../src/game/quests/roadGraph';
import type { MonsterKind, QuestEnv } from '../../src/game/quests/types';
import { startRun, stepRun } from '../../src/game/run';
import type { StreetMonster } from '../../src/game/streetMonsters';
import { addChunk, createWorld } from '../../src/map/world';
import type { Vec2 } from '../../src/map/types';
import { O, d, env, grid } from '../fixtures/street';
import { hanoiEnv, survivalSpawns } from '../fixtures/unchanged';

const surv = (skill: SkillId = 'emp', e: QuestEnv = env) => {
  const q = QUESTS.survival.start(e, 5).quest, a = q.arsenal!, f = q.enemies!, ab = (q.abilities = newAbilities(skill));
  f.enemies = []; f.graceSec = 0; q.counters.spawnIn = 1e9; a.streetIn = 1e9; a.monsterIn = 1e9;
  const mon = (kind: MonsterKind, pos: Vec2): StreetMonster => { const m = { id: a.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1, awake: true, frozenSec: 0 }; a.monsters.push(m); return m; };
  const step = (o: Partial<{ pos: Vec2; heading: number; fire: boolean; speed: number; special: boolean }> = {}, dt = 1 / 60) => {
    f.invulnSec = Math.max(0, f.invulnSec - dt);
    QUESTS.survival.tick!(q, dt, e, { pos: O, heading: 0, fire: false, speed: 0, crashed: false, ...o }); tickAbilities(ab, dt);
  };
  const run = (sec: number, o: Parameters<typeof step>[0] = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) step(o); };
  return { q, a, f, ab, mon, step, run, kinds: () => a.monsters.map(m => m.kind), heard: (k: string) => a.fx.filter(x => x.k === k).length };
};

describe('when they come', () => {
  it('kinds by time', () => {
    const add = (sec: number) => survivalMonsters(sec);
    expect(add(44.9)).toEqual([]);
    expect(add(45)).toEqual(['slime', 'bat']);
    expect(add(90)).toEqual(['slime', 'bat', 'frog', 'ghost']);
    expect(add(120)).toEqual([...add(90), 'splitter']);
    expect(add(150)).toEqual([...add(120), 'mole', 'zombie', 'spider']);
    expect(add(180)).toEqual([...add(150), 'boomBug']);
    expect(add(240)).toEqual([...add(180), 'witch', 'beetle']);
    expect(add(300)).toEqual([...add(240), 'brute']);
  });
  it('none before 70 s, then one every 12 s or so, coming faster, never more than 6, or 8 from the IFV up; placed 80–140 m away', () => {
    for (const [tier, cap] of [[0, 6], [1, 6], [2, 8], [3, 8]]) {
      const s = surv(); s.a.monsterIn = QUESTS.survival.start(env, 5).quest.arsenal!.monsterIn; s.a.tier = tier;
      const at: number[] = []; let seen = 0;
      // They stay where they appear, so nothing reaches you.
      for (let i = 0; i < 200 * 20; i++) {
        s.step({}, 1 / 20);
        for (const m of s.a.monsters) m.stunSec = 99;
        if (s.a.monsters.length > seen) { seen = s.a.monsters.length; at.push(s.q.counters.sec); const far = d(s.a.monsters[seen - 1].pos, O); expect(far).toBeGreaterThanOrEqual(80); expect(far).toBeLessThanOrEqual(140); }
      }
      expect(at[0]).toBeCloseTo(70, 0); expect(at[1] - at[0]).toBeCloseTo(12.25, 0); expect(at[2] - at[1]).toBeLessThan(at[1] - at[0]);
      expect(s.a.monsters).toHaveLength(cap);
    }
  });
  it('the machines come in this order for these seeds (until the first giant slows everything down)', () => {
    expect([1, 2, 3].map(x => survivalSpawns(x, 149))).toEqual(['f13e5c46', '9272c8d6', '9e4ecc47']);
  }, 60_000);
  it('they come for you along the streets', () => {
    const s = surv(), m = s.mon('zombie', { x: 100, y: 0 }); s.run(5); expect(d(m.pos, O)).toBeLessThan(90);
  });
  it('one left over 250 m behind moves up ahead, whole and without a pop', () => {
    const s = surv(), m = s.mon('boomBug', { x: -300, y: 0 }); m.fuse = 1; m.cd = 2;
    s.step(); expect(d(m.pos, { x: 110, y: 0 })).toBeLessThanOrEqual(60); expect(m.hp).toBe(2); expect(m.fuse).toBeUndefined(); expect(m.next).toBeLessThan(0);
    expect(s.a.monsters).toHaveLength(1); expect(s.a.poofs).toHaveLength(0);
  });
});

describe('fighting them', () => {
  it('touching one costs a heart and pops it; armour blocks it', () => {
    const s = surv(); s.mon('slime', { x: 1, y: 0 }); s.step();
    expect(s.a.hearts).toBe(2); expect(s.q.counters.hearts).toBe(2); expect(s.kinds()).toEqual([]); expect(s.a.kills).toBe(0); expect(s.heard('hurt')).toBe(1);
    const t = surv(); t.a.boosts.armour = 5; t.mon('slime', { x: 1, y: 0 }); t.step(); expect(t.a.hearts).toBe(3); expect(t.heard('block')).toBe(1); expect(t.heard('hurt')).toBe(0);
  });
  it('the last heart drops you back a vehicle; on the scooter it’s over', () => {
    const s = surv(); s.a.tier = 1; s.a.hearts = 1; s.mon('slime', { x: 1, y: 0 }); s.step();
    expect(s.a.tier).toBe(0); expect(s.a.hearts).toBe(SURVIVAL_TIERS.scooter.hearts); expect(s.q.over).toBe(false);
    s.f.invulnSec = 0; s.a.hearts = 1; s.mon('slime', { x: 1, y: 0 }); s.step(); expect(s.q.over).toBe('defeated');
  });
  it('goo does the vehicle’s power; pops count as kills', () => {
    const s = surv(); s.a.tier = 2; const m = s.mon('brute', { x: 20, y: 0 }); m.stunSec = 99; s.step({ fire: true }); s.run(0.6);
    expect(m.hp).toBe(4); m.hp = 1; s.step({ fire: true }); s.run(0.6); expect(s.kinds()).toEqual([]); expect(s.a.kills).toBe(1);
  });
  it('a Beetle’s front stops goo but not a missile or a bomb', () => {
    const s = surv(), m = s.mon('beetle', { x: 20, y: 0 }); m.stunSec = 99; m.face = Math.PI;
    s.step({ fire: true }); s.run(0.6); expect(m.hp).toBe(4); expect(s.heard('clonk')).toBe(1);
    s.a.missiles = 1; s.step({ special: true }); s.run(1); expect(s.kinds()).toEqual([]);
    const t = surv(); t.mon('beetle', { x: 5, y: 0 }).stunSec = 99; t.f.invulnSec = 9; t.a.bombs = 1; t.a.special = 'bombs'; t.step({ special: true }); t.run(1.6); expect(t.kinds()).toEqual([]);
  });
  it('a missile goes for the nearest enemy of either kind', () => {
    const s = surv(); s.mon('brute', { x: 30, y: -12 }).stunSec = 99; const e = addEnemy(s.f, 'turret', { x: 60, y: -10 }); e.hp = 6; e.cd = 1e9;
    s.a.missiles = 2; s.step({ special: true }); s.run(1.5); expect(s.kinds()).toEqual([]); expect(e.hp).toBe(6);
    s.step({ special: true }); s.run(1.5); expect(s.f.enemies).toEqual([]); expect(s.a.kills).toBe(2);
  });
  it('a missile among bugs: everything goes off once, and nothing is counted twice', () => {
    const s = surv(); for (let i = 0; i < 4; i++) s.mon('boomBug', { x: 30 + i, y: i }).stunSec = 99; s.mon('zombie', { x: 32, y: 3 }).stunSec = 99;
    s.a.missiles = 1; s.step({ special: true }); s.run(1.5);
    expect(s.kinds()).toEqual([]); expect(s.a.kills).toBe(5); expect(s.heard('bugBlast')).toBe(4); expect(s.a.hearts).toBe(3);
  });
  it('tougher ones drop as often as machines do; easy ones never', () => {
    const drops = (kind: MonsterKind) => { const s = surv(); for (let i = 0; i < 300; i++) { s.mon(kind, { x: 20, y: 0 }).hp = 0.5; s.a.shots.push({ pos: { x: 19, y: 0 }, dir: { x: 1, y: 0 }, leftM: 9, power: 1, big: false, flownM: 9 }); stepCombat(s.a, s.f, 1 / 60, env, { pos: O, heading: 0, fire: false, special: false, swap: false }); } return s.a.items.length; };
    const n = drops('zombie'); expect(n).toBeGreaterThan(90); expect(n).toBeLessThan(150); expect(drops('slime')).toBe(0);
  });
  it('the MBT drives over the small ones only', () => {
    for (const [kind, hurt] of [['slime', false], ['bat', false], ['ghost', false], ['splitter', false], ['mini', false], ['zombie', true], ['beetle', true]] as const) {
      const s = surv(); s.a.tier = 3; s.a.hearts = 9; s.mon(kind, { x: 1, y: 0 }); s.step({ speed: 8 });
      expect(s.a.hearts < 9, kind).toBe(hurt); expect(s.a.kills, kind).toBe(hurt ? 0 : 1);
    }
  });
  it('each skill: EMP freezes them and clears webs, Deflect throws, the decoy draws them', () => {
    const s = surv('emp'), m = s.mon('zombie', { x: 15, y: 0 }); s.a.webs.push({ pos: { x: 10, y: 0 }, dir: { x: -1, y: 0 }, leftM: 30 });
    pressSkill(s.ab, s.q, O, 0); expect(m.stunSec).toBe(3); expect(s.a.webs).toEqual([]);
    const t = surv('deflect'), z = t.mon('zombie', { x: 3, y: 0 }); pressSkill(t.ab, t.q, O, 0); t.step(); expect(z.pos.x).toBeGreaterThan(12); expect(t.a.hearts).toBe(3);
    const u = surv('decoy'), b = u.mon('bat', { x: 100, y: 29 }); pressSkill(u.ab, u.q, { x: 100, y: 0 }, 0); u.run(1, { pos: { x: 100, y: 200 } }); expect(b.pos.y).toBeLessThan(29);
  });
  it('a web holds you, and a dash frees you', () => {
    const s = startRun(env, createFog(grid), 5, 'survival'), a = s.quest.arsenal!; s.quest.enemies!.enemies = []; s.quest.counters.spawnIn = 1e9;
    s.vehicle = { pos: { ...O }, heading: 0, speed: 0, wobbleSec: 0 }; a.stuckSec = 1;
    const go = (o = {}) => stepRun(s, { throttle: 1, steer: 0, honk: false, ...o }, 1 / 60, env);
    for (let i = 0; i < 20; i++) go(); expect(s.vehicle.pos).toEqual(O);
    go({ dash: true }); go(); expect(a.stuckSec).toBe(0); expect(s.vehicle.pos.x).toBeGreaterThan(0.5);
  });
});

describe('the endless map', () => {
  const road = (id: string, pts: Vec2[]) => ({ id, cls: 'minor' as const, widthM: 8, roundabout: false, pts });
  it('monsters use streets that arrive while you play', () => {
    const w = createWorld({ ...grid, areas: [], roads: [road('a', [{ x: 0, y: 0 }, { x: 40, y: 0 }]), road('b', [{ x: 0, y: 200 }, { x: 40, y: 200 }])] });
    const s = surv('emp', { ...env, map: w.map, index: w.index }), m = s.mon('zombie', { x: 40, y: 200 });
    s.run(3); const g = roadGraph(w.map), before = g.nodes.length;
    addChunk(w, '9,9', { roads: [road('c', [{ x: 40, y: 200 }, { x: 40, y: 100 }, { x: 40, y: 0 }])], areas: [], pois: [], draw: { roads: [], areas: [] } });
    expect(m.pos.y).toBe(200);
    s.run(50); expect(roadGraph(w.map).nodes.length).toBe(before + 1); expect(m.pos.x).toBeCloseTo(40, 0); expect(m.pos.y).toBeLessThan(150);
  });
  it('the grown network is the same as one built in one go', () => {
    const [half, rest] = [hanoiEnv.map.roads.slice(0, 400), hanoiEnv.map.roads.slice(400)];
    const w = createWorld({ ...hanoiEnv.map, roads: half }); roadGraph(w.map); addChunk(w, '9,9', { roads: rest, areas: [], pois: [], draw: { roads: [], areas: [] } });
    const a = roadGraph(w.map), b = roadGraph({ ...hanoiEnv.map });
    expect(a.nodes).toEqual(b.nodes); expect(a.adj).toEqual(b.adj); expect([...a.grid]).toEqual([...b.grid]);
  });
  it('a new piece costs under 8 ms of road work in one step (best of 3)', () => {
    const w = createWorld({ ...hanoiEnv.map }), s = surv('emp', { ...hanoiEnv, map: w.map, index: w.index }), ms: number[] = [];
    // The city nine times over, as after a long ride.
    const copy = (n: number) => hanoiEnv.map.roads.map(r => ({ ...r, id: `${r.id}-${n}`, pts: r.pts.map(p => ({ x: p.x + 1500 * n, y: p.y })) }));
    for (let n = 1; n < 9; n++) addChunk(w, `${n},99`, { roads: copy(n), areas: [], pois: [], draw: { roads: [], areas: [] } });
    for (let i = 0; i < 6; i++) s.mon('zombie', roadGraph(w.map).nodes[i * 20]); s.step();
    for (let i = 0; i < 3; i++) {
      addChunk(w, `${i},98`, { roads: copy(20 + i).slice(0, 120), areas: [], pois: [], draw: { roads: [], areas: [] } });
      const t = performance.now(); s.step(); ms.push(performance.now() - t);
    }
    expect(Math.min(...ms)).toBeLessThan(8);
  });
});
