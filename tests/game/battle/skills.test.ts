import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  startBattle, stepBattle, driveSpeedMul, SKILL_OF, SAFE_SPAWN_MIN_M, SAFE_SPAWN_MAX_M, ATTACKER_SPEED,
  SKILL_COOLDOWN_SEC, ROAR_M, STUN_SEC, CHARGE_SEC, CHARGE_SPEED_MUL, VANISH_SEC, PUDDLE_R, PUDDLE_SEC, PUDDLE_SPEED_MUL, MAX_PUDDLES,
} from '../../../src/game/battle/battle';
import type { Battle, PlayerInput } from '../../../src/game/battle/types';
import { MAX_SPEED } from '../../../src/game/vehicle';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { MapData } from '../../../src/map/types';
import type { MonsterKind, QuestEnv } from '../../../src/game/quests/types';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 61 }, (_, i) => ({ x: -200 + 10 * i, y: 0 })) }],
  areas: [], pois: [],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };

/** A quiet versus battle on the yard: d0 (and d1), one attacker a0 with the given look, castle far away. */
const quiet = (look: MonsterKind, defenders = 1): Battle => {
  const teams = [
    ...Array.from({ length: defenders }, (_, i) => ({ id: `d${i}`, name: `D${i}`, role: 'defender' as const })),
    { id: 'a0', name: 'A0', role: 'attacker' as const },
  ];
  const b = startBattle(yenv, 1, 'versus', teams).battle;
  b.monsters = []; b.spawnInSec = 1e9; b.toSpawn = 999; b.itemInSec = 1e9;
  b.castle = { pos: { x: -400, y: 0 }, r: 10, gates: [] };
  P(b, 'a0').look = look;
  return b;
};
const at = (x: number, y: number, o: Partial<PlayerInput> = {}): PlayerInput => ({ pos: { x, y }, heading: 0, fire: false, ...o });
const P = (b: Battle, id: string) => b.players.find(p => p.id === id)!;
const step = (b: Battle, inputs: Record<string, PlayerInput>, dt = 1 / 60) => stepBattle(b, dt, yenv, inputs);
const run = (b: Battle, secs: number, inputs: (i: number) => Record<string, PlayerInput>) => {
  for (let t = 0, i = 0; t < secs - 1e-9 && b.over === false; t += 1 / 60, i++) step(b, inputs(i));
};

describe('monster skills', () => {
  it('exports the numbers', () => {
    expect([SKILL_COOLDOWN_SEC, ROAR_M, STUN_SEC, CHARGE_SEC, CHARGE_SPEED_MUL, VANISH_SEC]).toEqual([10, 25, 1.5, 2.5, 1.6, 3]);
    expect([PUDDLE_R, PUDDLE_SEC, PUDDLE_SPEED_MUL, MAX_PUDDLES]).toEqual([8, 6, 0.5, 8]);
    expect([SKILL_OF.zombie, SKILL_OF.brute, SKILL_OF.ghost, SKILL_OF.slime]).toEqual(['roar', 'charge', 'vanish', 'goo']);
  });

  it('zombie roar stuns tanks within 25 m for 1.5 s and they can\'t fire', () => {
    const b = quiet('zombie', 2);
    step(b, { a0: at(100, 0, { skill: true }), d0: at(120, 0), d1: at(140, 0) });
    expect(P(b, 'd0').stunSec).toBeCloseTo(STUN_SEC, 1);
    expect(P(b, 'd1').stunSec).toBe(0);
    expect(P(b, 'a0').skillCooldownSec).toBeCloseTo(10, 1);
    run(b, 1.4, () => ({ a0: at(100, 0), d0: at(120, 0, { fire: true, heading: Math.PI / 2 }), d1: at(140, 0) }));
    expect(b.shots.length).toBe(0);
    run(b, 0.2, () => ({ a0: at(100, 0), d0: at(120, 0, { fire: true, heading: Math.PI / 2 }), d1: at(140, 0) }));
    expect(P(b, 'd0').stunSec).toBe(0);
    expect(b.shots.length).toBeGreaterThan(0);
  });

  it('brute charge: squash costs 2 hearts while charging, 1 otherwise', () => {
    const b = quiet('brute');
    step(b, { a0: at(100, 0), d0: at(101, 0) });
    expect(P(b, 'd0').hearts).toBe(2);
    const c = quiet('brute');
    step(c, { a0: at(50, 0, { skill: true }), d0: at(120, 0) });
    expect(P(c, 'a0').skillSec).toBeCloseTo(CHARGE_SEC, 1);
    step(c, { a0: at(100, 0), d0: at(101, 0) });
    expect(P(c, 'd0').hearts).toBe(1);
  });

  it('brute double squash on a 1-heart tank knocks it out once', () => {
    const b = quiet('brute', 2);
    P(b, 'd0').hearts = 1;
    step(b, { a0: at(50, 0, { skill: true }), d0: at(120, 0), d1: at(200, 0) });
    step(b, { a0: at(100, 0), d0: at(101, 0), d1: at(200, 0) });
    expect(P(b, 'd0').hearts).toBe(0);
    expect(P(b, 'd0').respawnSec).toBeCloseTo(5, 1);
    expect(b.poofs.length).toBe(1);
  });

  it('ghost vanish: goo passes through for 3 s, then hits again', () => {
    const b = quiet('ghost');
    step(b, { a0: at(100, 0, { skill: true }), d0: at(70, 0) });
    run(b, 1.5, i => ({ a0: at(100, 0), d0: at(70, 0, { fire: i === 0 }) }));
    expect(P(b, 'a0').hp).toBe(3);
    run(b, 1.6, () => ({ a0: at(100, 0), d0: at(70, 0) }));
    expect(P(b, 'a0').skillSec).toBe(0);
    P(b, 'd0').cooldownSec = 0;
    run(b, 1.5, i => ({ a0: at(100, 0), d0: at(70, 0, { fire: i === 0 }) }));
    expect(P(b, 'a0').hp).toBe(2);
  });

  it('slime goo leaves an 8 m puddle that lasts 6 s; at most 8 puddles', () => {
    const b = quiet('slime');
    step(b, { a0: at(100, 0, { skill: true }), d0: at(0, 0) });
    expect(b.puddles).toHaveLength(1);
    expect(b.puddles[0].pos).toEqual({ x: 100, y: 0 });
    run(b, 5.9, () => ({ a0: at(100, 0), d0: at(0, 0) }));
    expect(b.puddles).toHaveLength(1);
    run(b, 0.2, () => ({ a0: at(100, 0), d0: at(0, 0) }));
    expect(b.puddles).toHaveLength(0);
    for (let i = 0; i < 10; i++) {
      P(b, 'a0').skillCooldownSec = 0;
      step(b, { a0: at(100 + i, 0, { skill: true }), d0: at(0, 0) });
    }
    expect(b.puddles).toHaveLength(MAX_PUDDLES);
    expect(b.puddles[0].pos.x).toBe(102);   // the two oldest went first
  });

  it('skill pressed while recharging or poofed does nothing', () => {
    const b = quiet('slime');
    step(b, { a0: at(100, 0, { skill: true }), d0: at(0, 0) });
    run(b, 1, () => ({ a0: at(100, 0), d0: at(0, 0) }));
    const cd = P(b, 'a0').skillCooldownSec;
    step(b, { a0: at(110, 0, { skill: true }), d0: at(0, 0) });
    expect(b.puddles).toHaveLength(1);
    expect(P(b, 'a0').skillCooldownSec).toBeLessThan(cd);
    const c = quiet('zombie');
    P(c, 'a0').respawnSec = 2;
    step(c, { a0: at(100, 0, { skill: true }), d0: at(110, 0) });
    expect(P(c, 'd0').stunSec).toBe(0);
    expect(P(c, 'a0').skillCooldownSec).toBe(0);
  });

  it('respawn clears a running skill', () => {
    const b = quiet('ghost');
    step(b, { a0: at(100, 0, { skill: true }), d0: at(0, 0) });
    P(b, 'a0').respawnSec = 0.01;
    step(b, { d0: at(0, 0) });
    expect(P(b, 'a0').respawnSec).toBe(0);
    expect(P(b, 'a0').skillSec).toBe(0);
  });

  it('driveSpeedMul: charging brute is faster, a tank in a puddle is slower', () => {
    const b = quiet('brute');
    const a = P(b, 'a0'), d = P(b, 'd0');
    expect(driveSpeedMul(a, [])).toBeCloseTo(ATTACKER_SPEED / MAX_SPEED);
    a.skillSec = 1;
    expect(driveSpeedMul(a, [])).toBeCloseTo(ATTACKER_SPEED / MAX_SPEED * 1.6);
    d.pos = { x: 5, y: 0 };
    expect(driveSpeedMul(d, [{ pos: { x: 0, y: 0 }, ttl: 3 }])).toBe(0.5);
    expect(driveSpeedMul(d, [{ pos: { x: 20, y: 0 }, ttl: 3 }])).toBe(1);
  });

  it('computer monsters spawn 80–160 m from the castle', () => {
    expect([SAFE_SPAWN_MIN_M, SAFE_SPAWN_MAX_M]).toEqual([80, 160]);
    for (const seed of [1, 2, 3]) {
      const { battle } = startBattle(henv, seed, 'solo', [{ id: 'me', name: '', role: 'defender' }]);
      expect(battle.monsters.length).toBe(3);
      for (const m of battle.monsters) {
        const dd = Math.hypot(m.pos.x - battle.castle.pos.x, m.pos.y - battle.castle.pos.y);
        expect(dd).toBeGreaterThanOrEqual(80); expect(dd).toBeLessThanOrEqual(160);
      }
    }
  });
});
