import { describe, it, expect } from 'vitest';
import { ABILITY, newAbilities, pressSkill } from '../../src/game/abilities';
import { JUMP_SEC, STUCK_SEC } from '../../src/game/battle/battle';
import { createFog } from '../../src/game/fog';
import type { QuestState } from '../../src/game/quests/types';
import { startRun, stepRun } from '../../src/game/run';
import { surfaceAt } from '../../src/map/spatial';
import { O, d, env, grid, stage } from '../fixtures/street';

const deflect = () => { const ab = newAbilities('deflect'); pressSkill(ab, {} as QuestState, O, 0); return ab; };
const spider = (s: ReturnType<typeof stage>, x = 25, y = 0) => { const m = s.mon('spider', { x, y }); m.cd = 0.01; m.frozenSec = 999; return m; };

describe('Breakthrough’s frogs', () => {
  it('jump every 3 s, up to 25 m, once awake', () => {
    const s = stage(), frog = s.mon('frog', { x: 100, y: 0 });
    s.run(2.95); expect(frog.hop).toBeUndefined();
    s.run(0.1); expect(frog.hop).toBeDefined();
    expect(d(frog.hop!.from, frog.hop!.to)).toBeCloseTo(25);
    s.run(JUMP_SEC); expect(frog.hop).toBeUndefined();
    s.run(2.9); expect(frog.hop).toBeUndefined(); s.run(0.2); expect(frog.hop).toBeDefined();
    const z = stage(), asleep = z.mon('frog', { x: 100, y: 0 }, false); z.run(4); expect(asleep.hop).toBeUndefined();
  });
  it('land on open ground, short of a building', () => {
    const s = stage(), frog = s.mon('frog', { x: 25, y: 50 }); frog.cd = 0.01;
    s.step({ pos: { x: 25, y: 20 } });
    expect(frog.hop).toBeDefined(); expect(surfaceAt(env.index, frog.hop!.to)).not.toBe('building');
  });
  it('can’t be hit in the air, and hurt within 5 m of the landing', () => {
    const s = stage(), frog = s.mon('frog', { x: 20, y: 0 }); frog.cd = 0.01;
    s.step({ fire: true }); expect(frog.hop).toBeDefined();
    s.run(JUMP_SEC - 0.05, { fire: true }); expect(frog.hp).toBe(2); expect(s.b.hearts).toBe(5);
    s.run(0.1); expect(s.b.hearts).toBe(4); expect(s.kinds()).toEqual([]);
    const t = stage(); t.mon('frog', { x: 20, y: 0 }).cd = 0.01; t.step(); t.run(JUMP_SEC + 0.02, { pos: { x: 0, y: -12 } });
    expect(t.b.hearts).toBe(5); expect(t.kinds()).toEqual(['frog']);
  });
  it('Deflect throws one that lands on you; a decoy draws the jump', () => {
    const s = stage(deflect()), frog = s.mon('frog', { x: 5, y: 0 }); frog.hop = { from: { x: 20, y: 0 }, to: { x: 3, y: 0 }, leftSec: 0.05 };
    s.run(0.1); expect(s.b.hearts).toBe(5); expect(d(frog.pos, O)).toBeGreaterThan(9);
    const ab = newAbilities('decoy'); pressSkill(ab, {} as QuestState, { x: 100, y: 0 }, 0);
    const t = stage(ab), f2 = t.mon('frog', { x: 120, y: 0 }); f2.cd = 0.01; t.step();
    expect(d(f2.hop!.to, { x: 100, y: 0 })).toBeLessThan(0.1);
  });
  it('EMP holds one still, jump clock and all', () => {
    const s = stage(), frog = s.mon('frog', { x: 100, y: 0 }); frog.cd = 0.5; frog.stunSec = 1;
    s.run(0.9); expect(frog.hop).toBeUndefined(); expect(frog.cd).toBe(0.5);
  });
});

describe('Breakthrough’s spiders', () => {
  it('shoot a web every 6 s at you within 30 m; it holds you 1.5 s', () => {
    const s = stage(), m = spider(s);
    s.step(); expect(s.b.webs).toHaveLength(1); expect(m.cd).toBe(6);
    s.run(1.3); expect(s.b.stuckSec).toBeGreaterThan(1); expect(s.b.stuckSec).toBeLessThanOrEqual(STUCK_SEC); expect(s.b.webs).toHaveLength(0);
    s.run(1.5); expect(s.b.stuckSec).toBe(0); expect(s.b.hearts).toBe(5);
    const far = stage(); spider(far, 40); far.run(1); expect(far.b.webs).toHaveLength(0);
    const asleep = stage(); asleep.mon('spider', { x: 100, y: 0 }, false); asleep.run(7); expect(asleep.b.webs).toHaveLength(0);
  });
  it('buildings stop a web', () => {
    const s = stage(); s.b.webs.push({ pos: { x: 25, y: 50 }, dir: { x: 0, y: -1 }, leftM: 30 });
    s.run(1, { pos: { x: 25, y: 25 } }); expect(s.b.webs).toHaveLength(0); expect(s.b.stuckSec).toBe(0);
  });
  it('a dash slips through, Deflect stops it, the decoy catches it', () => {
    const web = () => ({ pos: { x: 6, y: 0 }, dir: { x: -1, y: 0 }, leftM: 30 });
    const s = stage(); s.b.webs.push(web()); s.ab.dashSec = 0.35; s.run(0.3); expect(s.b.stuckSec).toBe(0);
    const t = stage(deflect()); t.b.webs.push(web()); t.run(0.3); expect(t.b.stuckSec).toBe(0); expect(t.b.webs).toHaveLength(0); expect(t.ab.stopped).toBe(true);
    const ab = newAbilities('decoy'); pressSkill(ab, {} as QuestState, { x: 100, y: 0 }, 0);
    const u = stage(ab); u.b.webs.push({ pos: { x: 110, y: 0 }, dir: { x: -1, y: 0 }, leftM: 30 }); u.run(0.6); expect(ab.decoy!.hits).toBe(1);
  });

  const webbed = () => {
    const s = startRun(env, createFog(grid), 5, 'breakthrough'), b = s.quest.breakthrough!;
    b.monsters = []; s.quest.enemies!.enemies = []; b.stuckSec = 1; s.vehicle = { pos: { ...O }, heading: 0, speed: 0, wobbleSec: 0 };
    return { s, b, go: (o = {}) => stepRun(s, { throttle: 1, steer: 0, honk: false, ...o }, 1 / 60, env) };
  };
  it('webbed: you can’t drive, but you can fire and use your skill', () => {
    const { s, b, go } = webbed();
    for (let i = 0; i < 30; i++) go({ honk: true, ability: i === 0 });
    expect(s.vehicle.pos).toEqual(O); expect(b.shots.length).toBeGreaterThan(0); expect(s.quest.abilities!.skillCd).toBeGreaterThan(0);
  });
  it('a dash frees you', () => {
    const { s, b, go } = webbed(); go({ dash: true }); go();
    expect(b.stuckSec).toBe(0); expect(s.vehicle.pos.x).toBeGreaterThan(0.5);
  });
  it('EMP clears the webs in reach', () => {
    const s = stage(); s.b.webs.push({ pos: { x: 10, y: 0 }, dir: { x: -1, y: 0 }, leftM: 30 }, { pos: { x: ABILITY.emp.r + 5, y: 0 }, dir: { x: 1, y: 0 }, leftM: 30 });
    pressSkill(s.ab, { breakthrough: s.b } as QuestState, O, 0); expect(s.b.webs).toHaveLength(1);
  });
});
