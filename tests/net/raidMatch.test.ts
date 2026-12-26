import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { craftOf, setTier, spent, tierDef } from '../../src/game/arsenal';
import { createFog } from '../../src/game/fog';
import { newParty, stepParty } from '../../src/game/raid/party';
import { addEnemy } from '../../src/game/enemies';
import { createSpatialIndex } from '../../src/map/spatial';
import { memoryNetwork } from '../../src/net/link';
import { lobbyJoin, canStart } from '../../src/net/lobby';
import { MAX_MSG_BYTES, wireBytes, type LobbyState } from '../../src/net/protocol';
import { packed, RaidGuest } from '../../src/net/raidMatch';
import { fxFor, packRaid, unpackRaid } from '../../src/net/raidSnap';
import { GuestSession, HostSession } from '../../src/net/session';
import { RaidRun } from '../../src/scenes/runRaid';

const map = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const env: any = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const DT = 1 / 30, idle = { throttle: 0, steer: 0, honk: false }, CODE = 'HAVOC-7KQ';
const d = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const lobby = (): LobbyState => ({ code: CODE, place: { kind: 'city', id: 'x' }, mode: 'raid', players: [{ id: 'h', name: 'An', role: 'defender', host: true }], started: false });
const later = () => performance.now() + 500;

function game(level = 1) {
  const net = memoryNetwork(), host = new HostSession(net.host(CODE)!, lobby()), guest = new GuestSession(net.join(CODE), 'Bo', 'g');
  const start = host.start(5, level), names = { h: 'An', g: 'Bo' };
  const H = new RaidRun(env, createFog(map), { role: 'host', me: 'h', session: host, start, names });
  const G = new RaidRun(env, createFog(map), { role: 'guest', me: 'g', session: guest, start, names, rejoin: async () => net.join(CODE) });
  const party = (H as any).host.run.party as ReturnType<typeof newParty>;
  const run = (sec: number, h: object = {}, g: object = {}) => { for (let i = 0; i < sec / DT; i++) { for (const x of party.players) { x.q.enemies!.graceSec = 0; x.q.enemies!.invulnSec = Math.max(x.q.enemies!.invulnSec, 0.2); } G.step(DT, { ...idle, ...g }, later()); H.step(DT, { ...idle, ...h }, later()); } };
  return { net, host, guest, H, G, party, run };
}

describe('Destroy the HQ over the network', () => {
  it('the lobby takes four, all on one side, and starts with two', () => {
    let s = lobby(); expect(canStart(s)).toBe(false);
    for (const id of ['a', 'b', 'c']) s = lobbyJoin(s, id, id) as LobbyState;
    expect(s.players.map(p => p.role)).toEqual(Array(4).fill('defender')); expect(canStart(s)).toBe(true); expect(lobbyJoin(s, 'd', 'd')).toEqual({ reject: 'full' });
  });
  it('both see the same raid, and each other', () => {
    const { H, G, run, party } = game(3);
    expect(G.state.quest.raid!.sites.map(s => s.pos)).toEqual(party.raid.sites.map(s => s.pos)); expect(party.raid.level).toBe(3);
    run(2, {}, { throttle: 1 });
    expect(H.waiting).toBe(false); expect(G.waiting).toBe(false); expect(H.mates.map(m => m.name)).toEqual(['Bo']); expect(G.mates.map(m => m.name)).toEqual(['An']);
    expect(d(H.mates[0].pos, G.state.vehicle.pos)).toBeLessThan(6); expect(d(G.state.vehicle.pos, party.players[1].pos)).toBeLessThan(3);
    expect(G.state.quest.arsenal!.missiles).toBe(6); expect(G.state.quest.enemies!.enemies.filter(e => e.site !== undefined)).toHaveLength(4);
  });
  it('a guest’s shots, dash, missile and skill reach the host; each press counts once', () => {
    const { G, run, party } = game(); run(0.5); party.players[1].q.abilities!.uses = 3; party.players[1].q.abilities!.skill = 'decoy';
    run(DT, {}, { dash: true, special: true, ability: true }); expect(G.state.quest.abilities!.dashSec).toBeGreaterThan(0); run(0.4, {}, { honk: true });
    const a = party.players[1].q; expect(a.abilities!.dashCd).toBeGreaterThan(0); expect(a.arsenal!.missiles).toBe(5); expect(a.abilities!.uses).toBe(2); expect(a.arsenal!.shots.length + a.arsenal!.fireCd).toBeGreaterThan(0);
    expect(G.state.quest.arsenal!.missiles).toBe(5);
  });
  it('knocked out and back: the guest’s vehicle goes where the raid puts it', () => {
    const { G, run, party } = game(); run(0.5); const p = party.players[1]; party.players[0].pos = { ...party.raid.sites[0].pos };
    p.q.arsenal!.hearts = 1; p.q.enemies!.invulnSec = 0; party.field.bullets.push({ kind: 'bolt', pos: { ...p.pos }, vel: { x: 1, y: 0 }, r: 2, leftM: 9, flownM: 0 });
    stepParty(party, DT, env, {}); expect(p.outSec).toBeGreaterThan(0); run(0.3); expect(G.self.outSec).toBeGreaterThan(6); run(9, {}, { throttle: 1 }); expect(G.self.outSec).toBe(0);
    expect(d(G.state.vehicle.pos, p.pos)).toBeLessThan(6);
  });
  it('someone whose connection drops gets back in', async () => {
    const { G, H, guest, run, party } = game(); run(0.5);
    (guest as any).link.close(); expect(party.players[1].gone).toBe(true); expect(G.lost).toBe(true); expect(H.ended).toBeNull();
    await new Promise(r => setTimeout(r, 20)); run(2); expect(G.ended).toBeNull(); expect(G.lost).toBe(false); expect(party.players[1].gone).toBe(false); expect(G.self.outSec).toBe(0);
  });
  it('winning ends it for both, with the same results', () => {
    const { G, H, run, party } = game(); run(0.3); party.field.enemies = party.field.enemies.filter(e => e.site === undefined); run(0.1); party.field.enemies = []; run(0.5);
    for (const x of [G, H]) { expect(x.ended?.kind).toBe('results'); expect(x.state.quest.over).toBe('complete'); }
    expect((G.ended as any).results).toEqual((H.ended as any).results);
  });
  it('the host leaving ends it for the guest', () => { const { G, H, run } = game(); run(0.3); H.leave(); G.step(DT, idle, later()); expect(G.ended).toEqual({ kind: 'hostLeft' }); });
});

describe('a raid snapshot', () => {
  const busy = () => {
    const p = newParty(env, 5, ['a', 'b', 'c', 'd'].map(id => ({ id, name: `Người chơi ${id}` })), 9);
    for (let i = 0; i < 4; i++) { p.players.forEach((x, k) => { x.pos = { x: p.raid.sites[i].pos.x + k * 10, y: p.raid.sites[i].pos.y }; x.q.enemies!.graceSec = 0; }); stepParty(p, DT, env, {}); }
    p.players.forEach((x, i) => { x.pos = { ...p.raid.sites[i].pos }; x.q.arsenal!.shots = Array.from({ length: 30 }, (_, k) => ({ pos: { x: k + 0.123, y: 200.456 }, dir: { x: 0.7071, y: 0.7071 }, leftM: 33.33, power: 3, big: true, flownM: 1 })); });
    for (const e of p.field.enemies) { e.idle = undefined; e.aim = { dir: 1.23456, leftSec: 0.5 }; e.zap = { a: { x: 1.234, y: 2 }, b: { x: 3, y: 4 }, warnSec: 1, beamSec: 1 }; }
    for (let i = 0; i < 90; i++) p.field.bullets.push({ kind: 'pellet', pos: { x: 100.123 + i, y: 1 }, vel: { x: 12.345, y: 13.579 }, r: 1, leftM: 40.5, flownM: 0 });
    for (let i = 0; i < 24; i++) p.field.mines.push({ id: i, pos: { ...p.raid.sites[i % 4].pos }, armSec: 0, leftSec: 9 } as any);
    const core = p.field.enemies.find(e => e.kind === 'hq')!; core.boss!.marks = Array.from({ length: 12 }, (_, i) => ({ to: { x: i * 10.1234, y: 5 }, leftSec: 1, ofSec: 1.5, r: 4 }));
    return p;
  };
  it('fits one message in the thick of it, with four players and four outposts awake', () => {
    const p = busy(), fx = Array.from({ length: 80 }, (_, i): any => ['a', { k: 'shoot', pos: { x: i * 1.2345, y: 2 }, dir: 1.23456 }]), s = packed(p, fx);
    expect(p.field.enemies.length).toBeGreaterThan(25); expect(wireBytes({ t: 'raidSnap', s })).toBeLessThan(MAX_MSG_BYTES);
    expect(s.players).toHaveLength(4); expect(s.enemies.filter(e => e.site !== undefined)).toHaveLength(4); expect(s.enemies.length).toBeGreaterThan(12);
  });
  it('comes back as it was', () => {
    const p = newParty(env, 5, [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bo' }], 1), e = addEnemy(p.field, 'zapper', { ...p.players[0].pos }); e.hp = 3; e.zap = { a: { x: 1, y: 2 }, b: { x: 3, y: 4 }, warnSec: 0.5, beamSec: 0.8 };
    p.players[1].q.arsenal!.tier = 2; p.street.monsters.push({ id: 9, kind: 'mole', pos: { ...p.players[0].pos }, hp: 2, next: 4, awake: true, frozenSec: 0, dig: { state: 'rise', sec: 0.4 } });
    const v = unpackRaid(JSON.parse(JSON.stringify(packRaid(p, []))));
    expect(v.field.enemies.find(x => x.id === e.id)).toMatchObject({ kind: 'zapper', hp: 3, zap: { warnSec: 0.5 } }); expect(v.field.enemies.find(x => x.kind === 'hq')).toMatchObject({ idle: true, locked: true, boss: { phase: 1 } });
    expect(v.monsters[0]).toMatchObject({ kind: 'mole', dig: { state: 'rise' }, awake: true }); expect(v.players[1]).toMatchObject({ tier: 2, name: 'Bo', hearts: 3, gone: false });
  });
  it('shows things a moment ago, sliding between snapshots, and shots flying on', () => {
    const p = newParty(env, 5, [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bo' }], 1), g = new RaidGuest('a'), x0 = p.players[1].pos.x;
    p.field.bullets.push({ kind: 'bolt', pos: { x: 0, y: 0 }, vel: { x: 30, y: 0 }, r: 1, leftM: 40, flownM: 0 }); g.push(packRaid(p, [['', { k: 'boom', pos: { x: 0, y: 0 } }]]), 1000); p.players[1].pos.x += 4; g.push(packRaid(p, []), 1100);
    const v = g.view(1150); expect(v.players[1].pos.x - x0).toBeCloseTo(2, 0); expect(v.field.bullets[0].pos.x).toBeCloseTo(1.5, 1);
    expect(g.takeFx(1050)).toHaveLength(0); expect(g.takeFx(1101)).toHaveLength(1); expect(g.takeFx(1200)).toHaveLength(0);
  });
  it('the outposts and the headquarters never disagree while it catches up', () => {
    const p = newParty(env, 5, [{ id: 'a', name: 'An' }], 1), g = new RaidGuest('a'); g.push(packRaid(p, []), 1000); p.raid.sites.forEach(s => { s.down = true; }); p.raid.hq.open = true; g.push(packRaid(p, []), 1100);
    expect(g.view(1101)).toMatchObject({ open: true, down: [1, 1, 1] });
  });
  it('hurts and pick-ups are only yours; booms are everybody’s', () => {
    const at = { x: 0, y: 0 }, all: any = [['a', { k: 'hurt', pos: at }], ['b', { k: 'hurt', pos: at }], ['b', { k: 'boom', pos: at }], ['a', { k: 'dash', pos: at, dir: 0 }], ['b', { k: 'dash', pos: at, dir: 0 }]];
    expect(fxFor('a', all).map(e => e.k)).toEqual(['hurt', 'boom', 'dash']);
  });
  it('everyone sees each other’s laser, drones, lightning and black hole', () => {
    const { H, G, run, party } = game(), a = party.players[0].q.arsenal!, at = (r: RaidRun) => r.state.quest.arsenal!;
    run(0.3); a.power = { kind: 'laser', sec: 9, cd: 0 }; run(0.5, { honk: true }); expect(a.beam).toBeGreaterThan(0); expect(G.mates[0].own.beam).toBeGreaterThan(0); expect(G.mates[0].own.power!.kind).toBe('laser'); expect(at(G).beam).toBe(0); expect(at(G).power).toBeNull();
    a.holes = 1; const me = party.players[0].pos; for (const y of [0, 5]) { const e = addEnemy(party.field, 'turret', { ...me }); e.hp = 99; e.cd = 99; e.pos.y += y; } run(0.4); expect(at(G).holeList).toHaveLength(1); expect(at(H).holeList).toHaveLength(1);
    const fx = fxFor('g', [['h', { k: 'arc', pos: { x: 0, y: 0 }, pts: [{ x: 0, y: 0 }], hit: true }]]); expect(fx).toHaveLength(1);
  });
  it('knocked out: the weapon is gone with you', () => {
    const { run, party } = game(), x = party.players[0], a = x.q.arsenal!; run(0.2); a.power = { kind: 'drones', sec: 9, cd: 0 }; a.hearts = 1; a.tier = 0;
    party.street.monsters.push({ id: 9999, kind: 'slime', pos: { ...x.pos }, hp: 9, next: -1, awake: true, frozenSec: 0 }); x.q.enemies!.invulnSec = 0; stepParty(party, DT, env, { h: { pos: x.pos, heading: 0, speed: 0, fire: false, jump: x.jump } });
    expect(x.outSec).toBeGreaterThan(0); expect(a.power).toBeNull(); expect(a.beam).toBe(0);
  });
  it('a guest flies the jet, the UFO and the Starfighter as the host sees them', () => {
    const { H, G, run, party } = game(), a = party.players[1].q.arsenal!; run(0.3);
    a.air.sec = 9; a.air.craft = 'jet'; run(1.2); expect(craftOf(G.state.quest.arsenal!)).toBe('jet'); expect(craftOf(H.mates[0].own)).toBe('jet'); expect(G.state.vehicle.speed).toBeGreaterThan(10); expect(d(H.mates[0].pos, G.state.vehicle.pos)).toBeLessThan(6);
    a.air.craft = 'ufo'; const e = addEnemy(party.field, 'turret', { ...party.players[1].pos }); e.hp = 40; run(0.4); expect(G.state.quest.arsenal!.grab).not.toBeNull(); expect(H.mates[0].own.grab).not.toBeNull();
    a.air.sec = 0; setTier(a, 4, true); run(0.4); expect(craftOf(G.state.quest.arsenal!)).toBe('star'); expect(craftOf(H.mates[0].own)).toBe('star');
  });
  it('a guest’s Hoverbike, Mech and Hover tank, with its plasma balls, look the same to both', () => {
    const { H, G, run, party } = game(), a = party.players[1].q.arsenal!; run(0.3);
    for (const [tier, name] of [[1, 'Hoverbike'], [2, 'Mech'], [3, 'Hover tank']] as const) { setTier(a, tier, true); run(0.4); for (const own of [G.state.quest.arsenal!, H.mates[0].own]) expect(tierDef(own).name).toBe(name); }
    a.swapped = 77; run(0.4); expect(spent(G.state.quest.arsenal!, { id: 77, kind: 'swap', pos: { x: 0, y: 0 } })).toBe(true); expect(spent(H.state.quest.arsenal!, { id: 78, kind: 'repair', pos: { x: 0, y: 0 } })).toBe(false);
    run(0.4, {}, { honk: true }); expect(G.state.quest.arsenal!.shots.some(x => x.ball)).toBe(true); expect(H.state.quest.arsenal!.shots.some(x => x.ball)).toBe(true);
  });
});
