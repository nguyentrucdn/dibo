import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { RAID } from '../../../src/game/raid/raid';
import { BIG, bodyR } from '../../../src/game/bosses';
import { damageShooter } from '../../../src/game/arsenal';
import { QUESTS } from '../../../src/game/quests';
import { createFog } from '../../../src/game/fog';
import { goalArrows, startRun, stepRun, type RunState } from '../../../src/game/run';
import { createSpatialIndex } from '../../../src/map/spatial';

const map = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const env: any = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const idle = { throttle: 0, steer: 0, honk: false };
const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const DT = 1 / 30;
const fresh = (seed = 5) => { const s = startRun(env, createFog(map), seed, 'raid'); s.quest.enemies!.graceSec = 0; return s; };
/** Runs on without anything hurting you (unless `hurt`). */
function run(s: RunState, sec: number, each?: () => void, hurt = false) {
  for (let i = 0; i < sec / DT && !s.quest.over; i++) { if (!hurt) s.quest.enemies!.invulnSec = 1; each?.(); s = stepRun(s, idle, DT, env); }
  return s;
}
const at = (s: RunState, p: { x: number; y: number }, m = 0) => { s.vehicle = { ...s.vehicle, pos: { x: p.x + m, y: p.y }, speed: 0 }; };
const outpost = (s: RunState, i: number) => s.quest.enemies!.enemies.find(e => e.site === i)!;
const hq = (s: RunState) => s.quest.enemies!.enemies.find(e => e.kind === 'hq')!;
const towers = (s: RunState) => s.quest.enemies!.enemies.filter(e => e.tower);
/** Outpost `i` falls (you're far away). */
const fell = (s: RunState, i: number) => { const f = s.quest.enemies!; f.enemies = f.enemies.filter(e => e.site !== i); return run(s, DT); };
const fellAll = (s: RunState) => { for (let i = 0; i < 3; i++) s = fell(s, i); return s; };
const hit = (s: RunState, e: any, n: number) => damageShooter(s.quest.arsenal!, s.quest.enemies!, e, n);

describe('Destroy the HQ: the start', () => {
  it('three outposts of 60 health, and the HQ with four towers under its dome', () => {
    const s = fresh(), q = s.quest;
    expect(q.arsenal!.tier).toBe(0);
    for (let i = 0; i < 3; i++) { expect(outpost(s, i).hp).toBe(60); expect(outpost(s, i).maxHp).toBe(60); }
    expect(hq(s)).toMatchObject({ idle: true, locked: true, hp: 360 });
    expect(q.arsenal!.missiles).toBe(6);
    expect(towers(s).map(t => [t.kind, t.hp, t.idle, t.locked])).toEqual([['turret', 40, true, true], ['sniper', 40, true, true], ['turret', 40, true, true], ['zapper', 40, true, true]]);
    expect(QUESTS.raid.hud(q).task).toBe('Outposts 0/3');
    expect(q.abilities!.uses).toBe(0);
  });
  it('arrows to every outpost, then to the HQ only', () => {
    let s = fresh();
    expect(goalArrows(s).map(a => a.role)).toEqual(['outpost', 'outpost', 'outpost']);
    s = fell(s, 1); expect(goalArrows(s)).toHaveLength(2);
    s = fell(fell(s, 0), 2); expect(goalArrows(s).map(a => a.role)).toEqual(['hq']);
  });
});

describe('Destroy the HQ: an outpost', () => {
  it('has two machines and three monsters, asleep until you are near, and a repair a little way off', () => {
    let s = fresh(); const p = s.quest.raid!.sites[0].pos;
    expect(s.quest.enemies!.enemies.some(e => e.post !== undefined)).toBe(false);
    at(s, p, 100); s = run(s, DT);
    const guards = s.quest.enemies!.enemies.filter(e => e.post === 0), monsters = s.quest.arsenal!.monsters.filter(m => m.post === 0);
    expect(guards).toHaveLength(2); expect(monsters).toHaveLength(3); expect(s.quest.arsenal!.items.filter(i => i.kind === 'repair' && d(i.pos, p) >= 60)).toHaveLength(1);
    for (const e of guards) expect(!!e.idle).toBe(d(e.pos, s.vehicle.pos) > RAID.wakeM);
    at(s, p, 5); s = run(s, 0.1);
    expect(guards.every(e => !e.idle)).toBe(true);
  });
  it('the later you come to it, the more guards', () => {
    let s = fell(fell(fresh(), 0), 1); at(s, s.quest.raid!.sites[2].pos, 100); s = run(s, DT);
    expect(s.quest.enemies!.enemies.filter(e => e.post === 2 && !e.giant)).toHaveLength(4); expect(s.quest.arsenal!.monsters.filter(m => m.post === 2)).toHaveLength(5);
  });
  it('calls a monster every 8 s while you attack it, two at most at the first, and none once you stop', () => {
    let s = fresh(); const p = s.quest.raid!.sites[0].pos, called = () => s.quest.arsenal!.monsters.filter(m => m.called).length;
    at(s, p, 30); s = run(s, 6, () => at(s, p, 30)); expect(called()).toBe(0);
    let most = 0;
    s = run(s, 60, () => { at(s, p, 30); s.quest.arsenal!.boosts.armour = 5; const e = outpost(s, 0); hit(s, e, 0.01); most = Math.max(most, called()); });
    expect(most).toBeGreaterThan(1); expect(most).toBeLessThanOrEqual(RAID.calledMost[0]);
    s.quest.arsenal!.monsters = []; s = run(s, 30, () => at(s, p, 30)); expect(called()).toBeLessThanOrEqual(1);
  });
  it('its guards let you go 120 m away, and are home again when you come back', () => {
    let s = fresh(); const site = s.quest.raid!.sites[0], p = site.pos;
    at(s, p, 20); s = run(s, 3, () => at(s, p, 20));
    at(s, p, RAID.leashM + 1); s = run(s, 0.1);
    const mine = () => [...s.quest.enemies!.enemies.filter(e => e.post === 0), ...s.quest.arsenal!.monsters.filter(m => m.post === 0 && !m.hop)];
    expect(mine().length).toBeGreaterThan(0); expect(mine().every(e => e.idle)).toBe(true);
    const was = mine().map(e => ({ ...e.pos })); at(s, p, 118 + 15); s = run(s, 1, () => at(s, p, 133));
    mine().forEach((e, i) => expect(d(e.pos, was[i]) < 0.01 || d(e.pos, e.home!) < 0.01).toBe(true));
    at(s, p, 400); s = run(s, 0.5, () => at(s, p, 400));
    for (const e of mine()) expect(d(e.pos, e.home!)).toBeLessThan(0.01);
  });
  it('falling: the next vehicle, full hearts, two items, and the alert goes up', () => {
    let s = fresh(); const a = () => s.quest.arsenal!;
    at(s, s.quest.raid!.sites[0].pos, 30); s = run(s, DT); a().hearts = 1; s = fell(s, 0);
    expect(a().tier).toBe(1); expect(a().hearts).toBe(4); expect(s.quest.raid!.alert).toBe(1); expect(a().items.filter(i => d(i.pos, s.quest.raid!.sites[0].pos) < 45).length).toBeGreaterThanOrEqual(2);
    expect(QUESTS.raid.hud(s.quest).task).toBe('Outposts 1/3');
    s = fell(fell(s, 1), 2); expect(a().tier).toBe(3);
  });
  it('really can be shot down from the street, armour and all', () => {
    let s = fresh(); hit(s, outpost(s, 0), 30);
    expect(outpost(s, 0).hp).toBeCloseTo(60 - 8 - 22 / 4);
    for (let i = 0; i < 60 && outpost(s, 0); i++) { const x = outpost(s, 0); x.soft = undefined; hit(s, x, 8); }
    expect(outpost(s, 0)).toBeUndefined();
  });
  it('is no road-kill: a dash or tracks do not flatten it', () => {
    let s = fresh(); s.quest.arsenal!.tier = 3; const p = outpost(s, 0).pos;
    at(s, p, 1); s.vehicle.speed = 12; s = stepRun(s, { ...idle, throttle: 1 }, DT, env);
    expect(outpost(s, 0)).toBeDefined();
  });
  it('a giant guards the last one, whichever it is', () => {
    let s = fell(fell(fresh(), 2), 0);
    at(s, s.quest.raid!.sites[1].pos, 60); s = run(s, DT * 2);
    expect(s.quest.enemies!.enemies.filter(e => e.giant && e.post === 1)).toHaveLength(1);
    s = run(s, 1); expect(s.quest.enemies!.enemies.filter(e => e.giant)).toHaveLength(1);
  });
});

describe('Destroy the HQ: on the way', () => {
  it('patrols of two hunt you, six enemies at most, sooner as the alert goes up', () => {
    let s = fresh(); const start = { ...s.vehicle.pos }, n = () => s.quest.enemies!.enemies.filter(e => e.patrol).length + s.quest.arsenal!.monsters.filter(m => m.patrol).length;
    s = run(s, RAID.patrolSec[0] - 1, () => at(s, start)); expect(n()).toBe(0);
    s = run(s, 1.5, () => at(s, start)); expect(n()).toBe(2);
    let most = 0; s = run(s, 200, () => { at(s, start); s.quest.arsenal!.boosts.armour = 5; most = Math.max(most, n()); });
    expect(most).toBeGreaterThan(2); expect(most).toBeLessThanOrEqual(6);
    expect(RAID.patrolSec[3]).toBe(20);
  });
  it('flight discs only once an outpost has fallen', () => {
    let s = fresh(); const start = { ...s.vehicle.pos }; s.quest.arsenal!.air.nextIn = 0;
    s = run(s, 1, () => at(s, start)); expect(s.quest.arsenal!.items.some(i => ['fly', 'jet', 'ufo'].includes(i.kind))).toBe(false);
    s = fell(s, 0); s = run(s, 1, () => at(s, start)); expect(s.quest.arsenal!.items.some(i => ['fly', 'jet', 'ufo'].includes(i.kind))).toBe(true);
  });
});

describe('Destroy the HQ: the headquarters', () => {
  it('nothing gets through the dome, and missiles do not go for it', () => {
    let s = fresh(); const e = hq(s), a = s.quest.arsenal!;
    at(s, e.pos, 40); s.vehicle.heading = Math.PI;
    a.shots = [{ pos: { x: e.pos.x + 30, y: e.pos.y }, dir: { x: -1, y: 0 }, leftM: 50, power: 9, big: false, flownM: 0 }];
    s = run(s, 1, () => at(s, e.pos, 40));
    expect(hq(s).hp).toBe(360); expect(s.quest.arsenal!.shots).toHaveLength(0); expect(towers(s).every(t => t.hp === 40)).toBe(true);
    expect(bodyR(e)).toBe(BIG.hq.domeM);
  });
  it('the dome drops with the last outpost, with a full repair', () => {
    let s = fell(fell(fresh(), 0), 1); expect(hq(s).idle).toBe(true);
    s = fell(s, 2);
    expect(hq(s).idle).toBeFalsy(); expect(hq(s).locked).toBe(true); expect(towers(s).every(t => !t.idle && !t.locked)).toBe(true);
    expect(s.quest.arsenal!.hearts).toBe(9); expect(QUESTS.raid.hud(s.quest).task).toBe('Destroy the headquarters!');
  });
  it('its gun towers take their time: four fire at once', () => {
    const shots = (tower: boolean) => { let s = fellAll(fresh()); const f = s.quest.enemies!, t = towers(s)[0]; f.enemies = [t]; if (!tower) t.tower = undefined; let n = 0; s.quest.raid!.hq.open = false; run(s, 12, () => { at(s, t.pos, 40); n += f.fx.filter(x => x.k === 'fire').length; f.fx.length = 0; }); return n; };
    expect(shots(false)).toBeGreaterThanOrEqual(6); expect(shots(true)).toBeLessThanOrEqual(4); expect(shots(true)).toBeGreaterThan(1);
  });
  it('the core opens when its four towers are gone: shell rows and a beam in turn, and Rammers', () => {
    let s = fellAll(fresh()); const f = s.quest.enemies!, p = hq(s).pos;
    hit(s, hq(s), 50); expect(hq(s).hp).toBe(360);
    s = run(s, 4, () => at(s, p, 32)); expect(hq(s).boss!.marks).toHaveLength(0);
    f.enemies = f.enemies.filter(e => !e.tower); s = run(s, DT * 2);
    expect(hq(s).locked).toBeFalsy(); expect(hq(s).boss!.phase).toBe(2);
    let rows = 0, beams = 0, rammers = 0;
    s = run(s, 40, () => { at(s, p, 32); s.quest.arsenal!.boosts.armour = 5; const b = hq(s).boss!; if (b.marks.length) rows++; if (b.beam) beams++; rammers = Math.max(rammers, s.quest.enemies!.enemies.filter(e => e.kind === 'rammer' && e.post === undefined && !e.patrol).length); });
    expect(rows).toBeGreaterThan(0); expect(beams).toBeGreaterThan(0); expect(rammers).toBeGreaterThan(0); expect(rammers).toBeLessThanOrEqual(2);
  });
  it('in its last third it takes double', () => {
    let s = fellAll(fresh()); const f = s.quest.enemies!; f.enemies = f.enemies.filter(e => !e.tower); s = run(s, DT * 2);
    const e = hq(s); e.soft = 8; hit(s, e, 4); expect(e.hp).toBe(356);
    e.hp = 60; at(s, e.pos, 60); s = run(s, DT * 2, () => at(s, e.pos, 60)); expect(e.boss!.phase).toBe(3);
    e.soft = 8; const was = e.hp!; hit(s, e, 4); expect(e.hp).toBe(was - 8);
  });
  it('goo and missiles fly over the houses round it, to its towers too, past the closed core', () => {
    let s = fellAll(fresh()); const e = hq(s), t = towers(s)[0], a = s.quest.arsenal!, dir = Math.atan2(t.pos.y - e.pos.y, t.pos.x - e.pos.x);
    // From the far side (the tower there is gone): straight over the core.
    s.quest.enemies!.enemies = s.quest.enemies!.enemies.filter(x => x !== towers(s)[2]);
    const from = { x: e.pos.x - Math.cos(dir) * 30, y: e.pos.y - Math.sin(dir) * 30 };
    a.shots = [{ pos: { ...from }, dir: { x: Math.cos(dir), y: Math.sin(dir) }, leftM: 60, power: 5, big: false, flownM: 0 }];
    s = run(s, 1.6, () => { s.vehicle.pos = { ...from }; }); expect(t.hp).toBeLessThan(40);
  });
});

describe('Destroy the HQ: the end', () => {
  it('blowing it up wins: stars by the clock, coins by the outposts, the HQ and the kills', () => {
    let s = fellAll(fresh()); const f = s.quest.enemies!; f.enemies = f.enemies.filter(e => !e.tower); s = run(s, DT * 2);
    const e = hq(s); s.quest.arsenal!.kills = 9; for (let i = 0; i < 200 && f.enemies.includes(e); i++) { e.soft = 8; hit(s, e, 8); }
    s = run(s, DT); expect(s.quest.over).toBe('complete');
    const r = (sec: number) => { s.quest.counters.sec = sec; return QUESTS.raid.result(s.quest, 100); };
    expect(r(419)).toMatchObject({ success: true, stars: 3, coins: 45 + 60 + 20 }); expect(r(599).stars).toBe(2); expect(r(3000).stars).toBe(1);
  });
  it('out of hearts: back a vehicle; on the scooter it is over, with no stars', () => {
    let s = fell(fresh(), 0); const f = () => s.quest.enemies!;
    const shot = () => { f().graceSec = 0; f().invulnSec = 0; f().bullets = [{ kind: 'bolt', pos: { ...s.vehicle.pos }, vel: { x: 1, y: 0 }, r: 2, leftM: 10, flownM: 0 }]; s = stepRun(s, idle, DT, env); };
    s.quest.arsenal!.hearts = 1; shot(); expect(s.quest.arsenal!.tier).toBe(0); expect(s.quest.over).toBe(false);
    s.quest.arsenal!.hearts = 1; shot(); expect(s.quest.over).toBe('defeated');
    expect(QUESTS.raid.result(s.quest, 100)).toMatchObject({ success: false, stars: 0 });
  });
});
