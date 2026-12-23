import { describe, it, expect } from 'vitest';
import { SKILL_IDS, USES_PER_PICKUP, collectSkill, isSkill, newAbilities, pressSkill, rechargeShare, tickAbilities } from '../../src/game/abilities';
import { rollItem, setTier } from '../../src/game/arsenal';
import { createFog } from '../../src/game/fog';
import { startRun, stepRun } from '../../src/game/run';
import type { QuestState } from '../../src/game/quests/types';
import { O, d, env, grid } from '../fixtures/street';

const start = () => {
  const s = startRun({ ...env, skill: 'emp' }, createFog(grid), 5, 'survival'), q = s.quest, a = q.arsenal!, ab = q.abilities!;
  s.vehicle = { pos: { ...O }, heading: 0, speed: 0, wobbleSec: 0 };
  const go = (sec: number, o = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) { q.enemies!.enemies = []; a.monsters = []; q.counters.spawnIn = a.monsterIn = 1e9; stepRun(s, { throttle: 0, steer: 0, honk: false, ...o }, 1 / 60, env); } };
  const discs = () => a.items.filter(i => isSkill(i.kind));
  /** Puts the disc that's out under your wheels. */
  const take = (kind = discs()[0].kind) => { const it = discs()[0]; it.kind = kind; it.pos = { ...O }; go(1 / 60); };
  return { s, q, a, ab, go, discs, take };
};

describe('Survival’s skills are collected', () => {
  it('you start with none (whatever you picked elsewhere), and Dash works', () => {
    const t = start(); expect(t.ab.uses).toBe(0);
    t.go(1 / 60, { ability: true }); expect(t.ab.fx.some(e => e.k === 'emp')).toBe(false); expect(t.ab.skillCd).toBe(0);
    t.go(1 / 60, { dash: true }); expect(t.ab.dashCd).toBeGreaterThan(4);
  });
  it('the other fights keep their picked skill and its recharge', () => {
    for (const k of ['fight', 'breakthrough'] as const) { const ab = startRun({ ...env, skill: 'emp' }, createFog(grid), 5, k).quest.abilities!; expect([ab.skill, ab.uses]).toEqual(['emp', undefined]); }
    const ab = newAbilities('emp'); pressSkill(ab, {} as QuestState, O, 0); expect(ab.skillCd).toBe(15);
  });
  it('the first disc comes near you after 10 s, one at a time; the next 30 s after you take it', () => {
    const t = start(); t.go(9.9); expect(t.discs()).toHaveLength(0);
    t.go(0.2); expect(t.discs()).toHaveLength(1); expect(d(t.discs()[0].pos, O)).toBeLessThanOrEqual(110);
    t.go(60); expect(t.discs()).toHaveLength(1);
    t.take(); expect(t.discs()).toHaveLength(0); t.go(29.8); expect(t.discs()).toHaveLength(0); t.go(0.3); expect(t.discs()).toHaveLength(1);
  });
  it('one left far behind is placed near you again', () => {
    const t = start(); t.go(10.2); t.discs()[0].pos = { x: 400, y: 0 }; t.go(1); expect(t.discs()).toHaveLength(1); expect(d(t.discs()[0].pos, O)).toBeLessThanOrEqual(110);
  });
  it('all three turn up; enemies never drop one', () => {
    const seen = new Set<string>(), t = start(); t.go(10.2);
    for (let i = 0; i < 40; i++) { seen.add(t.discs()[0].kind); t.take(); t.a.skillIn = 0; t.go(1 / 60); }
    expect([...seen].sort()).toEqual([...SKILL_IDS].sort());
    for (let r = 0; r < 1; r += 0.01) expect(isSkill(rollItem(r))).toBe(false);
  });
  it('it gives 3 uses, a second apart, then it’s gone', () => {
    const t = start(); t.go(10.2); t.take('emp');
    expect([t.ab.skill, t.ab.uses]).toEqual(['emp', 3]); expect(USES_PER_PICKUP).toBe(3); expect(t.a.banner!.text).toContain('EMP');
    let used = 0; const press = () => { const was = t.ab.uses!; t.go(1 / 60, { ability: true }); used += was - t.ab.uses!; };
    press(); press(); expect(used).toBe(1); t.go(1); press(); t.go(1.1); press(); expect(used).toBe(3); t.go(2); press(); expect(used).toBe(3); expect(t.ab.uses).toBe(0);
  });
  it('the same one refills to 3; another replaces it', () => {
    const ab = newAbilities('emp'); ab.uses = 0; collectSkill(ab, 'decoy'); ab.uses = 1; collectSkill(ab, 'decoy'); expect(ab.uses).toBe(3);
    ab.uses = 2; ab.skillCd = 1; collectSkill(ab, 'deflect'); expect([ab.skill, ab.uses, ab.skillCd]).toEqual(['deflect', 3, 0]);
  });
  it('a Deflect that stops something doesn’t shorten the second between uses', () => {
    const ab = newAbilities('deflect'); ab.uses = 3; pressSkill(ab, {} as QuestState, O, 0); expect(ab.skillCd).toBe(1);
    ab.stopped = true; expect(rechargeShare(ab).skill).toBe(0); tickAbilities(ab, 0.5); expect(rechargeShare(ab).skill).toBeCloseTo(0.5);
  });
  it('changing vehicle keeps it', () => { const t = start(); collectSkill(t.ab, 'emp'); setTier(t.a, 2); t.go(0.1); setTier(t.a, 1); t.go(0.1); expect([t.ab.skill, t.ab.uses]).toEqual(['emp', 3]); });
});
