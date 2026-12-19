import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { startBattle, stepBattle, waveCount, WAVES, WALL_M } from '../../../src/game/battle/battle';
import {
  ATTACKER_HP, ATTACKER_LOOKS, ATTACKER_RESPAWN_SEC, ATTACKER_SPEED, BREAK_INS_TO_WIN, SQUASH_COOLDOWN_SEC,
} from '../../../src/game/battle/battle';
import type { Battle, PlayerInput } from '../../../src/game/battle/types';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';
import type { Monster, QuestEnv } from '../../../src/game/quests/types';

const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 61 }, (_, i) => ({ x: -200 + 10 * i, y: 0 })) }],
  areas: [], pois: [],
};
const yenv: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };

const teams = (d: number, a: number) => [
  ...Array.from({ length: d }, (_, i) => ({ id: `d${i}`, name: `D${i}`, role: 'defender' as const })),
  ...Array.from({ length: a }, (_, i) => ({ id: `a${i}`, name: `A${i}`, role: 'attacker' as const })),
];
/** A quiet versus battle on the yard: castle at the origin, no AI monsters or spawning. */
const quiet = (d = 1, a = 1): Battle => {
  const b = startBattle(yenv, 1, 'versus', teams(d, a)).battle;
  b.monsters = []; b.spawnInSec = 1e9; b.toSpawn = 999; b.itemInSec = 1e9;
  b.castle = { pos: { x: 0, y: 0 }, r: 10, gates: [] };
  return b;
};
const at = (x: number, y: number, fire = false, heading = 0): PlayerInput => ({ pos: { x, y }, heading, fire });
const P = (b: Battle, id: string) => b.players.find(p => p.id === id)!;
const run = (b: Battle, secs: number, inputs: (i: number) => Record<string, PlayerInput>, env = yenv) => {
  for (let t = 0, i = 0; t < secs && b.over === false; t += 1 / 60, i++) stepBattle(b, 1 / 60, env, inputs(i));
};
const d = (p: Vec2, c: Vec2) => Math.hypot(p.x - c.x, p.y - c.y);

describe('versus', () => {
  it('exports the constants', () => {
    expect([ATTACKER_SPEED, ATTACKER_HP, ATTACKER_RESPAWN_SEC, SQUASH_COOLDOWN_SEC, BREAK_INS_TO_WIN]).toEqual([11, 3, 3, 2, 3]);
  });
  it('attackers start 120–200 m from the castle on a road, with 3 hp and looks taken in turn', () => {
    const { battle, starts } = startBattle(henv, 5, 'versus', teams(1, 5));
    const as = battle.players.filter(p => p.role === 'attacker');
    expect(as.map(p => p.look)).toEqual(['zombie', 'brute', 'ghost', 'slime', 'bat']);
    expect(ATTACKER_LOOKS).toEqual(['zombie', 'brute', 'ghost', 'slime', 'bat', 'frog', 'spider']);
    for (const p of as) {
      const dd = d(starts[p.id], battle.castle.pos);
      expect(dd).toBeGreaterThanOrEqual(120); expect(dd).toBeLessThanOrEqual(200);
      expect(p.pos).toEqual(starts[p.id]); expect(p.hp).toBe(3);
    }
    expect(battle.players.find(p => p.role === 'defender')!.look).toBeNull();
  });
  it('any blaster level hurts an attacker; 3 hits poof it and it comes back after 3 s 120–200 m out', () => {
    const b = quiet();
    for (let n = 0; n < 3; n++) {
      P(b, 'd0').cooldownSec = 0;
      run(b, 1.5, i => ({ d0: at(-30, 0, i === 0), a0: at(20, 0) }));
      if (n < 2) expect(P(b, 'a0').hp).toBe(2 - n);
    }
    const a = P(b, 'a0');
    expect(a.hp).toBe(0); expect(a.respawnSec).toBeGreaterThan(0);
    expect(P(b, 'd0').zaps).toBe(1);   // the poof counts, like a monster
    run(b, 2.5, () => ({ d0: at(-30, 0), a0: at(20, 0) }));
    expect(a.respawnSec).toBeGreaterThan(0);
    run(b, 1, () => ({ d0: at(-30, 0) }));   // the attacker's client has no input for a step: it keeps its respawn spot
    expect(a.respawnSec).toBe(0); expect(a.hp).toBe(3);
    const dd = d(a.pos, b.castle.pos);
    expect(dd).toBeGreaterThanOrEqual(120); expect(dd).toBeLessThanOrEqual(200);
  });
  it('an attacker touching a tank squashes it, then cannot again for 2 s', () => {
    const b = quiet();
    const df = P(b, 'd0'); df.weapon = 3;
    run(b, 1 / 30, () => ({ d0: at(100, 0), a0: at(101, 0) }));
    expect(df.hearts).toBe(2); expect(df.weapon).toBe(2); expect(df.invulnSec).toBeGreaterThan(0.9);
    expect(P(b, 'a0').squashes).toBe(1); expect(P(b, 'a0').squashCooldownSec).toBeGreaterThan(1.9);
    run(b, 1.5, () => ({ d0: at(100, 0), a0: at(101, 0) }));
    expect(df.hearts).toBe(2);              // protected, then attacker on cooldown
    run(b, 1, () => ({ d0: at(100, 0), a0: at(101, 0) }));
    expect(df.hearts).toBe(1);              // cooldown over (2 s)
    expect(P(b, 'a0').squashes).toBe(2);
  });
  it('a defender squashed to 0 hearts is out and returns after 5 s', () => {
    const b = quiet(); const df = P(b, 'd0'); df.hearts = 1;
    run(b, 1 / 30, () => ({ d0: at(100, 0), a0: at(101, 0) }));
    expect(df.respawnSec).toBeGreaterThan(4.9);
    run(b, 5.2, () => ({ d0: at(100, 0), a0: at(300, 0) }));
    expect(df.respawnSec).toBe(0); expect(df.hearts).toBe(3);
  });
  it('an attacker at the castle wall is a break-in: counted for them, they poof and respawn', () => {
    const b = quiet();
    run(b, 1 / 30, () => ({ d0: at(100, 0), a0: at(10 + WALL_M - 1, 0) }));
    expect(b.breakIns).toBe(1); expect(P(b, 'a0').breakIns).toBe(1);
    expect(P(b, 'a0').respawnSec).toBeGreaterThan(0);
    expect(b.over).toBe(false);
    run(b, 3.2, () => ({ d0: at(100, 0), a0: at(300, 0) }));
    expect(P(b, 'a0').respawnSec).toBe(0);
    expect(b.breakIns).toBe(1);
  });
  it('AI monsters reaching the wall count as break-ins in versus and do not end the round', () => {
    const b = quiet();
    b.monsters.push({ id: 99, kind: 'slime', pos: { x: 12, y: 0 }, hp: 1, next: -1 } as Monster);
    run(b, 1 / 30, () => ({ d0: at(100, 0), a0: at(300, 0) }));
    expect(b.breakIns).toBe(1); expect(P(b, 'a0').breakIns).toBe(0);
    expect(b.monsters.length).toBe(0); expect(b.over).toBe(false);
  });
  it('3 break-ins: attackers win; time running out with fewer: defenders win', () => {
    const b = quiet();
    b.breakIns = 2;
    run(b, 1 / 30, () => ({ d0: at(100, 0), a0: at(5, 0) }));
    expect(b.over).toBe('attackersWin');
    const c = quiet(); c.breakIns = 2; c.timeLeftSec = 0.5;
    run(c, 1, () => ({ d0: at(100, 0), a0: at(300, 0) }));
    expect(c.over).toBe('defendersWin');
  });
  it('versus AI waves are half the solo count and repeat with the boss until time runs out', () => {
    expect(WAVES.map((_, i) => waveCount(i, 3, 'versus'))).toEqual([3, 4, 4, 3]);
    expect(waveCount(0, 1, 'versus')).toBe(waveCount(0, 6, 'versus'));
    const b = startBattle(yenv, 1, 'versus', teams(2, 1)).battle;
    b.castle = { pos: { x: 0, y: 0 }, r: 10, gates: [] };
    let bosses = 0, maxWave = 0, wraps = 0, last = 0; const seen = new Set<number>();
    for (let t = 0; t < 290 && b.over === false; t += 0.1) {
      stepBattle(b, 0.1, yenv, { a0: at(300, 0), d0: at(-150, 0), d1: at(-150, 0) });
      b.monsters = b.monsters.filter(m => { if (m.kind === 'king' && !seen.has(m.id)) { seen.add(m.id); bosses++; } return false; });
      maxWave = Math.max(maxWave, b.wave); if (b.wave < last) wraps++; last = b.wave;
    }
    expect(b.over).toBe(false);
    expect(wraps).toBeGreaterThanOrEqual(1); expect(bosses).toBeGreaterThanOrEqual(2);
  });
  it('defenders respawn at the castle after 5 s', () => {
    const b = quiet(); const df = P(b, 'd0'); df.hearts = 1;
    b.monsters.push({ id: 7, kind: 'slime', pos: { x: 100, y: 0 }, hp: 1, next: -1 } as Monster);
    run(b, 1 / 30, () => ({ d0: at(100, 0), a0: at(300, 0) }));
    expect(df.respawnSec).toBeGreaterThan(4.9);
    run(b, 5.1, () => ({ d0: at(100, 0), a0: at(300, 0) }));
    expect(df.hearts).toBe(3); expect(df.respawnSec).toBe(0);
  });
  it('AI monsters ignore attackers', () => {
    const b = quiet();
    b.monsters.push({ id: 7, kind: 'slime', pos: { x: 100, y: 0 }, hp: 1, next: -1 } as Monster);
    run(b, 1 / 30, () => ({ d0: at(-150, 0), a0: at(100, 0) }));
    expect(b.monsters.length).toBe(1); expect(P(b, 'a0').hp).toBe(3);
  });
});
