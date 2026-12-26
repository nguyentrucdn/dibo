import { describe, it, expect } from 'vitest';
import { newAbilities, pressDash, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { BIG, bodyR, damageTo, makeBoss, makeGiant, type BossKind } from '../../src/game/bosses';
import { SHOOTER_HP, newCarry, startBreakthrough } from '../../src/game/breakthrough';
import { addEnemy, keepNear, newField, stepEnemies, type Enemy, type EnemyKind } from '../../src/game/enemies';
import { createFog } from '../../src/game/fog';
import { hullAt } from '../../src/game/hull';
import { shieldOf } from '../../src/game/newEnemies';
import { QUESTS } from '../../src/game/quests';
import type { QuestState } from '../../src/game/quests/types';
import { startRun, stepRun } from '../../src/game/run';
import { VEHICLES } from '../../src/game/vehicles';
import { MAX_SPEED } from '../../src/game/vehicle';
import type { Vec2 } from '../../src/map/types';
import { O, d, env, grid, stage } from '../fixtures/street';
import { survivalSpawns } from '../fixtures/unchanged';

/** One enemy and you, in the open. */
const duel = (kind: EnemyKind, at: Vec2, o: { giant?: boolean; skill?: SkillId } = {}) => {
  const f = newField(1), e = addEnemy(f, kind, at), ab = newAbilities(o.skill ?? 'emp'); let hits = 0;
  e.hp = SHOOTER_HP[kind];
  if (o.giant) makeGiant(e);
  if (kind === 'fortress' || kind === 'airship') makeBoss(e, 1);
  const step = (me: Vec2 = O, vel: Vec2 = O, dt = 1 / 60) => { f.invulnSec = Math.max(0, f.invulnSec); if (stepEnemies(f, dt, me, vel, () => false, hullAt(me, 0), ab).hit) hits++; tickAbilities(ab, dt); };
  const run = (sec: number, me: Vec2 = O) => { for (let i = 0; i < Math.round(sec * 60); i++) step(me); };
  /** Seconds until `seen`, at most `max`. */
  const until = (seen: () => boolean, max: number, me: Vec2 = O) => { let t = 0; while (!seen() && t < max) { step(me); t += 1 / 60; } return t; };
  return { f, e, ab, step, run, until, hits: () => hits };
};

describe('giants', () => {
  it('20 times the health, 1.8 times the body, and no Shield tower protects them', () => {
    const s = duel('turret', { x: 30, y: 0 }, { giant: true });
    expect(s.e.hp).toBe(60); expect(bodyR(s.e)).toBeCloseTo(9.9); addEnemy(s.f, 'shieldTower', { x: 35, y: 0 }); expect(shieldOf(s.f, s.e)).toBeNull();
  });
  it('Autocannon: 0.8 s of red cone, then five bullets in a fan', () => {
    const s = duel('turret', { x: 30, y: 0 }, { giant: true }); s.e.cd = 0; s.step(); expect(s.e.wind).toBeDefined(); expect(s.f.bullets).toHaveLength(0);
    const t = s.until(() => s.f.bullets.length > 0, 2); expect(t).toBeGreaterThanOrEqual(0.78); expect(s.f.bullets).toHaveLength(5);
    expect(new Set(s.f.bullets.map(b => Math.atan2(b.vel.y, b.vel.x).toFixed(2))).size).toBe(5);
  });
  it('Mortar: three shells, on you and to either side', () => {
    const s = duel('catapult', { x: 30, y: 0 }, { giant: true }); s.e.cd = 0; s.step(); expect(s.f.melons).toHaveLength(3);
    const ys = s.f.melons.map(m => Math.round(m.to.y)).sort((a, b) => a - b); expect(ys[1]).toBe(0); expect(ys[2]).toBeGreaterThan(8); expect(ys[0]).toBe(-ys[2]);
  });
  it('Drone: a glow, then two spirals turning opposite ways', () => {
    const s = duel('spinner', { x: 30, y: 0 }, { giant: true }); s.e.cd = 0; s.step(); expect(s.e.wind).toBeDefined();
    expect(s.until(() => s.f.bullets.length > 0, 2)).toBeGreaterThanOrEqual(0.78); expect(s.f.bullets).toHaveLength(16);
  });
  it('Railgun: two shots, each with 0.8 s or more of red line', () => {
    const s = duel('sniper', { x: 50, y: 0 }, { giant: true }), at: number[] = []; s.e.cd = 0; let lineSec = 0;
    for (let i = 0; i < 180; i++) { const n = s.f.bullets.length, had = !!s.e.aim; s.step({ x: 0, y: 20 }); if (s.f.bullets.length > n) { at.push(i / 60); expect(lineSec).toBeGreaterThan(0.75); lineSec = 0; } if (had) lineSec += 1 / 60; }
    expect(at).toHaveLength(2); expect(at[1] - at[0]).toBeCloseTo(0.8, 1);
  });
  it('being frozen or moved forgets a wind-up', () => {
    const s = duel('turret', { x: 30, y: 0 }, { giant: true }); s.e.cd = 0; s.step(); pressSkill(s.ab, { enemies: s.f } as unknown as QuestState, { x: 20, y: 0 }, 0); s.step(); expect(s.e.wind).toBeUndefined();
  });
});

describe('any boss', () => {
  it('health 150 and 200 the first time, 30 and 40 more each later time', () => {
    const hp = (k: BossKind, n: number) => { const e = addEnemy(newField(1), k, O); makeBoss(e, n); return e.hp; };
    expect([hp('fortress', 1), hp('fortress', 3), hp('airship', 1), hp('airship', 2)]).toEqual([150, 210, 200, 240]);
  });
  it('three phases; a change clears its shots and gives 1.5 s of calm', () => {
    for (const k of ['fortress', 'airship'] as const) {
      const s = duel(k, { x: 30, y: 0 }), b = s.e.boss!; s.until(() => b.marks.length > 0, 6); expect(b.marks.length).toBeGreaterThan(0);
      s.e.hp = Math.floor(b.maxHp * 0.6); s.step(); expect(b.phase).toBe(2); expect(b.marks).toEqual([]); expect(b.beam).toBeUndefined();
      s.run(1.4); expect(b.marks).toEqual([]); expect(b.beam).toBeUndefined();
      s.e.hp = 40; s.step(); expect(b.phase).toBe(3); expect(s.f.fx.filter(x => x.k === 'bossPhase')).toHaveLength(2);
    }
  });
  it('every falling shell or bomb shows for at least 1.2 s before it lands', () => {
    for (const k of ['fortress', 'airship'] as const) for (const share of [1, 0.5, 0.2]) {
      if (k === 'fortress' && share === 0.5) continue;   // it uses the beam then
      const s = duel(k, { x: 30, y: 0 }), b = s.e.boss!; s.e.hp = b.maxHp * share; let n = 0;
      for (let i = 0; i < 60 * 12; i++) { const old = new Set(b.marks); s.step(); for (const m of b.marks) if (!old.has(m)) { n++; expect(m.leftSec).toBeGreaterThanOrEqual(1.2 - 1 / 30); } }
      expect(n, `${k} ${share}`).toBeGreaterThan(5);
    }
  });
  it('EMP stops it for 1 s; the decoy draws its fire; Deflect sends a bomb back to it', () => {
    const s = duel('airship', { x: 20, y: 0 }); pressSkill(s.ab, { enemies: s.f } as unknown as QuestState, O, 0); expect(s.e.frozenSec).toBe(1);
    const t = duel('fortress', { x: 40, y: 0 }, { skill: 'decoy' }); pressSkill(t.ab, {} as QuestState, { x: 0, y: 60 }, 0); t.until(() => t.e.boss!.marks.length > 0, 4.5); const mid = t.e.boss!.marks.reduce((a, m) => a + m.to.y, 0) / t.e.boss!.marks.length; expect(mid).toBeGreaterThan(30);
    const u = duel('airship', { x: 20, y: 0 }, { skill: 'deflect' }); u.e.boss!.marks.push({ to: { x: 1, y: 0 }, leftSec: 0.05, ofSec: 1.2, r: 4 }); addEnemy(u.f, 'turret', { x: 2, y: 6 }).cd = 99; pressSkill(u.ab, {} as QuestState, O, 0); u.run(0.1);
    expect(u.hits()).toBe(0); expect(u.ab.bounces.map(b => b.target)).toEqual([u.e.id]);
  });
});

describe('a repair at each change of phase', () => {
  it('in Breakthrough and in Survival, one each time', () => {
    const s = stage(), e = s.gun('airship', { x: 30, y: 0 }, 1); makeBoss(e, 1); const kinds = () => s.b.items.filter(i => i.kind === 'repair').length, me = { pos: { x: 25, y: 0 } };
    e.hp = 100; const f = s.f; const go = () => { stepEnemies(f, 1 / 60, me.pos, O, () => false, hullAt(me.pos, 0), s.ab); s.step(me); };
    go(); expect(kinds()).toBe(1); go(); expect(kinds()).toBe(1); e.hp = 30; go(); expect(kinds()).toBe(2);
    const q = QUESTS.survival.start(env, 5).quest, a = q.arsenal!, x = addEnemy(q.enemies!, 'airship', { x: 30, y: 0 }); makeBoss(x, 1); x.boss!.gift = true; a.items = [];
    QUESTS.survival.tick!(q, 1 / 60, env, { pos: { x: 25, y: 0 }, heading: 0, fire: false, speed: 0, crashed: false }); expect(a.items.map(i => i.kind)).toEqual(['repair']);
  });
});

describe('armour', () => {
  it('up to 8 damage a second counts in full, the rest a quarter; ordinary machines have none', () => {
    const s = duel('turret', { x: 200, y: 0 }, { giant: true }); expect([6, 4].map(n => damageTo(s.e, n))).toEqual([6, 2.5]);
    s.run(0.5); expect(damageTo(s.e, 4)).toBeCloseTo(4, 5); s.run(5); expect(damageTo(s.e, 100)).toBeCloseTo(8 + 23, 5);
    expect(damageTo(addEnemy(s.f, 'turret', O), 100)).toBe(100);
  });
});

describe('the Fortress', () => {
  it('each row of shells leaves a gap at least 10 m wide', () => {
    const s = duel('fortress', { x: 60, y: 0 }), b = s.e.boss!; let rows = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const n = b.marks.length; s.step(); if (b.marks.length <= n) continue;
      const byX = new Map<number, number[]>(); for (const m of b.marks.slice(n)) { const k = Math.round(m.to.x); byX.set(k, [...(byX.get(k) ?? []), m.to.y]); }
      for (const ys of byX.values()) { rows++; ys.sort((a, z) => a - z); const gaps = ys.slice(1).map((y, j) => y - ys[j] - 8); expect(Math.max(...gaps, 24 + ys[0] , 24 - ys[ys.length - 1])).toBeGreaterThanOrEqual(10 - 1e-6); }
    }
    expect(rows).toBeGreaterThan(5);
  });
  it('the beam shows for 1.2 s, and even the slowest vehicle can drive out of its reach before it arrives', () => {
    const slow = Math.min(...Object.values(VEHICLES).map(v => v.speed), 0.7) * MAX_SPEED;
    for (const y of [0, 20, -30]) {
      const me = { x: 45, y }, s = duel('fortress', { x: 60, y: 0 }), b = s.e.boss!; s.e.hp = 80; s.until(() => !!b.beam, 8, me); expect(b.beam!.warnSec).toBeGreaterThan(1.15);
      const warned = s.until(() => (b.beam?.warnSec ?? 0) <= 0, 2, me); expect(warned).toBeGreaterThan(1.1); expect(s.hits()).toBe(0);
      const burned = s.until(() => s.hits() > 0 || !b.beam, 9, me); expect(s.hits(), `${y}`).toBe(1);
      const out = BIG.fortress.beamM + 3 - d(me, s.e.pos); expect(warned + burned).toBeGreaterThan(out / slow + 1);   // a second to pull away
    }
  });
  it('phase 3: double damage, and Rammers, never more than two', () => {
    const s = stage(), e = s.gun('fortress', { x: 60, y: 0 }, 1); makeBoss(e, 1); e.hp = 46; e.boss!.phase = 3; s.b.shots.push({ pos: { x: 50, y: 0 }, dir: { x: 1, y: 0 }, leftM: 9, power: 1, big: false, flownM: 9 }); s.step(); expect(e.hp).toBe(44);
    const t = duel('fortress', { x: 60, y: 0 }); t.e.hp = 40; let most = 0; for (let i = 0; i < 60 * 40; i++) { t.step(); most = Math.max(most, t.f.enemies.filter(x => x.kind === 'rammer').length); } expect(most).toBe(2);
  });
  it('guards the flag on stages 3, 6, 9: the flag waits until it falls', () => {
    const s = startRun({ ...env, carry: { ...newCarry('taxi'), stage: 3 } }, createFog(grid), 5, 'breakthrough'), q = s.quest, b = q.breakthrough!, f = q.enemies!, boss = f.enemies.find(e => e.kind === 'fortress')!, flag = q.stops[0].target;
    expect(boss.boss!.maxHp).toBe(150); expect(d(boss.pos, flag)).toBeGreaterThan(20); expect(d(boss.pos, flag)).toBeLessThan(80);
    f.enemies = [boss]; b.monsters = []; boss.frozenSec = 1e9; const go = () => { s.vehicle = { pos: { ...flag }, heading: 0, speed: 0, wobbleSec: 0 }; stepRun(s, { throttle: 0, steer: 0, honk: false }, 1 / 60, env); };
    go(); expect(q.over).toBe(false); expect(QUESTS.breakthrough.hud(q).task).toMatch(/Fortress/);
    boss.hp = 1; b.shots.push({ pos: { ...boss.pos }, dir: { x: 1, y: 0 }, leftM: 5, power: 1, big: false, flownM: 9 }); go(); expect(f.enemies.some(e => e.boss)).toBe(false); expect(b.items.length).toBeGreaterThanOrEqual(4); expect(b.bonus).toBe(40); go(); expect(q.over).toBe('complete');
  });
});

describe('the Airship', () => {
  it('flies over buildings to keep about 20 m from you, ahead of where you face; you can outrun it', () => {
    const s = duel('airship', { x: 100, y: 60 }); s.run(20); expect(d(s.e.pos, { x: 20, y: 0 })).toBeLessThan(3);
    const me = { x: 0, y: 0 }; for (let i = 0; i < 600; i++) { me.x -= 14 / 60; s.step(me, { x: -14, y: 0 }); } expect(d(s.e.pos, me)).toBeGreaterThan(50);
  });
  it('goo and missiles reach it over the roofs; bombs and a dash don’t', () => {
    const s = stage(), e = s.gun('airship', { x: 25, y: 25 }, 1); makeBoss(e, 1); e.frozenSec = 1e9; const hp = e.hp!;
    const a = Math.PI / 4; s.b.shots.push({ pos: { x: 4, y: 4 }, dir: { x: Math.cos(a), y: Math.sin(a) }, leftM: 50, power: 1, big: false, flownM: 9 }); s.run(1); expect(e.hp).toBe(hp - 1);
    const t = stage(), e2 = t.gun('airship', { x: 8, y: 0 }, 1); makeBoss(e2, 1); e2.frozenSec = 1e9; pressDash(t.ab, O, 0); for (let i = 0; i < 20; i++) t.step({ pos: { x: i * 0.7, y: 0 } }); expect(e2.hp).toBe(200);
    const sv = QUESTS.survival.start(env, 5).quest, ar = sv.arsenal!, f = sv.enemies!; f.enemies = []; f.graceSec = 0; ar.monsterIn = ar.streetIn = ar.skillIn = sv.counters.spawnIn = 1e9; const e3 = addEnemy(f, 'airship', { x: 30, y: 30 }); makeBoss(e3, 1); e3.frozenSec = 1e9;
    const go = (sec: number, o = {}) => { for (let i = 0; i < sec * 60; i++) QUESTS.survival.tick!(sv, 1 / 60, env, { pos: O, heading: 0, fire: false, speed: 0, crashed: false, ...(i === 0 ? o : {}) }); };
    ar.missiles = 1; go(2.5, { special: true }); expect(e3.hp).toBe(194); e3.pos = { x: 4, y: 0 }; ar.bombs = 1; ar.special = 'bombs'; go(2, { special: true }); expect(e3.hp).toBe(194);
  });
  it('phase 2 lands Drones near you, never more than four', () => {
    const s = duel('airship', { x: 20, y: 0 }); s.e.hp = 100; let most = 0; for (let i = 0; i < 60 * 50; i++) { s.step(); most = Math.max(most, s.f.enemies.filter(e => e.kind === 'spinner').length); } expect(most).toBe(4);
  });
  it('comes about half way on stages 5, 8, 11, and doesn’t lock the flag', () => {
    const s = startRun({ ...env, carry: { ...newCarry('taxi'), stage: 5 } }, createFog(grid), 5, 'breakthrough'), q = s.quest, f = q.enemies!, start = { ...s.vehicle.pos }, flag = q.stops[0].target;
    q.breakthrough!.monsters = []; f.enemies = []; const at = (k: number) => { s.vehicle = { pos: { x: start.x + (flag.x - start.x) * k, y: start.y + (flag.y - start.y) * k }, heading: 0, speed: 0, wobbleSec: 0 }; stepRun(s, { throttle: 0, steer: 0, honk: false }, 1 / 60, env); };
    at(0.3); expect(f.enemies.some(e => e.boss)).toBe(false); at(0.55); expect(f.enemies.filter(e => e.kind === 'airship')).toHaveLength(1); at(0.6); expect(f.enemies.filter(e => e.boss)).toHaveLength(1); at(1); expect(q.over).toBe('complete');
  });
});

describe('when they come', () => {
  it('Breakthrough: a giant on 2, 4, 7, 10, a Fortress on 3, 6, 9, never two', () => {
    for (let n = 1; n <= 11; n++) {
      const big = startBreakthrough(env, 3, { ...newCarry('taxi'), stage: n }).field.enemies.filter(e => e.giant || e.boss);
      const want = n % 3 === 0 ? 'fortress' : n === 1 || (n >= 5 && n % 3 === 2) ? null : 'giant';
      expect(big.length, `stage ${n}`).toBe(want ? 1 : 0); if (want === 'giant') { expect(big[0].giant).toBe(true); expect(['turret', 'catapult', 'spinner', 'sniper']).toContain(big[0].kind); }
    }
  });
  const parked = () => {
    const { quest: q, start } = QUESTS.survival.start(env, 5), a = q.arsenal!, f = q.enemies!, log: [number, string][] = [], seen = new Set<Enemy>(); a.firstBoss = 0;
    const go = (sec: number, kill = true) => { for (let i = 0; i < sec * 20; i++) { a.hearts = 9; a.monsters = []; f.enemies = f.enemies.filter(e => e.giant || e.boss); QUESTS.survival.tick!(q, 1 / 20, env, { pos: start, heading: 0, fire: false, speed: 0, crashed: false }); for (const e of f.enemies) if ((e.giant || e.boss) && !seen.has(e)) { seen.add(e); log.push([Math.round(q.counters.sec), e.boss ? e.kind : 'giant']); if (kill) { e.hp = 1; a.shots.push({ pos: { ...e.pos }, dir: { x: 1, y: 0 }, leftM: 3, power: 1, big: false, flownM: 9 }); } } } };
    return { q, a, f, log, go };
  };
  it('Survival: giant at 2:30, a boss at 5:00 (they take turns), then 1:30 and 3:00 after each one falls', () => {
    const p = parked(); p.go(665); expect(p.log).toEqual([[150, 'giant'], [300, 'airship'], [390, 'giant'], [480, 'walker'], [570, 'giant'], [660, 'driller']]);
    expect(p.f.enemies.filter(e => e.boss)).toHaveLength(0); expect(p.a.bonus).toBe(150);
  });
  it('never two at once: the Airship waits for the giant to fall', () => { const p = parked(); p.go(320, false); expect(p.log).toEqual([[150, 'giant']]); p.f.enemies = []; p.go(1, false); expect(p.log).toHaveLength(2); expect(p.log[1][1]).toBe('airship'); });
  it('Survival’s rewards: four items for the Airship, one a vehicle upgrade (a choice of two), all in reach by road', () => {
    for (const tier of [0, 3]) { const p = parked(); p.go(1); p.a.tier = tier; p.a.items = []; p.a.streetIn = p.a.skillIn = 1e9; const e = addEnemy(p.f, 'airship', { x: 25, y: 25 }); makeBoss(e, 1); e.hp = 1; e.frozenSec = 9; p.a.shots.push({ pos: { x: 25, y: 25 }, dir: { x: 1, y: 0 }, leftM: 3, power: 1, big: false, flownM: 9 }); p.go(0.1); expect(p.a.items).toHaveLength(5); /* (the upgrade is a choice of two) */ for (const k of ['upgrade', 'scifi']) expect(p.a.items.some(i => i.kind === k)).toBe(true); for (const i of p.a.items) expect(Math.min(...[0, 50].flatMap(k => [Math.abs(i.pos.x - k), Math.abs(i.pos.y - k)]))).toBeLessThan(5); }
  });
  it('before the first giant, Survival’s machines come in this order', () => { expect([1, 2, 3].map(s => survivalSpawns(s, 149))).toEqual(['1e5bef2d', 'cc1858ce', '549e9bf1']); }, 60_000);
  it('the MBT can’t drive over one, a Fortress never moves up ahead of you, and touching it hurts', () => {
    const { quest: q } = QUESTS.survival.start(env, 5), f = q.enemies!, a = q.arsenal!; f.enemies = []; a.tier = 3; const g = addEnemy(f, 'turret', { x: 2, y: 0 }); g.hp = 3; makeGiant(g); g.cd = 9; QUESTS.survival.tick!(q, 1 / 60, env, { pos: O, heading: 0, fire: false, speed: 9, crashed: false }); expect(f.enemies).toContain(g);
    const k = newField(1), e = addEnemy(k, 'fortress', { x: 400, y: 0 }); makeBoss(e, 1); keepNear(k, grid, O, 0, 1); expect(e.pos).toEqual({ x: 400, y: 0 });
    const s = duel('fortress', { x: 8, y: 0 }); s.step(); expect(s.hits()).toBe(1);
  });
});
