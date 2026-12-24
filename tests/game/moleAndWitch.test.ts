import { describe, it, expect } from 'vitest';
import { newAbilities, pressSkill, type SkillId } from '../../src/game/abilities';
import { MONSTERS, WALL_M, WAVES, airborne, wavesFor } from '../../src/game/battle/battle';
import { monsterKindsFor, newCarry, startBreakthrough, type BMonster } from '../../src/game/breakthrough';
import { roomForMonster } from '../../src/game/monsterTricks';
import { NEW } from '../../src/game/newEnemies';
import { QUESTS } from '../../src/game/quests';
import { survivalMonsters } from '../../src/game/quests/survival';
import type { Monster, QuestState } from '../../src/game/quests/types';
import { tickAbilities } from '../../src/game/abilities';
import { surfaceAt } from '../../src/map/spatial';
import type { Vec2 } from '../../src/map/types';
import { O, d, env, stage } from '../fixtures/street';
import { hanoiEnv } from '../fixtures/unchanged';

const M = NEW.mole, W = NEW.witch, FRAME = 1 / 60;
const until = (s: ReturnType<typeof stage>, ok: () => boolean, max: number, o: Parameters<ReturnType<typeof stage>['step']>[0] = {}) => { let t = 0; while (!ok() && t < max) { s.step(o); t += FRAME; } return t; };

describe('when they come', () => {
  it('Survival, Breakthrough and the castle', () => {
    expect([134, 135].map(t => survivalMonsters(t).includes('mole'))).toEqual([false, true]); expect([209, 210].map(t => survivalMonsters(t).includes('witch'))).toEqual([false, true]);
    expect([3, 4].map(s => monsterKindsFor(s).includes('mole'))).toEqual([false, true]); expect([4, 5].map(s => monsterKindsFor(s).includes('witch'))).toEqual([false, true]);
    expect(wavesFor('solo').map(w => [w.kinds.includes('mole'), w.kinds.includes('witch')])).toEqual([[false, false], [false, false], [true, false], [false, true]]);
    expect(WAVES.flatMap(w => w.kinds)).not.toContain('mole'); expect([MONSTERS.mole.hp, MONSTERS.witch.hp]).toEqual([3, 3]);
  });
  it('at most two Moles and one Swamp witch near any spot, and a stage is as full as ever', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const { state } = startBreakthrough(hanoiEnv, seed, { ...newCarry('taxi'), stage: 6 }); expect(state.monsters).toHaveLength(34);
      const near = (k: string) => Math.max(0, ...state.monsters.filter(m => m.kind === k).map(m => state.monsters.filter(o => o.kind === k && d(o.pos, m.pos) <= NEW.nearM).length));
      expect(near('mole')).toBeLessThanOrEqual(2); expect(near('witch')).toBeLessThanOrEqual(1);
    }
    const ws: Monster[] = [{ id: 1, kind: 'witch', pos: O, hp: 3, next: -1 }]; expect(roomForMonster(ws, 'witch', { x: 50, y: 0 })).toBe(false); expect(roomForMonster(ws, 'slime', O)).toBe(true); expect(roomForMonster(ws, 'witch', O, ws[0])).toBe(true);
  });
});

describe('Mole', () => {
  it('comes under everything, can’t be hit there, shakes the ground for 1.5 s, then bursts out: one heart', () => {
    const s = stage(), m = s.mon('mole', { x: 34, y: 30 }), hearts = s.b.hearts; let under = false;
    const t = until(s, () => { if (surfaceAt(env.index, m.pos) === 'building') under = true; return m.dig?.state === 'rise'; }, 9, { fire: true }); expect(t).toBeLessThan(8.5); expect(under).toBe(true); expect(m.hp).toBe(3); expect(airborne(m)).toBe(true);
    expect(until(s, () => m.dig?.state === 'up', 3)).toBeCloseTo(1.5, 1); expect(s.b.hearts).toBe(hearts - 1); expect(airborne(m)).toBe(false);
  });
  it('standing still, any vehicle gets clear in time by driving away from it, 0.3 s after the ground starts to shake', () => {
    for (const from of [5, -5]) { const s = stage(), m = s.mon('mole', { x: from, y: 0 }), me = { x: 0, y: 0 }; until(s, () => m.dig?.state === 'rise', 5); const hearts = s.b.hearts; let v = 0; for (let i = 0; i < 105; i++) { if (i > 18) v = Math.min(9, v + 11 * FRAME); me.x -= Math.sign(from) * v * FRAME; s.step({ pos: me }); } expect(m.dig!.state).toBe('up'); expect(s.b.hearts).toBe(hearts); }
  });
  it('sits dazed for 2.5 s, harmless and easy to hit, then digs in again', () => {
    const s = stage(), m = s.mon('mole', { x: 5, y: 0 }); until(s, () => m.dig?.state === 'up', 9); s.f.invulnSec = 0; const hearts = s.b.hearts;
    expect(until(s, () => m.dig?.state !== 'up', 5)).toBeCloseTo(2.5, 1); expect(s.b.hearts).toBe(hearts);
    const t = stage(), n = t.mon('mole', { x: 5, y: 0 }); until(t, () => n.dig?.state === 'up', 9, { pos: { x: 5, y: -9 } }); n.pos = { x: 12, y: 0 }; n.hp = 1; t.run(0.6, { fire: true }); expect(t.kinds()).toEqual([]); expect(t.b.zaps).toBe(1);
  });
  it('always comes up again, after 8 s and the building it’s under at most, and only on open ground, even if it never reaches you', () => {
    const s = stage(), m = s.mon('mole', { x: 25, y: 25 }), me = { x: 40, y: 60 }; let ups = 0, was = '', since = 0, most = 0;
    for (let i = 0; i < 60 * 60; i++) { me.x += 12 * FRAME; if (me.x > 440) me.x = -440; s.step({ pos: me }); s.b.hearts = 5; const now = m.dig?.state ?? 'under'; if (now !== was && now === 'rise') { ups++; expect(surfaceAt(env.index, m.pos)).not.toBe('building'); most = Math.max(most, since); since = 0; } since = m.awake ? since + FRAME : 0; was = now; }
    expect(ups).toBeGreaterThan(2); expect(most).toBeLessThan(18);
  });
  it('a dash passes it by, Deflect throws it back, an EMP brings it up dazed, the decoy draws it', () => {
    const at = (skill: SkillId) => { const s = stage(newAbilities(skill)), m = s.mon('mole', { x: 3, y: 0 }); until(s, () => m.dig?.state === 'rise', 5); m.dig!.sec = M.riseSec - 0.02; return { s, m, hearts: s.b.hearts }; };
    const a = at('emp'); a.s.ab.dashSec = 0.3; a.s.step(); a.s.step(); expect(a.s.b.hearts).toBe(a.hearts);
    const b = at('deflect'); pressSkill(b.s.ab, {} as QuestState, O, 0); b.s.step(); b.s.step(); expect(b.s.b.hearts).toBe(b.hearts); expect(d(b.m.pos, O)).toBeGreaterThan(9); expect(b.m.dig!.state).toBe('up');
    const s = stage(), m = s.mon('mole', { x: 20, y: 0 }); s.step(); pressSkill(s.ab, { breakthrough: s.b } as unknown as QuestState, O, 0); s.step(); expect(m.dig!.state).toBe('up'); m.hp = 1; s.run(0.8, { fire: true }); expect(s.kinds()).toEqual([]);
    const t = stage(newAbilities('decoy')), n = t.mon('mole', { x: 30, y: 0 }); pressSkill(t.ab, {} as QuestState, { x: 40, y: 0 }, 0); const hearts = t.b.hearts; until(t, () => n.dig?.state === 'up', 5); expect(d(n.pos, { x: 40, y: 0 })).toBeLessThan(5); expect(t.b.hearts).toBe(hearts);
  });
});

describe('Swamp witch', () => {
  it('keeps about 30 m away and never hurts you', () => {
    const s = stage(), w = s.mon('witch', { x: 100, y: 0 }), hearts = s.b.hearts; s.run(25); expect(d(w.pos, O)).toBeLessThan(45); expect(d(w.pos, O)).toBeGreaterThan(20);
    w.pos = { x: 2, y: 0 }; s.run(1); expect(s.b.hearts).toBe(hearts); s.run(9); expect(d(w.pos, O)).toBeGreaterThan(18);
  });
  it('brings a popped monster back after 2 s with 1 health, once; the second time it gives nothing', () => {
    const s = stage(), w = s.mon('witch', { x: 30, y: 0 }), z = s.mon('zombie', { x: 20, y: 0 }); w.stunSec = 0; z.hp = 1; s.step({ fire: true }); s.run(0.6);
    expect(s.kinds()).toEqual(['witch']); expect(w.brew).toBeDefined(); expect(s.b.zaps).toBe(1);
    const t = until(s, () => s.b.monsters.length === 2, 4); expect(t).toBeGreaterThan(1); expect(t).toBeLessThan(2.1); const back = s.b.monsters[1]; expect([back.kind, back.hp, back.back]).toEqual(['zombie', 1, true]); expect(d(back.pos, { x: 20, y: 0 })).toBeLessThan(2);
    s.b.items = []; back.pos = { x: 12, y: 0 }; back.harmlessSec = 0; s.step({ fire: true }); s.run(0.5); expect(s.b.monsters.filter(m => m.kind === 'zombie')).toHaveLength(0); expect(s.b.zaps).toBe(1); expect(s.b.items).toEqual([]); expect(w.brew).toBeUndefined();
  });
  it('any hit, or an EMP, stops the brew; popping it ends it', () => {
    const brewing = () => { const s = stage(), w = s.mon('witch', { x: 24, y: 0 }), z = s.mon('slime', { x: 14, y: 0 }); s.step({ fire: true }); until(s, () => !!w.brew, 1); void z; return { s, w }; };
    const a = brewing(); until(a.s, () => a.w.hp < 3, 2, { fire: true }); expect(a.w.brew).toBeUndefined(); a.s.run(3); expect(a.s.kinds()).toEqual(['witch']);
    const b = brewing(); pressSkill(b.s.ab, { breakthrough: b.s.b } as unknown as QuestState, O, 0); b.s.step(); expect(b.w.brew).toBeUndefined();
  });
  it('not the King, a Splitter or its small ones, a Boom bug, a golden one or another witch, nor any farther than 25 m', () => {
    for (const [kind, o] of [['splitter', {}], ['mini', {}], ['boomBug', {}], ['witch', {}], ['slime', { golden: true }], ['slime', { back: true }]] as [Monster['kind'], Partial<Monster>][]) {
      const s = stage(), w = s.mon('witch', { x: 30, y: 0 }), z = s.mon(kind, { x: 14, y: 0 }); Object.assign(z, o, { hp: 1 }); s.step({ fire: true }); s.run(0.5); expect(s.b.monsters).not.toContain(z); expect(w.brew, kind).toBeUndefined();
    }
    const s = stage(), w = s.mon('witch', { x: 12, y: 40 }); w.stunSec = 0; s.mon('slime', { x: 12, y: 0 }); s.step({ fire: true }); s.run(0.4); expect(w.brew).toBeUndefined(); expect(W.reachM).toBe(25);
  });
});

/** A quiet solo castle fight. */
const fight = () => {
  const q = QUESTS.fight.start(env, 1).quest, b = q.fight!, ab = (q.abilities = newAbilities('emp'));
  b.monsters = []; b.spawnInSec = 1e9; b.toSpawn = 999; b.itemInSec = 1e9; q.counters.weapon = 3; b.castle = { pos: { x: 300, y: 0 }, r: 20, gates: [] };
  const mon = (kind: Monster['kind'], pos: Vec2) => { const m: Monster = { id: b.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1 }; b.monsters.push(m); return m; };
  const step = (o: { pos?: Vec2; fire?: boolean } = {}) => { QUESTS.fight.tick!(q, FRAME, env, { pos: { x: -400, y: 0 }, heading: 0, fire: false, speed: 0, crashed: false, ...o }); tickAbilities(ab, FRAME); };
  return { q, b, mon, step };
};
describe('in the castle game', () => {
  it('a Mole comes up on its way, and always once more just before the wall', () => {
    const f = fight(), m = f.mon('mole', { x: 150, y: 0 }); let ups: number[] = [], was = '';
    for (let i = 0; i < 60 * 80 && !f.q.over; i++) { f.step(); const now = m.dig?.state ?? ''; if (now === 'up' && was !== 'up') ups.push(d(m.pos, f.b.castle.pos)); was = now; }
    expect(f.q.over).toBe('overrun'); expect(ups.length).toBeGreaterThanOrEqual(2); expect(ups[ups.length - 1]).toBeLessThan(20 + WALL_M + 25);
  });
  it('a Swamp witch waits behind the others, brings them back for no extra kill, and comes on alone at the end', () => {
    const f = fight(), w = f.mon('witch', { x: 235, y: 20 }), z = f.mon('zombie', { x: 230, y: 0 }); f.mon('brute', { x: -300, y: 0 }).stunSec = 1e9; z.hp = 1; f.b.players[0].weapon = 3;
    f.step({ pos: { x: 215, y: 0 }, fire: true }); for (let i = 0; i < 20; i++) f.step({ pos: { x: 215, y: 0 } }); expect(w.brew).toBeDefined(); for (let i = 0; i < 140; i++) f.step(); const back = f.b.monsters.find(m => m.back)!; expect(back.kind).toBe('zombie');
    const zaps = f.q.counters.zaps; back.hp = 1; back.harmlessSec = 0; const p = { x: back.pos.x - 12, y: back.pos.y }; for (let i = 0; i < 40; i++) f.step({ pos: p, fire: true }); expect(f.b.monsters).not.toContain(back); expect(f.q.counters.zaps).toBe(zaps);
    w.pos = { x: 200, y: 0 }; w.hp = 3; w.next = -1; for (let i = 0; i < 60 * 25; i++) f.step(); expect(f.q.over).toBeFalsy(); expect(d(w.pos, f.b.castle.pos)).toBeGreaterThan(20 + WALL_M + 15);
    f.b.monsters = [w]; f.b.toSpawn = 0; for (let i = 0; i < 60 * 60 && !f.q.over; i++) f.step(); expect(f.q.over).toBe('overrun');
  });
});
export type _ = BMonster;
