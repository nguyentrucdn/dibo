import { describe, it, expect } from 'vitest';
import {
  SURVIVAL_TIERS, TIERS, newArsenal, hurtArsenal, pickUp, tickBoosts, arsenalMods, rollItem, setTier, DROP_WEIGHTS,
} from '../../src/game/arsenal';

const at = { x: 0, y: 0 };

describe('arsenal: ladder, items and boosts', () => {
  it('starts on a scooter with 3 hearts and gun 1', () => {
    const a = newArsenal(1);
    expect(TIERS[a.tier]).toBe('scooter');
    expect(a.hearts).toBe(3); expect(a.gun).toBe(1);
    expect(a.missiles).toBe(0); expect(a.bombs).toBe(0); expect(a.special).toBe('missiles'); expect(a.streetIn).toBe(20);
  });
  it('tiers match the table', () => {
    expect(SURVIVAL_TIERS.ifv).toEqual({ name: 'IFV', article: 'an', hearts: 6, speed: 0.9, power: 2, fireMul: 0.7, rangeM: 65, crushTier: 0 });
    expect(SURVIVAL_TIERS.mbt.hearts).toBe(9); expect(SURVIVAL_TIERS.mbt.crushTier).toBe(1);
    expect(SURVIVAL_TIERS.scooter).toEqual({ name: 'Scooter', article: 'a', hearts: 3, speed: 1.25, power: 1, fireMul: 0.8, rangeM: 55, crushTier: 0 });
    expect(SURVIVAL_TIERS.car).toEqual({ name: 'Car', article: 'a', hearts: 4, speed: 1.15, power: 1, fireMul: 1, rangeM: 60, crushTier: 0 });
    expect(SURVIVAL_TIERS.mbt).toEqual({ name: 'MBT', article: 'an', hearts: 9, speed: 0.7, power: 3, fireMul: 1.4, rangeM: 75, crushTier: 1 });
  });
  it('upgrade item moves up a tier with full hearts', () => {
    const a = newArsenal(1); a.hearts = 1;
    pickUp(a, 'upgrade');
    expect(a.tier).toBe(1); expect(a.hearts).toBe(4); expect(a.banner?.text).toBe('Car!');
  });
  it('upgrade on the Gunship does nothing', () => {
    const a = newArsenal(1); setTier(a, 4); a.hearts = 2; a.banner = null;
    pickUp(a, 'upgrade');
    expect(a.tier).toBe(4); expect(a.hearts).toBe(2); expect(a.banner).toBeNull();
  });
  it('losing the last heart above the scooter drops back with full hearts', () => {
    const a = newArsenal(1); setTier(a, 2); a.hearts = 1;
    expect(hurtArsenal(a, at)).toBe('dropped');
    expect(a.tier).toBe(1); expect(a.hearts).toBe(4); expect(a.banner?.text).toBe('Lost the IFV — back to a Car');
  });
  it('dropping to the IFV says "an IFV"', () => {
    const a = newArsenal(1); setTier(a, 3); a.hearts = 1;
    hurtArsenal(a, at);
    expect(a.banner?.text).toBe('Lost the MBT — back to an IFV');
  });
  it('one hit at 1 heart in the IFV drops exactly one tier', () => {
    const a = newArsenal(1); setTier(a, 2); a.hearts = 1;
    hurtArsenal(a, at);
    expect(TIERS[a.tier]).toBe('car'); expect(a.hearts).toBe(4);
  });
  it('losing the last heart on the scooter is dead', () => {
    const a = newArsenal(1); a.hearts = 1;
    expect(hurtArsenal(a, at)).toBe('dead');
    expect(a.hearts).toBe(0);
  });
  it('a hit with hearts to spare is ok and costs one', () => {
    const a = newArsenal(1);
    expect(hurtArsenal(a, at)).toBe('ok'); expect(a.hearts).toBe(2);
  });
  it('armour blocks hits', () => {
    const a = newArsenal(1); a.hearts = 1;
    pickUp(a, 'armour');
    expect(hurtArsenal(a, at)).toBe('ok'); expect(a.hearts).toBe(1);
    expect(a.fx.some(e => e.k === 'block')).toBe(true);
    tickBoosts(a, 10.01);
    expect(hurtArsenal(a, at)).toBe('dead');
  });
  it("picking up a boost again restarts it at 10 s, it doesn't add", () => {
    const a = newArsenal(1);
    pickUp(a, 'speed'); tickBoosts(a, 6); pickUp(a, 'speed');
    expect(a.boosts.speed).toBe(10);
  });
  it('speed boost multiplies by 1.4', () => {
    const a = newArsenal(1);
    expect(arsenalMods(a)).toMatchObject({ speedMul: 1.25, grip: 1 });
    pickUp(a, 'speed');
    expect(arsenalMods(a).speedMul).toBeCloseTo(1.75, 9);
  });
  it("repair stops at the tier's hearts", () => {
    const a = newArsenal(1); a.hearts = 2;
    pickUp(a, 'repair'); pickUp(a, 'repair');
    expect(a.hearts).toBe(3);
  });
  it('gun stops at 4', () => {
    const a = newArsenal(1);
    for (let i = 0; i < 6; i++) pickUp(a, 'weapon');
    expect(a.gun).toBe(4);
  });
  it('ammo stops at 9', () => {
    const a = newArsenal(1);
    for (let i = 0; i < 4; i++) { pickUp(a, 'missiles'); pickUp(a, 'bombs'); }
    expect(a.missiles).toBe(9); expect(a.bombs).toBe(9);
    const b = newArsenal(1); pickUp(b, 'missiles'); expect(b.missiles).toBe(3);
  });
  it('rollItem follows the weights', () => {
    expect(DROP_WEIGHTS.reduce((s, [, w]) => s + w, 0)).toBe(100);
    expect(rollItem(0)).toBe('repair');
    expect(rollItem(0.999)).toBe('rapid');
    expect(rollItem(0.25)).toBe('weapon');
  });
  it('tier change restarts the 75 s clock', () => {
    const a = newArsenal(1); a.tierSec = 80;
    pickUp(a, 'upgrade'); expect(a.tierSec).toBe(0);
    a.tierSec = 30; a.hearts = 1; hurtArsenal(a, at); expect(a.tierSec).toBe(0);
  });
  it('the banner fades after 1.5 s', () => {
    const a = newArsenal(1); pickUp(a, 'upgrade');
    tickBoosts(a, 1); expect(a.banner).not.toBeNull();
    tickBoosts(a, 0.6); expect(a.banner).toBeNull();
  });
});

import {
  stepCombat, newArsenal as fresh, setTier as toTier, type Arsenal, type ArsCtx,
} from '../../src/game/arsenal';
import { addEnemy, newField, type EnemyField } from '../../src/game/enemies';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';
import type { QuestEnv } from '../../src/game/quests/types';

const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 600 },
  roads: [{ id: 'r', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: -250, y: 0 }, { x: 250, y: 0 }] }],
  areas: [], pois: [],
};
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const DT = 1 / 60;
const ctx = (o: Partial<ArsCtx> = {}): ArsCtx => ({ pos: { x: 0, y: 0 }, heading: 0, fire: false, special: false, swap: false, ...o });
const run = (a: Arsenal, f: EnemyField, secs: number, o: Partial<ArsCtx> = {}) => {
  for (let i = 0; i < Math.round(secs / DT); i++) stepCombat(a, f, DT, env, ctx(o));
};
const shooter = (f: EnemyField, x: number, y: number, hp = 3) => { const e = addEnemy(f, 'turret', { x, y }); e.hp = hp; return e; };

describe('arsenal: combat', () => {
  it('the gun kills a turret ahead and counts it', () => {
    const a = fresh(1), f = newField(1);
    shooter(f, 20, 0);
    run(a, f, 2, { fire: true });
    expect(f.enemies).toHaveLength(0); expect(a.kills).toBe(1);
    expect(a.fx.some(e => e.k === 'boom')).toBe(true);
  });
  it('IFV shots do 2 damage', () => {
    const a = fresh(1), f = newField(1); toTier(a, 2);
    const e = shooter(f, 20, 0);
    stepCombat(a, f, DT, env, ctx({ fire: true }));
    run(a, f, 1.5);
    expect(e.hp).toBe(1);
  });
  it('rapid halves the cooldown', () => {
    const count = (rapid: boolean) => {
      const a = fresh(1), f = newField(1); if (rapid) a.boosts.rapid = 10;
      let n = 0;
      for (let i = 0; i < 120; i++) { stepCombat(a, f, 1 / 120, env, ctx({ fire: true })); n += a.fx.filter(e => e.k === 'shoot').length; a.fx = []; }
      return n;
    };
    expect(count(true)).toBeGreaterThanOrEqual(1.8 * count(false));
  });
  it('a missile homes onto a shooter off to the side', () => {
    const a = fresh(1), f = newField(1); a.missiles = 3;
    shooter(f, 40 * Math.cos(Math.PI / 3), 40 * Math.sin(Math.PI / 3));
    stepCombat(a, f, DT, env, ctx({ special: true }));
    expect(a.missiles).toBe(2);
    expect(a.fx.some(e => e.k === 'launch')).toBe(true);
    run(a, f, 3);
    expect(f.enemies).toHaveLength(0); expect(a.kills).toBe(1);
    expect(a.fx.some(e => e.k === 'blast')).toBe(true);
  });
  it('a missile with no target flies straight and expires', () => {
    const a = fresh(1), f = newField(1); a.missiles = 1;
    stepCombat(a, f, DT, env, ctx({ special: true }));
    expect(a.missileList).toHaveLength(1);
    run(a, f, 0.5);
    expect(a.missileList[0].pos.y).toBeCloseTo(0, 6); expect(a.missileList[0].pos.x).toBeGreaterThan(20);
    expect(() => run(a, f, 3)).not.toThrow();
    expect(a.missileList).toHaveLength(0);
  });
  it('a bomb blows up after 1.5 s and hits everything within 12 m', () => {
    const a = fresh(1), f = newField(1); a.bombs = 1;
    const near = shooter(f, -9, 0), mid = shooter(f, -13, 0), far = shooter(f, -18, 0);   // a machine is 5.5 m to its edge
    stepCombat(a, f, DT, env, ctx({ special: true }));
    expect(a.bombs).toBe(0); expect(a.bombList).toHaveLength(1);
    run(a, f, 1.4);
    expect(f.enemies).toHaveLength(3);
    run(a, f, 0.2);
    expect(f.enemies).not.toContain(near); expect(f.enemies).not.toContain(mid); expect(f.enemies).toContain(far);
    expect(a.kills).toBe(2); expect(a.bombList).toHaveLength(0);
  });
  it('a bomb goes off early when a shooter is within 3 m', () => {
    const a = fresh(1), f = newField(1); a.bombs = 1;
    shooter(f, -2, 0);
    stepCombat(a, f, DT, env, ctx({ special: true }));
    run(a, f, 0.1);
    expect(f.enemies).toHaveLength(0); expect(a.bombList).toHaveLength(0);
  });
  it('SPECIAL with no ammo does nothing; SWAP needs both kinds', () => {
    const a = fresh(1), f = newField(1);
    stepCombat(a, f, DT, env, ctx({ special: true, swap: true }));
    expect(a.missileList).toHaveLength(0); expect(a.bombList).toHaveLength(0); expect(a.special).toBe('missiles');
    a.missiles = 3;
    stepCombat(a, f, DT, env, ctx({ swap: true }));
    expect(a.special).toBe('missiles');
    a.bombs = 3;
    stepCombat(a, f, DT, env, ctx({ swap: true }));
    expect(a.special).toBe('bombs');
    stepCombat(a, f, DT, env, ctx({ special: true }));
    expect(a.bombs).toBe(2); expect(a.missiles).toBe(3);
  });
  it('missiles first, then bombs when missiles run out', () => {
    const a = fresh(1), f = newField(1); a.missiles = 1; a.bombs = 2;
    stepCombat(a, f, DT, env, ctx({ special: true }));
    expect(a.missiles).toBe(0); expect(a.bombs).toBe(2);
    stepCombat(a, f, DT, env, ctx({ special: true }));
    expect(a.bombs).toBe(1);
  });
  it('kills drop items about 40% of the time, one roll per kill even in one blast', () => {
    const a = fresh(7), f = newField(1);
    for (let round = 0; round < 20; round++) {
      for (let i = 0; i < 10; i++) shooter(f, -1.5 + Math.cos(i), Math.sin(i), 1);
      a.bombs = 1; a.bombList = [];
      stepCombat(a, f, DT, env, ctx({ special: true }));
      run(a, f, 0.2);
    }
    expect(a.kills).toBe(200);
    expect(a.items.length).toBeGreaterThanOrEqual(60); expect(a.items.length).toBeLessThanOrEqual(100);
  });
});
