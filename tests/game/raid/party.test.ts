import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PARTY, dropPlayer, newParty, partyResults, stepParty, type PartyInput, type RaidParty } from '../../../src/game/raid/party';
import { createSpatialIndex } from '../../../src/map/spatial';

const map = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const env: any = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const DT = 1 / 30, d = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const names = [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bo' }, { id: 'c', name: 'Chi' }];
const fresh = (n = 2, seed = 5) => { const p = newParty(env, seed, names.slice(0, n), 1); for (const x of p.players) x.q.enemies!.graceSec = 0; return p; };
const at = (p: RaidParty, i: number, o: Partial<PartyInput> = {}): PartyInput => ({ pos: { ...p.players[i].pos }, heading: 0, speed: 0, fire: false, jump: p.players[i].jump, ...o });
/** Steps on; `inp` gives each player's input. */
const run = (p: RaidParty, sec: number, inp: (i: number) => Partial<PartyInput> = () => ({}), safe = true) => {
  for (let k = 0; k < sec / DT && !p.over; k++) { if (safe) for (const x of p.players) x.q.enemies!.invulnSec = 1; stepParty(p, DT, env, Object.fromEntries(p.players.map((x, i) => [x.id, at(p, i, inp(i))]))); }
};
const ars = (p: RaidParty, i: number) => p.players[i].q.arsenal!;
const fell = (p: RaidParty, i: number) => { p.field.enemies = p.field.enemies.filter(e => e.site !== i); run(p, DT); };
const bolt = (pos: any) => ({ kind: 'bolt' as const, pos: { ...pos }, vel: { x: 1, y: 0 }, r: 2, leftM: 10, flownM: 0 });

describe('a raid with friends', () => {
  it('everyone starts together, each with their own vehicle and items', () => {
    const p = fresh(3);
    expect(p.players.map(x => x.name)).toEqual(['An', 'Bo', 'Chi']);
    for (const x of p.players) { expect(d(x.pos, p.players[0].pos)).toBeLessThan(40); expect(x.q.arsenal!.missiles).toBe(6); }
    expect(d(p.players[0].pos, p.players[1].pos)).toBeGreaterThan(11);
    expect(p.field.enemies.find(e => e.site === 0)!.hp).toBe(120);
  });
  it('a hit costs only the one it hit', () => {
    const p = fresh(); p.field.bullets.push(bolt(p.players[1].pos)); run(p, DT, () => ({}), false);
    expect(ars(p, 0).hearts).toBe(3); expect(ars(p, 1).hearts).toBe(2);
  });
  it('goes for whoever is nearest, and nobody shoots a friend', () => {
    const p = fresh(), s = p.raid.sites[0].pos, o = p.field.enemies.find(e => e.site === 0)!; o.cd = 0;
    p.players[0].pos = { x: s.x + 40, y: s.y }; p.players[1].pos = { x: s.x - 20, y: s.y };
    run(p, DT); expect(p.field.melons).toHaveLength(1); expect(d(p.field.melons[0].to, p.players[1].pos)).toBeLessThan(2);
    const q = fresh(); q.players[1].pos = { x: q.players[0].pos.x + 10, y: q.players[0].pos.y }; run(q, 2, i => ({ fire: i === 0 }), false); expect(ars(q, 1).hearts).toBe(3);
  });
  it('monsters move once a step however many are playing, and both can shoot them', () => {
    const speed = (n: number) => { const p = fresh(n); const from = { x: p.players[0].pos.x + 30, y: p.players[0].pos.y }; for (const x of p.players) x.pos = { ...p.players[0].pos }; p.street.monsters.push({ id: 900, kind: 'bat', pos: { ...from }, hp: 1, next: -1, awake: true, frozenSec: 0 }); run(p, 1); return d(p.street.monsters.find(m => m.id === 900)!.pos, from); };
    expect(speed(1)).toBeGreaterThan(1); expect(speed(3)).toBeCloseTo(speed(1), 5);
    const p = fresh(); p.players[1].pos = { ...p.players[0].pos }; const y = p.players[0].pos;
    p.street.monsters.push({ id: 901, kind: 'zombie', pos: { x: y.x + 14, y: y.y }, hp: 1, next: -1, awake: true, frozenSec: 9 });
    run(p, 0.6, i => ({ fire: i === 1 })); expect(p.street.monsters.some(m => m.id === 901)).toBe(false); expect([ars(p, 0).kills, ars(p, 1).kills]).toEqual([0, 1]);
  });
  it('a pickup goes to whoever drives over it, once', () => {
    const p = fresh(); p.players[1].pos = { x: p.players[0].pos.x + 200, y: p.players[0].pos.y }; p.street.items.push({ id: 700, kind: 'bombs', pos: { ...p.players[1].pos } }); run(p, DT * 2);
    expect([ars(p, 0).bombs, ars(p, 1).bombs]).toEqual([0, 3]); expect(p.street.items.some(i => i.id === 700)).toBe(false);
  });
  it('an outpost gives everyone the next vehicle, and counts for who shot it', () => {
    const p = fresh(); const e = p.field.enemies.find(x => x.site === 0)!; e.hp = 1; p.players[1].pos = { x: e.pos.x - 15, y: e.pos.y };
    ars(p, 1).shots.push({ pos: { x: e.pos.x - 6, y: e.pos.y }, dir: { x: 1, y: 0 }, leftM: 20, power: 3, big: false, flownM: 0 }); run(p, 0.2);
    expect([ars(p, 0).tier, ars(p, 1).tier]).toEqual([1, 1]); expect(p.players.map(x => x.outposts)).toEqual([0, 1]);
  });
  it('knocked out: 8 s, then beside a teammate one vehicle below the best; stale positions are ignored', () => {
    const p = fresh(); fell(p, 0); fell(p, 1); ars(p, 1).tier = 0; ars(p, 1).hearts = 1; const far = { ...p.players[1].pos }; p.players[0].pos = { ...p.raid.sites[2].pos }; for (const x of p.players) x.q.enemies!.invulnSec = 0;
    p.field.bullets.push(bolt(p.players[1].pos)); run(p, DT, () => ({}), false);
    expect(p.players[1].outSec).toBeGreaterThan(7); expect(p.over).toBe(false);
    run(p, PARTY.outSec - 1); expect(p.players[1].outSec).toBeGreaterThan(0); run(p, 1.2);
    expect(p.players[1].outSec).toBe(0); expect(ars(p, 1).tier).toBe(1); expect(ars(p, 1).hearts).toBe(4); expect(d(p.players[1].pos, p.players[0].pos)).toBeLessThan(60);
    stepParty(p, DT, env, { b: { pos: far, heading: 0, speed: 0, fire: false, jump: 0 } }); expect(d(p.players[1].pos, p.players[0].pos)).toBeLessThan(60);
  });
  it('lost only when all are out at once', () => {
    const p = fresh(); for (const i of [0, 1]) ars(p, i).hearts = 1;
    p.players[1].pos = { x: p.players[0].pos.x + 60, y: p.players[0].pos.y };
    p.field.bullets.push(bolt(p.players[0].pos)); run(p, DT, () => ({}), false); expect(p.over).toBe(false);
    p.field.bullets.push(bolt(p.players[1].pos)); run(p, DT, () => ({}), false); expect(p.over).toBe('defeated');
  });
  it('someone leaves: the raid goes on, and they can come back', () => {
    const p = fresh(); dropPlayer(p, 'b'); run(p, 1, () => ({})); expect(p.over).toBe(false);
    const q = fresh(); dropPlayer(q, 'b'); for (let i = 0; i < 30; i++) stepParty(q, DT, env, { a: at(q, 0) }); expect(q.players[1].gone).toBe(true);
    stepParty(q, DT, env, { a: at(q, 0), b: at(q, 1) }); expect(q.players[1].gone).toBe(false); expect(q.players[1].outSec).toBe(0);
  });
  it('the core’s beam and shells reach everyone in the way', () => {
    const p = fresh(); for (let i = 0; i < 3; i++) fell(p, i); p.field.enemies = p.field.enemies.filter(e => !e.tower); run(p, DT * 2);
    const e = p.field.enemies.find(x => x.kind === 'hq')!; p.players[0].pos = { x: e.pos.x + 30, y: e.pos.y }; p.players[1].pos = { x: e.pos.x + 34, y: e.pos.y };
    e.boss!.marks = p.players.map(x => ({ to: { ...x.pos }, leftSec: 0.01, ofSec: 1, r: 1 })); e.boss!.calmSec = 9;
    const was = [ars(p, 0).hearts, ars(p, 1).hearts]; for (const x of p.players) x.q.enemies!.invulnSec = 0; run(p, DT, () => ({}), false);
    expect([ars(p, 0).hearts, ars(p, 1).hearts]).toEqual(was.map(h => h - 1));
  });
  it('blowing up the core wins for all: coins, and an MVP', () => {
    const p = fresh(); for (let i = 0; i < 3; i++) fell(p, i); ars(p, 1).kills = 7; p.players[1].outposts = 1;
    p.field.enemies = p.field.enemies.filter(e => e.kind !== 'hq' && !e.tower); run(p, DT);
    expect(p.over).toBe('complete'); const r = partyResults(p);
    expect(r).toMatchObject({ won: true, outposts: 3, of: 3 }); expect(r.players.map(x => x.coins)).toEqual([105, 119]); expect(r.players.map(x => x.mvp)).toEqual([false, true]);
  });
  it('a dash and a skill work for each player on their own', () => {
    const p = fresh(); run(p, DT, i => ({ dash: i === 1 })); expect(p.players[0].q.abilities!.dashCd).toBe(0); expect(p.players[1].q.abilities!.dashCd).toBeGreaterThan(4);
  });
});
