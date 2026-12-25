import { describe, expect, it } from 'vitest';
import type { Battle, BattlePlayer } from '../../src/game/battle/types';
import type { MonsterKind } from '../../src/game/quests/types';
import { inputMsg, MAX_MSG_BYTES, packSnapshot, PROTOCOL_VERSION, SNAP_MAX_ITEMS, SNAP_MAX_POOFS, SNAP_MAX_SHOTS, unpackSnapshot, wireBytes, type Msg } from '../../src/net/protocol';

const KINDS: MonsterKind[] = ['slime', 'ghost', 'zombie', 'brute', 'king', 'bat', 'frog', 'spider'];

/** Real ids look like tabId()'s: 'p' + 8 + 4 characters. */
const realId = (i: number) => `p${'k3j9x0qa'}${(1000 + i).toString(36).padStart(4, '0')}`;

function player(i: number, real = false): BattlePlayer {
  return {
    id: real ? realId(i) : `p${i}`, name: real ? `Wwwwwwwwwww${i}` : `Player ${i}`, role: i % 2 ? 'attacker' : 'defender', pos: { x: 12.3456 + i, y: -45.6789 },
    heading: 1.234567, hearts: 3, weapon: 1, zaps: i, cooldownSec: 0.2, invulnSec: 0, respawnSec: 0,
    breakIns: i, squashes: 1, squashCooldownSec: 0, hp: 2, look: i % 2 ? 'ghost' : null,
    skillCooldownSec: 7.31, skillSec: 2.46, stunSec: 1.23, stuckSec: 0.71,
  };
}

function battle(np: number, nm: number, ns: number, ni: number, nf: number, real = false): Battle {
  return {
    monsters: Array.from({ length: nm }, (_, i) => ({ id: 100 + i, kind: KINDS[i % 8], pos: { x: 100.123 + i, y: 200.987 - i }, hp: 3, next: 5 })),
    shots: Array.from({ length: ns }, (_, i) => ({ pos: { x: 1.234 + i, y: 2.345 }, dir: { x: 0.70711, y: -0.70711 }, leftM: 20.55, power: 1, by: `p${i % np}`, ...(i % 3 === 0 ? { big: true } : {}) })),
    items: Array.from({ length: ni }, (_, i) => ({ id: 300 + i, pos: { x: 55.55 + i, y: 66.66 }, ttl: 9.87 })),
    poofs: Array.from({ length: nf }, (_, i) => ({ pos: { x: 7.77 + i, y: 8.88 }, ttl: 0.4, ...(i % 2 ? { bonk: true } : {}) })),
    itemInSec: 5, castle: { pos: { x: 0.04, y: 0.06 }, r: 12, gates: [1, 2, 3, 4] }, wave: 4, toSpawn: 3, bannerSec: 1.5, spawnInSec: 2, nextId: 999,
    mode: 'versus', players: Array.from({ length: np }, (_, i) => player(i, real)), breakIns: 2,
    webs: Array.from({ length: Math.min(16, nf) }, (_, i) => ({ pos: { x: 9.99 + i, y: -1.11 }, dir: { x: 0.70711, y: 0.70711 }, leftM: 12.34 })),
    puddles: Array.from({ length: Math.min(8, nf) }, (_, i) => ({ pos: { x: 3.33 + i, y: 4.44 }, ttl: 5.55 })), bossDue: false, over: false, timeLeftSec: 123.456, seed: 42,
  };
}

describe('snapshots', () => {
  it('round-trip what the screen needs', () => {
    const b = battle(3, 5, 4, 2, 3);
    const names = Object.fromEntries(b.players.map(p => [p.id, p.name]));
    const out = unpackSnapshot(JSON.parse(JSON.stringify(packSnapshot(b))), names);
    expect(out.mode).toBe('versus');
    expect(out.wave).toBe(4);
    expect(out.breakIns).toBe(2);
    expect(out.over).toBe(false);
    expect(out.timeLeftSec).toBeCloseTo(123.5, 1);
    expect(out.bannerSec).toBeCloseTo(1.5, 1);
    expect(out.monsters).toHaveLength(5);
    out.monsters.forEach((m, i) => {
      expect(m.id).toBe(b.monsters[i].id);
      expect(m.kind).toBe(b.monsters[i].kind);
      expect(m.hp).toBe(3);
      expect(m.pos.x).toBeCloseTo(b.monsters[i].pos.x, 1);
      expect(m.pos.y).toBeCloseTo(b.monsters[i].pos.y, 1);
    });
    expect(out.shots).toHaveLength(4);
    out.shots.forEach((s, i) => {
      expect(!!s.big).toBe(!!b.shots[i].big);
      expect(s.pos.x).toBeCloseTo(b.shots[i].pos.x, 1);
      expect(s.dir.x).toBeCloseTo(0.71, 2);
      expect(s.power).toBe(1);
    });
    expect(out.items.map(i => i.id)).toEqual([300, 301]);
    expect(out.poofs.map(p => !!p.bonk)).toEqual([false, true, false]);
    expect(out.castle.r).toBe(12);
    expect(out.players).toHaveLength(3);
    out.players.forEach((p, i) => {
      const o = b.players[i];
      expect(p).toMatchObject({ id: o.id, name: o.name, role: o.role, hearts: 3, weapon: 1, zaps: o.zaps, breakIns: o.breakIns, squashes: 1, hp: 2, look: o.look });
      expect(p.pos.x).toBeCloseTo(o.pos.x, 1);
      expect(p.heading).toBeCloseTo(o.heading, 2);
    });
  });

  it('keeps over states and rounds to the documented precision', () => {
    const b = battle(1, 0, 0, 0, 0);
    b.over = 'attackersWin';
    const snap = JSON.stringify(packSnapshot(b));
    expect(snap).not.toContain('45.6789');
    expect(snap).toContain('1.23');
    expect(snap).not.toContain('1.2345');
    expect(unpackSnapshot(JSON.parse(snap)).over).toBe('attackersWin');
  });

  it('a player about to respawn is still knocked out in the snapshot (never rounded down to 0)', () => {
    const b = battle(1, 0, 0, 0, 0);
    b.players[0].respawnSec = 0.04;
    expect(unpackSnapshot(packSnapshot(b)).players[0].respawnSec).toBeGreaterThan(0);
    b.players[0].respawnSec = 0;
    expect(unpackSnapshot(packSnapshot(b)).players[0].respawnSec).toBe(0);
  });

  it('Review Focus 5 worst case: 8 players with real ids and 12-char names, 24 monsters, a flood of shots, items and poofs → under 8,000 bytes', () => {
    const b = battle(8, 24, 400, 50, 200, true);
    b.players.forEach(p => { p.pos = { x: -1234.56, y: -2345.67 }; p.heading = -3.14159; p.invulnSec = 0.55; p.respawnSec = 2.55; p.hp = 2.5; });
    b.monsters.forEach(m => { m.id = 10000 + m.id; m.pos = { x: -1234.56, y: -2345.67 }; m.hp = 2.5; });
    b.shots.forEach(s => { s.pos = { x: -1234.56, y: -2345.67 }; s.dir = { x: -0.70711, y: -0.70711 }; s.leftM = 55.55; s.power = 4; });
    const msg: Msg = { t: 'snap', s: packSnapshot(b) };
    expect(wireBytes(msg)).toBeLessThan(8000);
    expect(wireBytes(msg)).toBeLessThan(MAX_MSG_BYTES);
    const json = JSON.stringify(msg);
    expect(json).not.toContain(b.players[0].name); // names come from the lobby, not every snapshot
  });

  it('caps shots (newest kept), items and poofs; keeps every player and monster', () => {
    const b = battle(8, 24, 400, 50, 200, true);
    const out = unpackSnapshot(packSnapshot(b));
    expect(out.shots).toHaveLength(SNAP_MAX_SHOTS);
    expect(out.shots[SNAP_MAX_SHOTS - 1].pos.x).toBeCloseTo(b.shots[399].pos.x, 1);
    expect(out.shots[0].pos.x).toBeCloseTo(b.shots[400 - SNAP_MAX_SHOTS].pos.x, 1);
    expect(out.items).toHaveLength(SNAP_MAX_ITEMS);
    expect(out.poofs).toHaveLength(SNAP_MAX_POOFS);
    expect(out.players).toHaveLength(8);
    expect(out.monsters).toHaveLength(24);
  });

  it('a player whose name is unknown shows their id', () => {
    const b = battle(2, 0, 0, 0, 0);
    const out = unpackSnapshot(packSnapshot(b), { p0: 'Lan' });
    expect(out.players.map(p => p.name)).toEqual(['Lan', 'p1']);
  });

  it('round-trips skill timers and puddles', () => {
    const b = battle(2, 0, 0, 0, 3);
    const out = unpackSnapshot(JSON.parse(JSON.stringify(packSnapshot(b))));
    const p = out.players[1];
    expect([p.skillCooldownSec, p.skillSec, p.stunSec]).toEqual([7.4, 2.5, 1.3]);   // rounded up to 0.1 s: never ends early
    expect(out.puddles).toEqual([{ pos: { x: 3.3, y: 4.4 }, ttl: 5.6 }, { pos: { x: 4.3, y: 4.4 }, ttl: 5.6 }, { pos: { x: 5.3, y: 4.4 }, ttl: 5.6 }]);
  });

  it('round-trips webs, stuck tanks, frogs in the air and the new kinds', () => {
    const b = battle(2, 8, 0, 0, 2);
    b.monsters[6].hop = { from: { x: 0, y: 0 }, to: { x: 5, y: 5 }, leftSec: 0.3 };
    const out = unpackSnapshot(JSON.parse(JSON.stringify(packSnapshot(b))));
    expect(out.monsters.map(m => m.kind)).toEqual(KINDS);
    expect(out.monsters.map(m => !!m.hop)).toEqual([false, false, false, false, false, false, true, false]);
    expect(out.players[0].stuckSec).toBeCloseTo(0.8, 5);
    expect(out.webs).toEqual([{ pos: { x: 10, y: -1.1 }, dir: { x: 0.71, y: 0.71 }, leftM: 12.3 }, { pos: { x: 11, y: -1.1 }, dir: { x: 0.71, y: 0.71 }, leftM: 12.3 }]);
  });

  it('inputMsg keeps a skill press (and leaves it out otherwise)', () => {
    expect(inputMsg({ pos: { x: 1, y: 2 }, heading: 0, fire: false, skill: true }).skill).toBe(true);
    expect('skill' in inputMsg({ pos: { x: 1, y: 2 }, heading: 0, fire: false })).toBe(false);
  });

  it('messages are plain JSON and the version is 7 (snapshots without names and shooters)', () => {
    expect(PROTOCOL_VERSION).toBe(7);
    const m: Msg = { t: 'input', pos: { x: 1.2, y: 3.4 }, heading: 0.5, fire: true };
    expect(JSON.parse(JSON.stringify(m))).toEqual(m);
  });
});
