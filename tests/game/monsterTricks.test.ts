import { describe, it, expect } from 'vitest';
import { ABILITY, newAbilities, pressSkill } from '../../src/game/abilities';
import { monsterKindsFor, startBreakthrough, newCarry } from '../../src/game/breakthrough';
import { armourStops, chainBlast, splitInto, stepFuse, turnBeetle } from '../../src/game/monsterTricks';
import type { Monster, MonsterKind, QuestState } from '../../src/game/quests/types';
import { O, d, env, stage } from '../fixtures/street';

const mk = (kind: MonsterKind, x: number, y = 0, hp = 2): Monster => ({ id: x * 1000 + y, kind, pos: { x, y }, hp, next: -1 });
const DEG = Math.PI / 180, dir = (deg: number) => ({ x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) });

describe('the tricks', () => {
  it('a Splitter leaves three small ones, 3 m apart, harmless for 0.6 s; nothing else splits', () => {
    let id = 50;
    const m = splitInto(mk('splitter', 5), () => id++);
    expect(m.map(x => [x.id, x.kind, x.hp, x.harmlessSec])).toEqual([[50, 'mini', 1, 0.6], [51, 'mini', 1, 0.6], [52, 'mini', 1, 0.6]]);
    expect(d(m[0].pos, m[1].pos)).toBeCloseTo(3); expect(d(m[0].pos, { x: 5, y: 0 })).toBeLessThan(2);
    expect(splitInto(mk('mini', 5), () => id++)).toEqual([]); expect(splitInto(mk('slime', 5), () => id++)).toEqual([]);
  });
  it('the fuse lights within 15 m and burns 2.5 s, even if you then leave', () => {
    const m = mk('boomBug', 0);
    expect(stepFuse(m, 0.1, { x: 15.1, y: 0 })).toBe(false); expect(m.fuse).toBeUndefined();
    expect(stepFuse(m, 0.1, { x: 14.9, y: 0 })).toBe(false); expect(m.fuse).toBe(2.5);
    let t = 0;
    while (!stepFuse(m, 0.1, { x: 500, y: 0 })) t += 0.1;
    expect(t).toBeCloseTo(2.4, 5);
    expect(stepFuse(mk('slime', 0), 9, O)).toBe(false);
  });
  it('a blast takes 3 from everything within 6 m and sets off the bugs in reach, one after another', () => {
    const a = mk('boomBug', 0), b = mk('boomBug', 5), c = mk('boomBug', 10), far = mk('boomBug', 17), brute = mk('brute', 12, 0, 6), both = mk('zombie', 3, 1, 3), out = mk('slime', -7);
    const r = chainBlast(a, [a, b, c, far, brute, both, out]);
    expect(r.bugs).toEqual([a, b, c]);
    expect(r.hurt).toEqual([{ m: brute, n: 3 }, { m: both, n: 6 }]);
  });
  it('a frog in the air is out of the blast’s reach', () => {
    const a = mk('boomBug', 0), frog = { ...mk('frog', 2), hop: { from: O, to: O, leftSec: 0.3 } };
    expect(chainBlast(a, [a, frog]).hurt).toEqual([]);
  });
  it('the Beetle’s armour covers the front 120°', () => {
    const m = { ...mk('beetle', 0), face: 0 };
    // Shots flying left (180°) meet its face.
    for (const [deg, stops] of [[180, true], [180 + 59, true], [180 - 59, true], [180 + 61, false], [180 - 61, false], [90, false], [0, false]] as const) expect(armourStops(m, dir(deg)), `${deg}`).toBe(stops);
    expect(armourStops({ ...m, kind: 'zombie' }, dir(180))).toBe(false);
  });
  it('it turns 1.2 rad/s at most, the short way round, so it can be out-turned at 10 m', () => {
    const m = mk('beetle', 0);
    turnBeetle(m, { x: 10, y: 0 }, 0.1); expect(m.face).toBeCloseTo(0);          // the first look is free
    turnBeetle(m, { x: 0, y: -10 }, 0.5); expect(m.face).toBeCloseTo(-0.6);
    // Round it at 10 m and 18 m/s: within a few seconds you're at its unarmoured side.
    let a = 0, open = false; m.face = 0;
    for (let i = 0; i < 240 && !open; i++) { a += 1.8 / 60; turnBeetle(m, { x: 10 * Math.cos(a), y: 10 * Math.sin(a) }, 1 / 60); open = !armourStops(m, { x: -Math.cos(a), y: -Math.sin(a) }); }
    expect(open).toBe(true);
  });
});

describe('in Breakthrough', () => {
  it('kinds by stage; the number of monsters doesn’t change', () => {
    expect(monsterKindsFor(1)).toEqual(['slime', 'bat']);
    expect(monsterKindsFor(2)).toEqual(['slime', 'bat', 'ghost', 'frog', 'splitter']);
    expect(monsterKindsFor(3)).toEqual(['slime', 'bat', 'ghost', 'frog', 'splitter', 'zombie', 'spider', 'boomBug']);
    expect(monsterKindsFor(4)).toEqual([...monsterKindsFor(3), 'brute', 'beetle', 'mole']); expect(monsterKindsFor(9)).toEqual([...monsterKindsFor(4), 'witch']);
    for (let s = 1; s <= 5; s++) expect(startBreakthrough(env, 3, { ...newCarry('taxi'), stage: s }).state.monsters).toHaveLength(10 + 4 * s);
  });

  it('a Splitter splits however it dies: goo, touching you, a dash, the truck', () => {
    const goo = stage(); goo.mon('splitter', { x: 20, y: 0 }, false).hp = 1; goo.b.weapon = 1;
    goo.step({ fire: true }); goo.run(0.6);
    expect(goo.kinds()).toEqual(['mini', 'mini', 'mini']); expect(goo.b.monsters.every(m => m.awake)).toBe(true); expect(goo.b.zaps).toBe(1);
    const touch = stage(); touch.mon('splitter', { x: 2, y: 0 }); touch.step();
    expect(touch.kinds()).toEqual(['mini', 'mini', 'mini']); expect(touch.b.hearts).toBe(4);
    const truck = stage(undefined, 'truck'); truck.mon('splitter', { x: 2, y: 0 }); truck.step({ speed: 8 });
    expect(truck.kinds()).toEqual(['mini', 'mini', 'mini']); expect(truck.b.hearts).toBe(truck.b.maxHearts);
    const dash = stage(); dash.mon('splitter', { x: 8, y: 0 }); dash.dash();
    expect(dash.kinds()).not.toContain('splitter'); expect(dash.b.hearts).toBe(5); expect(dash.b.zaps).toBeGreaterThan(0);
  });
  it('small ones on top of you do nothing for 0.6 s, then hurt; a popped one leaves nothing', () => {
    const s = stage(); s.mon('mini', { x: 1, y: 0 }).harmlessSec = 0.6;
    s.run(0.55); expect(s.b.hearts).toBe(5); expect(s.kinds()).toEqual(['mini']);
    s.run(0.1); expect(s.b.hearts).toBe(4); expect(s.kinds()).toEqual([]);
  });

  it('a bug touching you goes off: one heart, and brutes beside it feel it', () => {
    const s = stage(), brute = s.mon('brute', { x: 8, y: 0 }); s.mon('boomBug', { x: 4, y: 0 });
    s.step();
    expect(s.b.hearts).toBe(4); expect(brute.hp).toBe(3); expect(s.kinds()).toEqual(['brute']); expect(s.heard('bugBlast')).toBe(1);
    expect(s.b.zaps).toBe(0);   // it got you: no kill
  });
  it('five going off together cost one heart', () => {
    const s = stage(); for (let i = 0; i < 5; i++) s.mon('boomBug', { x: 4 + i * 0.5, y: i });
    s.run(0.5);
    expect(s.b.hearts).toBe(4); expect(s.kinds()).toEqual([]); expect(s.heard('bugBlast')).toBe(5);
  });
  it('popped from a distance it costs nothing, and what its blast pops counts', () => {
    const s = stage(); s.mon('boomBug', { x: 20, y: 0 }).hp = 1; s.mon('zombie', { x: 23, y: 0 });
    s.step({ fire: true }); s.run(0.7);
    expect(s.b.hearts).toBe(5); expect(s.kinds()).toEqual([]); expect(s.b.zaps).toBe(2);
  });
  it('its fuse runs out by itself', () => {
    const s = stage(); s.mon('boomBug', { x: 14, y: 0 }).frozenSec = 99;
    s.run(2.4); expect(s.kinds()).toEqual(['boomBug']);
    s.run(0.2); expect(s.kinds()).toEqual([]);
  });
  it('EMP stops the fuse for 3 s, then it burns on', () => {
    const s = stage(), m = s.mon('boomBug', { x: 14, y: 0 });
    s.run(0.5); const left = m.fuse!;
    m.stunSec = ABILITY.emp.freezeSec; s.run(2.9);
    expect(m.fuse).toBe(left); expect(s.kinds()).toEqual(['boomBug']);
    s.run(0.5); expect(m.fuse!).toBeLessThan(left);
  });
  it('a dash pops it without a scratch', () => {
    const s = stage(); s.mon('boomBug', { x: 8, y: 0 }); s.mon('boomBug', { x: 10, y: 1 }); s.dash();
    expect(s.kinds()).toEqual([]); expect(s.heard('hurt')).toBe(0);
  });
  it('Deflect throws it with its fuse still burning, and blocks a blast', () => {
    const ab = newAbilities('deflect'); pressSkill(ab, {} as QuestState, O, 0);
    const s = stage(ab), m = s.mon('boomBug', { x: 4, y: 0 }); m.fuse = 1.5;
    s.step(); expect(m.pos.x).toBeGreaterThan(12); expect(m.fuse).toBeLessThan(1.5); expect(s.b.hearts).toBe(5);
    m.pos = { x: 6, y: 0 }; m.fuse = 0.001; s.step();
    expect(s.kinds()).toEqual([]); expect(s.b.hearts).toBe(5);
  });
  it('it runs at a decoy and blows up there', () => {
    const ab = newAbilities('decoy'); pressSkill(ab, {} as QuestState, { x: 100, y: 0 }, 0);
    const s = stage(ab); s.mon('boomBug', { x: 112, y: 0 }); s.run(2.4);
    expect(s.kinds()).toEqual([]); expect(s.b.hearts).toBe(5); expect(ab.decoy?.hits).toBe(1);
  });

  it('goo clonks off a Beetle’s front, and hurts it from behind', () => {
    const s = stage(), m = s.mon('beetle', { x: 20, y: 0 }); m.stunSec = 99;
    m.face = Math.PI; s.step({ fire: true }); s.run(0.6);
    expect(m.hp).toBe(4); expect(s.heard('clonk')).toBe(1);
    m.face = 0; s.step({ fire: true }); s.run(0.6);
    expect(m.hp).toBe(3);
  });
  it('a sleeping one is armoured too, and a dash hurts it from any side', () => {
    const s = stage(), m = s.mon('beetle', { x: 50, y: 0 }, false); s.step({ fire: true }); s.run(1.5);
    expect(m.hp).toBe(4); expect(m.awake).toBe(true);
    const t = stage(), n = t.mon('beetle', { x: 8, y: 0 }); t.dash(); expect(n.hp).toBe(2);
  });
});
