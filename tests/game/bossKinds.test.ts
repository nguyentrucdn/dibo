import { describe, it, expect } from 'vitest';
import { HQ_KINDS, HQ_TOWERS, KIND, hqAt, isShut } from '../../src/game/bossKinds';
import { BIG, ROVERS, SKY_ROVERS, bodyR, flies, inTheWay, isBuilding, makeBoss, roverAt, stageBig } from '../../src/game/bosses';
import { addEnemy, newField, stepEnemies, type EnemyKind } from '../../src/game/enemies';
import { hullAt } from '../../src/game/hull';
import type { Vec2 } from '../../src/map/types';

const DT = 1 / 60, O = { x: 0, y: 0 };
/** A boss `at`, and you at the middle doing `drive` (your velocity); it runs until `sec`. */
function duel(kind: EnemyKind, at: Vec2, o: { hp?: number; drive?: (t: number, me: Vec2) => Vec2 } = {}) {
  const f = newField(1), e = addEnemy(f, kind, at); makeBoss(e, 1); e.boss!.calmSec = 0; e.boss!.phase = o.hp === undefined ? (kind in HQ_TOWERS ? 2 : 1) : o.hp > 2 / 3 ? 1 : o.hp > 1 / 3 ? 2 : 3; if (o.hp) { e.hp = e.boss!.maxHp * o.hp; }
  const s = { f, e, b: () => e.boss!, me: { ...O }, hits: 0, t: 0, shots: 0, run(sec: number, each: () => boolean | void = () => {}) {
    for (let i = 0; i < sec * 60; i++) {
      const v = o.drive?.(s.t, s.me) ?? O, n = f.bullets.length; s.t += DT; s.me = { x: s.me.x + v.x * DT, y: s.me.y + v.y * DT };
      if (stepEnemies(f, DT, s.me, v, () => false, hullAt(s.me, v.x || v.y ? Math.atan2(v.y, v.x) : 0)).hit) s.hits++;
      if (f.bullets.length > n) s.shots += f.bullets.length - n;
      if (each()) return;
    }
  } };
  return s;
}
const finite = (o: unknown): boolean => (typeof o === 'number' ? Number.isFinite(o) : !o || typeof o !== 'object' || Object.values(o).every(finite));
/** The widest way through what is flying at you, in metres at your distance, on either side of the straight line. */
const gapNear = (from: Vec2, dirs: number[], me: Vec2) => {
  const to = Math.atan2(me.y - from.y, me.x - from.x), m = Math.hypot(me.x - from.x, me.y - from.y), rel = dirs.map(d => Math.atan2(Math.sin(d - to), Math.cos(d - to))).sort((a, b) => a - b);
  return Math.max(...rel.slice(1).map((r, i) => (Math.abs((r + rel[i]) / 2) < 0.9 ? (r - rel[i]) * m : 0)));
};

describe('headquarters by level', () => {
  it('they take turns, today’s first, each with four things to take out first', () => {
    expect([1, 2, 3, 4, 5, 6].map(hqAt)).toEqual(['hq', 'hive', 'silo', 'carrier', 'hq', 'hive']);
    for (const k of HQ_KINDS) expect(HQ_TOWERS[k]).toHaveLength(4);
  });
  it('the hive: a ring with a way through beside you; two at the end', () => {
    const s = duel('hive', { x: 30, y: 0 }); s.run(1, () => s.f.bullets.length > 0);
    expect(s.f.bullets.every(b => b.look === 'slime')).toBe(true);
    expect(gapNear(s.e.pos, s.f.bullets.map(b => Math.atan2(b.vel.y, b.vel.x)), s.me)).toBeGreaterThan(14);
    const late = duel('hive', { x: 30, y: 0 }, { hp: 0.2 }); late.run(6); expect(late.shots).toBeGreaterThan(s.f.bullets.length * 2.5);
  });
  it('the silo: marks where you’re going, a line across your way at the end; driving on gets you out', () => {
    const s = duel('silo', { x: 45, y: 0 }, { drive: () => ({ x: 0, y: 10 }) }); s.run(0.1); expect(s.b().marks).toHaveLength(3); expect(s.b().marks.every(m => m.ofSec >= 2)).toBe(true);
    const l = duel('silo', { x: 45, y: 0 }, { hp: 0.2, drive: () => ({ x: 0, y: 16 }) }); l.run(2, () => l.b().marks.length === KIND.silo.line); expect(l.b().marks).toHaveLength(KIND.silo.line);
    const ys = l.b().marks.map(m => m.to.y); expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1);
    l.run(2.1); expect(l.hits).toBe(0);
  });
  it('a silo hatch opens, launches as it shuts, and is shut again; far from you it stays shut', () => {
    const f = newField(1), e = addEnemy(f, 'siloHatch', { x: 40, y: 0 }); e.cd = 1; e.tower = true; let open = 0, melons = 0;
    for (let i = 0; i < 12 * 60; i++) { const n = f.melons.length; stepEnemies(f, DT, O, O, () => false); if (!isShut(e)) open += DT; if (f.melons.length > n) { melons++; expect(isShut(e)).toBe(true); } }
    expect(open).toBeGreaterThan(5); expect(open).toBeLessThan(8); expect(melons).toBe(2);
    const g = newField(1), far = addEnemy(g, 'siloHatch', { x: 200, y: 0 }); far.cd = 0.5; for (let i = 0; i < 300; i++) stepEnemies(g, DT, O, O, () => false); expect(isShut(far)).toBe(true);
  });
  it('the carrier: shells and at most two helicopters from the ground, then it takes off and bombs', () => {
    const s = duel('carrier', { x: 35, y: 0 }); s.run(25); const { f, e } = s, at = { x: 35, y: 0 };
    expect(e.pos).toEqual(at); expect(isBuilding(e)).toBe(true); expect(flies(e)).toBe(false); expect(bodyR(e)).toBe(BIG.hq.wallM);
    expect(f.enemies.filter(x => x.kind === 'helicopter').length).toBeGreaterThan(0); expect(f.enemies.filter(x => x.kind === 'helicopter').length).toBeLessThanOrEqual(2);
    e.hp = BIG.hq.hp * 0.3; s.run(6);
    expect(flies(e)).toBe(true); expect(isBuilding(e)).toBe(false); expect(e.pos).not.toEqual(at); expect(bodyR(e)).toBe(KIND.carrier.airR);
  });
});

describe('the later bosses', () => {
  it('take turns: all four in Survival, none that digs in 3D; Breakthrough keeps the Fortress', () => {
    expect([0, 1, 2, 3, 4].map(n => roverAt(n))).toEqual([...ROVERS, 'airship']); expect(SKY_ROVERS).not.toContain('driller'); expect([3, 6, 9].map(stageBig)).toEqual(['fortress', 'fortress', 'fortress']);
  });
  it('the Walker comes to its distance over anything and stamps along your way: turning off gets you out', () => {
    const s = duel('walker', { x: 70, y: 0 }); s.run(12); expect(Math.hypot(s.e.pos.x, s.e.pos.y)).toBeLessThan(40); expect(s.b().stride).toBeGreaterThan(20);
    let turned = 0; const d = duel('walker', { x: 32, y: 0 }, { drive: t => (d2(t) ? { x: -14, y: 0 } : { x: 0, y: 14 }) }); const d2 = (t: number) => (turned ? t > turned : false);
    d.run(0.1); expect(d.b().marks).toHaveLength(KIND.walker.steps); turned = 0.8; d.b().cd = 99; d.run(4); expect(d.hits).toBe(0);
  });
  it('the Walker’s shock ring has a way through', () => {
    const s = duel('walker', { x: 30, y: 0 }, { hp: 0.5 }); s.run(8, () => s.f.bullets.length > 0); expect(gapNear(s.e.pos, s.f.bullets.map(b => Math.atan2(b.vel.y, b.vel.x)), s.me)).toBeGreaterThan(14);
  });
  it('the Mothership circles you, winds up before its spiral, and its cage is safe inside', () => {
    const s = duel('mothership', { x: 60, y: 0 }); let first = 0; s.run(8, () => { if (!first && s.f.bullets.length) first = s.t; });
    expect(first).toBeGreaterThan(KIND.mothership.windSec - 0.05); expect(s.f.bullets.every(b => b.look === 'spark')).toBe(true);
    expect(Math.hypot(s.e.pos.x, s.e.pos.y)).toBeLessThan(45); expect(Math.abs(Math.atan2(s.e.pos.y, s.e.pos.x))).toBeGreaterThan(0.5);
    const c = duel('mothership', { x: 34, y: 0 }, { hp: 0.5 }); c.b().phase = 2; c.b().n = 1; c.run(0.1); expect(c.b().marks).toHaveLength(KIND.mothership.cage); c.b().cd = 99; c.run(2); expect(c.hits).toBe(0);
  });
  it('the Driller can’t be hurt below, bursts out where it was marked, stays up a while, digs in again', () => {
    const s = duel('driller', { x: 60, y: 0 }), { e } = s; s.run(0.1); expect(inTheWay(e)).toBe(false); expect(e.locked).toBe(true);
    s.run(8, () => s.b().dig!.state === 'rise'); const to = { ...s.b().dig!.to! }; expect(s.b().marks.some(m => Math.hypot(m.to.x - to.x, m.to.y - to.y) < 0.1 && m.leftSec >= KIND.driller.riseSec - 0.1)).toBe(true);
    s.run(3, () => s.b().dig!.state === 'up'); expect(e.pos).toEqual(to); expect(inTheWay(e)).toBe(true); const from = s.t; s.run(12, () => s.b().dig!.state === 'under'); expect(s.t - from).toBeCloseTo(KIND.driller.upSec, 0); expect(e.locked).toBe(true);
    const d = duel('driller', { x: 30, y: 0 }, { drive: t => (t > 0 ? { x: 0, y: 15 } : O) }); d.run(9, () => d.b().dig!.state === 'up'); expect(d.hits).toBe(0);   // driving on is enough
  });
  it('a long fight with each, at every stage: always real numbers, never a flood', () => {
    for (const k of [...ROVERS, ...HQ_KINDS]) for (const hp of [1, 0.5, 0.2]) {
      const s = duel(k, { x: 40, y: 0 }, { hp, drive: t => ({ x: Math.cos(t * 0.4) * 14, y: Math.sin(t * 0.4) * 14 }) }); let most = 0; s.run(30, () => { most = Math.max(most, s.f.bullets.length + s.b().marks.length); });
      expect(finite(s.f.enemies), k).toBe(true); expect(most, k).toBeLessThan(170); expect(s.hits, `${k} at ${hp}`).toBeLessThan(15);
    }
  });
});
