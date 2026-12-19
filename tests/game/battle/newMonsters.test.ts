import { describe, it, expect } from 'vitest';
import {
  startBattle, stepBattle, jumpLanding, canFly, WAVES, MONSTERS, ATTACKER_LOOKS, SKILL_OF,
  FLY_SEC, HOP_EVERY_SEC, HOP_M, JUMP_M, JUMP_SEC, LAND_R, WEB_EVERY_SEC, WEB_RANGE_M, WEB_SPEED, STUCK_SEC,
} from '../../../src/game/battle/battle';
import type { Battle, PlayerInput } from '../../../src/game/battle/types';
import { startRun, stepRun } from '../../../src/game/run';
import { createSpatialIndex, surfaceAt } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { Monster, MonsterKind, QuestEnv } from '../../../src/game/quests/types';
import { createFog } from '../../../src/game/fog';

/** A road along y = 0 from −200 to 400, and a building block beside it at x 40–60, y 12–60. */
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 61 }, (_, i) => ({ x: -200 + 10 * i, y: 0 })) }],
  areas: [{ id: 'block', kind: 'building', ring: [{ x: 40, y: 12 }, { x: 60, y: 12 }, { x: 60, y: 60 }, { x: 40, y: 60 }] }],
  pois: [],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const at = (x: number, y: number, o: Partial<PlayerInput> = {}): PlayerInput => ({ pos: { x, y }, heading: 0, fire: false, ...o });
const P = (b: Battle, id: string) => b.players.find(p => p.id === id)!;

/** A quiet battle on the yard: no spawning, castle at `castle`, the given players. */
const quiet = (mode: 'solo' | 'coop' | 'versus', castle: Vec2, attackers = 0): Battle => {
  const players = [{ id: 'd0', name: 'D0', role: 'defender' as const }, ...Array.from({ length: attackers }, (_, i) => ({ id: `a${i}`, name: `A${i}`, role: 'attacker' as const }))];
  const b = startBattle(yenv, 1, mode, players).battle;
  b.monsters = []; b.spawnInSec = 1e9; b.toSpawn = 999; b.itemInSec = 1e9;
  b.castle = { pos: castle, r: 5, gates: [] };
  return b;
};
const mon = (b: Battle, kind: MonsterKind, pos: Vec2): Monster => {
  const m: Monster = { id: b.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1 };
  b.monsters.push(m);
  return m;
};
const run = (b: Battle, secs: number, inputs: () => Record<string, PlayerInput>, each?: () => void) => {
  for (let t = 0; t < secs - 1e-9 && b.over === false; t += 1 / 60) { stepBattle(b, 1 / 60, yenv, inputs()); each?.(); }
};

describe('bat, frog and spider', () => {
  it('have their numbers, waves and looks', () => {
    expect(MONSTERS.bat).toEqual({ tier: 1, hp: 1, speed: 4, size: 0.9 });
    expect(MONSTERS.frog).toEqual({ tier: 2, hp: 2, speed: 2.2, size: 1 });
    expect(MONSTERS.spider).toEqual({ tier: 2, hp: 3, speed: 3, size: 1.1 });
    expect([FLY_SEC, HOP_EVERY_SEC, HOP_M, JUMP_M, JUMP_SEC, LAND_R]).toEqual([4, 3, 25, 30, 0.6, 5]);
    expect([WEB_EVERY_SEC, WEB_RANGE_M, WEB_SPEED, STUCK_SEC]).toEqual([6, 30, 18, 1.5]);
    expect(WAVES.map(w => w.kinds)).toEqual([['slime', 'bat'], ['slime', 'ghost', 'zombie', 'frog'], ['zombie', 'brute', 'spider'], ['zombie']]);
    expect(ATTACKER_LOOKS).toEqual(['zombie', 'brute', 'ghost', 'slime', 'bat', 'frog', 'spider']);
    expect([SKILL_OF.bat, SKILL_OF.frog, SKILL_OF.spider]).toEqual(['fly', 'jump', 'web']);
  });

  it('bat flies straight over a building to the castle', () => {
    const b = quiet('solo', { x: 50, y: 100 });            // the block sits between the bat and the castle
    const m = mon(b, 'bat', { x: 50, y: 0 });
    let overBuilding = false;
    run(b, 30, () => ({ d0: at(-150, 0) }), () => { if (b.monsters[0] && surfaceAt(yenv.index, b.monsters[0].pos) === 'building') overBuilding = true; });
    expect(overBuilding).toBe(true);
    expect(b.over).toBe('overrun');
    expect(m.pos.x).toBeCloseTo(50, 0);
  });

  it('frog hops 25 m every 3 s, and goo misses it mid-air', () => {
    const b = quiet('solo', { x: 50, y: 200 });
    const m = mon(b, 'frog', { x: 50, y: 65 });     // open ground north of the block
    run(b, HOP_EVERY_SEC - 0.05, () => ({ d0: at(-150, 0) }));
    expect(m.hop).toBeUndefined();
    const before = { ...m.pos };
    run(b, 0.1, () => ({ d0: at(-150, 0) }));
    expect(m.hop).toBeDefined();
    // Mid-air: goo fired right at it passes under.
    P(b, 'd0').weapon = 4;
    b.shots.push({ pos: { x: m.pos.x, y: m.pos.y - 2 }, dir: { x: 0, y: 1 }, leftM: 10, power: 4, by: 'd0' });
    run(b, 0.05, () => ({ d0: at(-150, 0) }));
    expect(m.hp).toBe(2);
    run(b, JUMP_SEC, () => ({ d0: at(-150, 0) }));
    expect(m.hop).toBeUndefined();
    expect(d(m.pos, before)).toBeGreaterThan(HOP_M - 6);
    expect(surfaceAt(yenv.index, m.pos)).not.toBe('building');
  });

  it('frog landing next to a tank costs a heart and poofs the frog', () => {
    const b = quiet('solo', { x: -190, y: 0 });
    const m = mon(b, 'frog', { x: 100, y: 0 });
    m.cd = 0;
    run(b, JUMP_SEC + 0.1, () => ({ d0: at(85, 0) }));
    expect(P(b, 'd0').hearts).toBe(2);
    expect(b.monsters).toHaveLength(0);
  });

  it('jumpLanding shortens onto open ground, or null', () => {
    // From (50, 0) heading +y: 30 m lands at y 30 inside the block (12–60) → shortens in 5 m steps to 10 m, before it; 70 m clears it.
    const near = jumpLanding(yenv, { x: 50, y: 0 }, Math.PI / 2, 30)!, over = jumpLanding(yenv, { x: 50, y: 0 }, Math.PI / 2, 70)!;
    expect(near.x).toBeCloseTo(50); expect(near.y).toBeCloseTo(10);
    expect(over.x).toBeCloseTo(50); expect(over.y).toBeCloseTo(70);
    expect(jumpLanding(yenv, { x: 50, y: 15 }, Math.PI / 2, 20)).toBeNull();
  });

  it('spider webs a tank within 30 m every 6 s; a stuck tank has stuckSec 1.5', () => {
    const b = quiet('coop', { x: -190, y: 0 });
    const m = mon(b, 'spider', { x: 100, y: 0 });
    m.cd = 0; m.next = -1;
    run(b, 1 / 60, () => ({ d0: at(75, 0) }));
    expect(b.webs).toHaveLength(1);
    expect(m.cd).toBeCloseTo(WEB_EVERY_SEC, 1);
    let stuck = 0;
    run(b, 2, () => ({ d0: at(75, 0) }), () => { stuck = Math.max(stuck, P(b, 'd0').stuckSec); });
    expect(stuck).toBeGreaterThan(STUCK_SEC - 0.05);
    expect(b.webs).toHaveLength(0);
  });

  it('a spider does not web a tank farther than 30 m', () => {
    const b = quiet('coop', { x: -190, y: 0 });
    const m = mon(b, 'spider', { x: 100, y: 0 }); m.cd = 0;
    run(b, 1 / 60, () => ({ d0: at(60, 0) }));
    expect(b.webs).toHaveLength(0);
  });

  it('web is stopped by a building', () => {
    const b = quiet('coop', { x: -190, y: 0 });
    b.webs.push({ pos: { x: 50, y: 2 }, dir: { x: 0, y: 1 }, leftM: 30 });
    run(b, 2, () => ({ d0: at(50, 70) }));
    expect(b.webs).toHaveLength(0);
    expect(P(b, 'd0').stuckSec).toBe(0);
  });

  it('attacker spider WEB fires ahead', () => {
    const b = quiet('versus', { x: -190, y: 0 }, 1);
    P(b, 'a0').look = 'spider';
    stepBattle(b, 1 / 60, yenv, { a0: at(100, 0, { skill: true, heading: Math.PI }), d0: at(80, 0) });
    expect(b.webs).toHaveLength(1);
    expect(b.webs[0].dir.x).toBeCloseTo(-1);
    run(b, 1.5, () => ({ a0: at(100, 0), d0: at(80, 0) }));
    expect(P(b, 'd0').stuckSec).toBeGreaterThan(0);
  });

  it('attacker frog squashes a tank on landing, not while in the air', () => {
    const b = quiet('versus', { x: -190, y: 0 }, 1);
    P(b, 'a0').look = 'frog';
    stepBattle(b, 1 / 60, yenv, { a0: at(100, 0, { skill: true }), d0: at(150, 0) });
    expect(P(b, 'a0').skillSec).toBeCloseTo(JUMP_SEC, 1);
    // Passing right over the tank mid-leap does nothing…
    run(b, 0.3, () => ({ a0: at(150, 0), d0: at(150, 0) }));
    expect(P(b, 'd0').hearts).toBe(3);
    // …landing within 5 m of it squashes it.
    run(b, 0.4, () => ({ a0: at(126, 0), d0: at(130, 0) }));
    expect(P(b, 'd0').hearts).toBe(2);
    expect(P(b, 'a0').squashes).toBe(1);
  });

  it('canFly: only a bat attacker while its FLY runs', () => {
    const b = quiet('versus', { x: -190, y: 0 }, 1);
    const a = P(b, 'a0');
    a.look = 'bat';
    expect(canFly(a)).toBe(false);
    stepBattle(b, 1 / 60, yenv, { a0: at(100, 0, { skill: true }), d0: at(0, 0) });
    expect(canFly(a)).toBe(true);
    expect(a.skillSec).toBeCloseTo(FLY_SEC, 1);
    a.look = 'zombie';
    expect(canFly(a)).toBe(false);
  });

  it('solo: a webbed tank cannot drive', () => {
    const s = startRun(yenv, createFog(yard), 1, 'fight');
    const f = s.quest.fight!;
    f.monsters = []; f.spawnInSec = 1e9; f.itemInSec = 1e9;
    f.players[0].stuckSec = 1;
    const from = { ...s.vehicle.pos };
    let st = s;
    for (let i = 0; i < 30; i++) st = stepRun(st, { throttle: 1, steer: 0, honk: false }, 1 / 60, yenv);
    expect(d(st.vehicle.pos, from)).toBeLessThan(0.01);
  });

  it('goo hits a bat flying over a building (the wall only stops it after)', () => {
    const b = quiet('solo', { x: -190, y: 0 });
    const m = mon(b, 'bat', { x: 50, y: 30 });          // over the block (12–60)
    b.shots.push({ pos: { x: 50, y: 5 }, dir: { x: 0, y: 1 }, leftM: 40, power: 1, by: 'd0' });
    stepBattle(b, 1 / 60, yenv, { d0: at(-150, 0) });
    m.pos = { x: 50, y: 30 };
    run(b, 1, () => ({ d0: at(-150, 0) }), () => { const bat = b.monsters.find(x => x.kind === 'bat'); if (bat) bat.pos = { x: 50, y: 30 }; });
    expect(b.monsters.filter(x => x.kind === 'bat')).toHaveLength(0);
  });

  it("a guest frog's landing is judged where the host worked it out, even if its pose lags behind", () => {
    const b = quiet('versus', { x: -190, y: 0 }, 1);
    P(b, 'a0').look = 'frog';
    stepBattle(b, 1 / 60, yenv, { a0: at(100, 0, { skill: true }), d0: at(129, 0) });
    // The guest's pose arrives a round trip late: still at the take-off spot when the host lands it.
    run(b, 0.7, () => ({ a0: at(100, 0), d0: at(129, 0) }));
    expect(P(b, 'd0').hearts).toBe(2);
    expect(P(b, 'a0').squashes).toBe(1);
  });

  it('a frog jump with nowhere open to land does nothing and keeps its charge', () => {
    const b = quiet('versus', { x: -190, y: 0 }, 1);
    P(b, 'a0').look = 'frog';
    stepBattle(b, 1 / 60, yenv, { a0: at(50, 15, { skill: true, heading: Math.PI / 2 }), d0: at(0, 0) });   // inside the block, facing into it
    expect(P(b, 'a0').skillSec).toBe(0);
    expect(P(b, 'a0').skillCooldownSec).toBe(0);
  });
});
