import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { damageShooter } from '../../../src/game/arsenal';
import { createFog } from '../../../src/game/fog';
import { dropPlayer, newParty, stepParty, type RaidParty } from '../../../src/game/raid/party';
import { startRun, stepRun } from '../../../src/game/run';
import { createSpatialIndex } from '../../../src/map/spatial';
import { memoryNetwork } from '../../../src/net/link';
import { RaidGuest } from '../../../src/net/raidMatch';
import { packRaid } from '../../../src/net/raidSnap';
import { waitForRound } from '../../../src/net/roundStart';
import { GuestSession, HostSession } from '../../../src/net/session';
import { RaidRun } from '../../../src/scenes/runRaid';

const map = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8')), DT = 1 / 30, CODE = 'HAVOC-7KQ';
const env: any = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const d = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const party = (n = 2, seed = 5) => { const p = newParty(env, seed, ['a', 'b', 'c', 'd'].slice(0, n).map(id => ({ id, name: id })), 1); for (const x of p.players) x.q.enemies!.graceSec = 0; return p; };
const step = (p: RaidParty, sec: number, who = p.players.map(x => x.id)) => { for (let i = 0; i < sec / DT; i++) stepParty(p, DT, env, Object.fromEntries(p.players.filter(x => who.includes(x.id)).map(x => [x.id, { pos: { ...x.pos }, heading: 0, speed: 0, fire: false, jump: x.jump }]))); };
const safe = (p: RaidParty) => { for (const x of p.players) x.q.enemies!.invulnSec = 1e6; };
const room = (place: any = { kind: 'city', id: 'x' }) => ({ code: CODE, place, mode: 'raid' as const, players: [{ id: 'h', name: 'An', role: 'defender' as const, host: true }], started: false });

describe('found in review', () => {
  it('help never turns up on top of you', () => {
    let calls = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = startRun(env, createFog(map), seed, 'raid'); const site = s.quest.raid!.sites[0].pos, seen = new Set<number>();
      for (let i = 0; i < 40 / DT; i++) {
        s.vehicle = { ...s.vehicle, pos: { x: site.x + 35, y: site.y }, speed: 0 }; const f = s.quest.enemies!, a = s.quest.arsenal!; f.invulnSec = 1; f.enemies = f.enemies.filter(e => e.post === undefined); a.monsters = a.monsters.filter(m => m.called);
        const e = f.enemies.find(x => x.site === 0)!; damageShooter(a, f, e, 0.01); s = stepRun(s, { throttle: 0, steer: 0, honk: false }, DT, env);
        for (const m of s.quest.arsenal!.monsters) if (m.called && !seen.has(m.id)) { seen.add(m.id); calls++; expect(d(m.pos, s.vehicle.pos)).toBeGreaterThan(24); }
      }
    }
    expect(calls).toBeGreaterThan(12);
  });
  it('a patrol keeps away from every player, not only the one it is after', () => {
    for (let seed = 1; seed <= 12; seed++) { const p = party(3, seed); safe(p); p.players.forEach((x, i) => { x.pos = { x: p.players[0].pos.x + i * 95, y: p.players[0].pos.y }; }); const seen = new Set<number>(); for (let i = 0; i < 61 / DT; i++) { step(p, DT); for (const m of p.street.monsters) if (m.patrol && !seen.has(m.id)) { seen.add(m.id); for (const x of p.players) expect(d(m.pos, x.pos)).toBeGreaterThan(55); } } }
  });
  it('knocked out or gone: nothing of yours is left hanging in the air', () => {
    for (const how of ['out', 'gone']) {
      const p = party(), a = p.players[1].q.arsenal!; safe(p);
      a.shots.push({ pos: { ...p.players[1].pos }, dir: { x: 1, y: 0 }, leftM: 50, power: 1, big: false, flownM: 0 }); a.poofs.push({ pos: { x: 0, y: 0 }, ttl: 0.5 }); a.bombList.push({ pos: { x: 0, y: 0 }, fuse: 1 }); a.missileList.push({ pos: { x: 0, y: 0 }, dir: { x: 1, y: 0 }, leftM: 9 });
      if (how === 'gone') dropPlayer(p, 'b'); else { a.hearts = 1; p.players[1].q.enemies!.invulnSec = 0; p.players[1].pos = { x: p.players[0].pos.x + 40, y: p.players[0].pos.y }; p.street.monsters.push({ id: 9, kind: 'slime', pos: { ...p.players[1].pos }, hp: 1, next: -1, awake: true, frozenSec: 0 }); step(p, DT); expect(p.players[1].outSec).toBeGreaterThan(0); }
      expect([a.shots, a.poofs, a.bombList, a.missileList].map(x => x.length), how).toEqual([0, 0, 0, 0]);
    }
  });
  it('someone who left while the host was still loading is not waited for, nor counted', () => {
    const net = memoryNetwork(), host = new HostSession(net.host(CODE)!, room()), guest = new GuestSession(net.join(CODE), 'Bo', 'g'), start = host.start(5, 1); guest.leave();
    const H = new RaidRun(env, createFog(map), { role: 'host', me: 'h', session: host, start, names: {} }); H.step(DT, { throttle: 0, steer: 0, honk: false }, 0); H.step(DT, { throttle: 0, steer: 0, honk: false }, 40);
    expect(H.waiting).toBe(false); expect(H.mates).toEqual([]);
  });
  it('joining an Anywhere raid again gets the whole map, however late the lobby listens', () => {
    const net = memoryNetwork(), host = new HostSession(net.host(CODE)!, room({ kind: 'place', place: { id: 'p', name: 'P', lat: 0, lon: 0 } })), first = new GuestSession(net.join(CODE), 'Bo', 'g'); host.start(5, 1);
    const big = { ...map, roads: map.roads.slice(0, 200) }; host.shareMap(JSON.stringify(big)); (first as any).link.close();
    const again = new GuestSession(net.join(CODE), 'Bo', 'g'); let got: any = null; waitForRound(again, { progress: () => {}, ready: (_s, m) => { got = m; }, fail: () => {} });
    expect(got?.roads).toHaveLength(200);
  });
  it('guests see what lies near them, not only the newest things', () => {
    const p = party(); p.street.items = [{ id: 1, kind: 'repair', pos: { ...p.players[1].pos } }, ...Array.from({ length: 150 }, (_, i) => ({ id: i + 2, kind: 'bombs' as const, pos: { x: p.players[0].pos.x + 300 + i, y: 0 } }))];
    expect(packRaid(p, []).items.some(i => i.id === 1)).toBe(true);
  });
  it('the last outpost’s giant is announced if you are there to see it, and does not land on you', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const p = party(2, seed); safe(p); p.players[0].pos = { ...p.raid.sites[2].pos }; step(p, 0.1); for (const x of p.players) x.q.enemies!.fx.length = 0; p.field.fx.length = 0;
      p.field.enemies = p.field.enemies.filter(e => e.site !== 0 && e.site !== 1); step(p, DT * 2); const g = p.field.enemies.find(e => e.giant)!; expect(d(g.pos, p.players[0].pos)).toBeGreaterThan(20); expect(p.field.fx.some(e => e.k === 'bigIn')).toBe(true);
    }
  });
  it('a dropped connection costs nothing: same vehicle, same place, a moment of safety', () => {
    const p = party(); p.players[1].q.arsenal!.tier = 3; const was = { ...p.players[1].pos }; dropPlayer(p, 'b'); step(p, 1, ['a']); step(p, DT);
    const x = p.players[1]; expect([x.gone, x.outSec, x.q.arsenal!.tier]).toEqual([false, 0, 3]); expect(x.jump).toBe(1); expect(x.q.enemies!.invulnSec).toBeGreaterThan(2); expect(d(x.pos, was)).toBeLessThan(1);
  });
  it('what happened long ago is not replayed when a hidden tab wakes up', () => {
    const p = party(), g = new RaidGuest('a'); for (let i = 0; i < 600; i++) g.push(packRaid(p, [['', { k: 'boom', pos: { x: 0, y: 0 } }]]), i * 66); expect(g.takeFx(600 * 66 + 200).length).toBeLessThan(25);
  });
  it('each player gets their own discs, and an outpost finished by a dash counts', () => {
    const p = party(); safe(p); p.players[1].pos = { ...p.raid.sites[1].pos }; p.street.items.push({ id: 900, kind: 'emp', pos: { ...p.players[0].pos, x: p.players[0].pos.x + 30 } }); p.players[1].q.arsenal!.skillIn = 0; step(p, DT * 2);
    expect(p.street.items.some(i => ['emp', 'deflect', 'decoy'].includes(i.kind) && d(i.pos, p.players[1].pos) < 150)).toBe(true);
    const q = party(); safe(q); const e = q.field.enemies.find(x => x.site === 0)!; e.hp = 1; q.players[1].pos = { x: e.pos.x + 2, y: e.pos.y };
    stepParty(q, DT, env, { b: { pos: q.players[1].pos, heading: 0, speed: 45, fire: false, jump: 0, dash: true } }); expect(q.players[1].outposts).toBe(1);
  });
  it('the host gets its code back when it is lost mid-raid', async () => {
    const net = memoryNetwork(), hub = net.host(CODE)!, host = new HostSession(hub, room()); new GuestSession(net.join(CODE), 'Bo', 'g'); const start = host.start(5, 1); let asked = 0;
    new RaidRun(env, createFog(map), { role: 'host', me: 'h', session: host, start, names: {}, rehost: async () => { asked++; return null; } }); (host as any).hubLostSig.emit(); await new Promise(r => setTimeout(r, 20)); expect(asked).toBeGreaterThan(0);
  });
});
