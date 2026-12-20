import { describe, expect, it } from 'vitest';
import { applyRun } from '../../src/game/save';
import { defaultSave } from '../../src/game/save';
import type { Battle, BattlePlayer } from '../../src/game/battle/types';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';
import type { QuestEnv } from '../../src/game/quests/types';
import { MatchGuest, MatchHost, matchResults, matchSaveEffect } from '../../src/net/match';
import { packSnapshot, type StartMsg } from '../../src/net/protocol';

const yard: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 300 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: Array.from({ length: 61 }, (_, i) => ({ x: -200 + 10 * i, y: 0 })) }],
  areas: [], pois: [],
};
const env: QuestEnv = { map: yard, index: createSpatialIndex(yard), featured: new Set(), level: 1 };
const start = (mode: 'coop' | 'versus', roles: StartMsg['roles']): StartMsg => ({ t: 'start', seed: 1, mode, place: { kind: 'city', id: 'x' }, roles });
const still = { pos: { x: 0, y: 0 }, heading: 0, fire: false };

describe('MatchHost', () => {
  it('the host emits ~15 snapshots a second', () => {
    const h = new MatchHost(env, start('coop', { h: 'defender', g: 'defender' }), 'h');
    let n = 0;
    for (let i = 0; i < 60; i++) if (h.step(1 / 60, still, { g: still }).snapshot) n++;
    expect(n).toBeGreaterThanOrEqual(14);
    expect(n).toBeLessThanOrEqual(16);
  });

  it('a guest drops mid-round: gone from the next snapshot, no monster chases them, round goes on', () => {
    const guestAt = { pos: { x: 100, y: 0 }, heading: 0, fire: false };
    const hostAt = { pos: { x: -150, y: 0 }, heading: 0, fire: false };
    /** A monster 20 m from the guest's tank (clear of its body), the castle beyond it, the host's tank far away; returns where the monster ends up. */
    const monsterAfter = (dropGuest: boolean) => {
      const h = new MatchHost(env, start('coop', { h: 'defender', g: 'defender' }), 'h');
      h.battle.monsters = [{ id: 900, kind: 'slime', pos: { x: 120, y: 0 }, hp: 99, next: -1 }];
      h.battle.spawnInSec = 1e9; h.battle.itemInSec = 1e9;
      h.battle.castle = { pos: { x: 250, y: 0 }, r: 10, gates: [] };   // beyond the monster, away from the guest
      if (dropGuest) h.drop('g');
      let snap;
      for (let i = 0; i < 120; i++) {
        let r: ReturnType<MatchHost['step']> | undefined;
        expect(() => { r = h.step(1 / 60, hostAt, { g: guestAt }); }).not.toThrow();
        if (dropGuest && !snap) snap = r!.snapshot;
      }
      if (dropGuest) {
        expect(snap!.p.map(p => p[0])).toEqual(['h']);
        expect(h.battle.players.map(p => p.id)).toEqual(['h']);
        expect(h.battle.over).toBe(false);
      }
      return h.battle.monsters.find(m => m.id === 900)!.pos.x;
    };
    expect(monsterAfter(false)).toBeLessThan(120);   // control: with the guest there it goes for their tank
    expect(monsterAfter(true)).toBeGreaterThan(120);  // dropped: it heads for the castle instead
  });

  it('reports results once when the battle ends, then stops stepping', () => {
    const h = new MatchHost(env, start('coop', { h: 'defender' }), 'h');
    h.battle.over = 'complete';
    h.battle.players[0].zaps = 4;
    const r = h.step(1 / 60, still, {});
    expect(r.over?.winner).toBe('castle');
    expect(r.over?.players[0].coins).toBe(62);
    const t = h.battle.timeLeftSec;
    expect(h.step(1 / 60, still, {}).over).toBeUndefined();
    expect(h.battle.timeLeftSec).toBe(t);
  });
});

const pl = (id: string, role: 'defender' | 'attacker', zaps = 0, breakIns = 0, squashes = 0): BattlePlayer => ({
  id, name: id.toUpperCase(), role, pos: { x: 0, y: 0 }, heading: 0, hearts: 3, weapon: 1, zaps, cooldownSec: 0, invulnSec: 0, respawnSec: 0,
  breakIns, squashes, squashCooldownSec: 0, hp: 0, look: null, skillCooldownSec: 0, skillSec: 0, stunSec: 0, stuckSec: 0,
});
const fake = (mode: 'coop' | 'versus', over: Battle['over'], players: BattlePlayer[]) => ({ mode, over, players }) as Battle;

describe('matchResults', () => {
  it('co-op saved: 3 x zaps + 50 each, top zapper MVP', () => {
    const r = matchResults(fake('coop', 'complete', [pl('a', 'defender', 5), pl('b', 'defender', 9)]));
    expect(r.winner).toBe('castle');
    expect(r.players.map(p => p.coins)).toEqual([65, 77]);
    expect(r.players.map(p => p.mvp)).toEqual([false, true]);
  });
  it('co-op lost: 3 x zaps; ties go to the first', () => {
    const r = matchResults(fake('coop', 'overrun', [pl('a', 'defender', 4), pl('b', 'defender', 4)]));
    expect(r.winner).toBe('monsters');
    expect(r.players.map(p => p.coins)).toEqual([12, 12]);
    expect(r.players.map(p => p.mvp)).toEqual([true, false]);
    expect(matchResults(fake('coop', 'timeout', [pl('a', 'defender')])).winner).toBe('monsters');
  });
  it('versus: winners 30, others 10, + 3/zap + 10/break-in; MVP from the winning side', () => {
    const r = matchResults(fake('versus', 'attackersWin', [pl('d', 'defender', 20), pl('x', 'attacker', 0, 3, 2), pl('y', 'attacker', 0, 1, 9)]));
    expect(r.winner).toBe('attackers');
    expect(r.players.map(p => p.coins)).toEqual([10 + 60, 30 + 30, 30 + 10]);
    expect(r.players.map(p => p.mvp)).toEqual([false, true, false]);
    const r2 = matchResults(fake('versus', 'defendersWin', [pl('d', 'defender', 2), pl('e', 'defender', 7), pl('x', 'attacker', 0, 1)]));
    expect(r2.winner).toBe('defenders');
    expect(r2.players.map(p => p.coins)).toEqual([36, 51, 20]);
    expect(r2.players.map(p => p.mvp)).toEqual([false, true, false]);
  });
});

describe('MatchGuest', () => {
  const snap = (x: number, mx: number, mid = 1) => {
    const b = fake('coop', false, [pl('me', 'defender'), pl('o', 'defender')]) as Battle;
    b.players[0].pos = { x, y: 0 }; b.players[1].pos = { x, y: 0 };
    Object.assign(b, {
      monsters: [{ id: mid, kind: 'slime', pos: { x: mx, y: 0 }, hp: 1, next: -1 }], shots: [], items: [], poofs: [], puddles: [], webs: [],
      castle: { pos: { x: 0, y: 0 }, r: 10, gates: [] }, wave: 0, breakIns: 0, timeLeftSec: 100, bannerSec: 0,
    });
    return packSnapshot(b);
  };
  it('draws others 100 ms behind, interpolated', () => {
    const g = new MatchGuest('me');
    g.push(snap(0, 0), 1000);
    g.push(snap(10, 20), 1066);
    const v = g.view(1033 + 100);
    expect(v.players.find(p => p.id === 'o')!.pos.x).toBeCloseTo(5, 0);
    expect(v.monsters[0].pos.x).toBeCloseTo(10, 0);
    expect(v.players.find(p => p.id === 'me')!.pos.x).toBeCloseTo(10, 0);
  });
  it('snaps a player who jumped more than 30 m (respawn) instead of sliding them across the map', () => {
    const g = new MatchGuest('me');
    g.push(snap(0, 0), 1000);
    g.push(snap(200, 1), 1066);
    expect(g.view(1033 + 100).players.find(p => p.id === 'o')!.pos.x).toBe(200);
    g.push(snap(220, 2), 1132);
    expect(g.view(1099 + 100).players.find(p => p.id === 'o')!.pos.x).toBeCloseTo(210, 0);   // a normal move still slides
  });
  it('names the players from the lobby (snapshots carry no names)', () => {
    const g = new MatchGuest('me', { me: 'Lan', o: 'Minh' });
    g.push(snap(0, 0), 1000);
    g.push(snap(10, 20), 1066);
    expect(g.view(1033 + 100).players.map(p => p.name)).toEqual(['Lan', 'Minh']);
    expect(g.view(5000).players.map(p => p.name)).toEqual(['Lan', 'Minh']);
  });
  it('holds the latest when starved, and snaps in new monsters', () => {
    const g = new MatchGuest('me');
    g.push(snap(0, 0), 1000);
    g.push(snap(10, 20, 2), 1066);
    const v = g.view(5000);
    expect(v.players.find(p => p.id === 'o')!.pos.x).toBeCloseTo(10, 0);
    expect(v.monsters[0].id).toBe(2);
    expect(g.view(1050 + 100).monsters[0].pos.x).toBeCloseTo(20, 0);
  });
});

describe('matchSaveEffect', () => {
  it('counts a run, adds coins, fog, explored, and the sent place', () => {
    const place = { id: 'p1', name: 'Park', lat: 1, lon: 2 };
    const s = matchSaveEffect(defaultSave(), 'p1', 40, ['a'], 12, place);
    expect(s).toEqual({ ...applyRun(defaultSave(), 'p1', 40, ['a'], 12), places: [place] });
    expect(s.runs).toBe(1);
    expect(matchSaveEffect(defaultSave(), 'hanoi', 5, [], 1).places).toBeUndefined();
  });
});
