import { describe, it, expect } from 'vitest';
import { QUESTS } from '../../../src/game/quests';
import { startRun, stepRun, isOver } from '../../../src/game/run';
import { addEnemy, newField, stepEnemies } from '../../../src/game/enemies';
import { createFog } from '../../../src/game/fog';
import { SKY_HP_MOST } from '../../../src/game/quests/heat';
import { SHOOTER_HP } from '../../../src/game/breakthrough';
import { SKY_FIRST_UPGRADE_SEC, SKY_RIDES, craftOf, pickUp, tierDef } from '../../../src/game/arsenal';
import { loadSettings, defaultSave, loadSave, recordSurvival, SAVE_KEY, SETTINGS_KEY } from '../../../src/game/save';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { QuestEnv } from '../../../src/game/quests/types';
import { GROUPS, recordRows } from '../../../src/scenes/menuModel';
import { loadFixtureMap } from '../../fixtures';

const map = loadFixtureMap();
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const fresh = () => startRun(env, createFog(map), 5, 'sky');
const idle = { throttle: 0, steer: 0, honk: false };
const hit = (s: ReturnType<typeof fresh>) => {
  const f = s.quest.enemies!; f.enemies = []; f.graceSec = 0; f.invulnSec = 0;
  f.bullets = [{ kind: 'bolt', pos: { ...s.vehicle.pos }, vel: { x: 1, y: 0 }, r: 3, leftM: 10, flownM: 0 }];
  return stepRun(s, idle, 1 / 60, env);
};

describe('Flight Survival', () => {
  const ride = (s: ReturnType<typeof fresh>) => tierDef(s.quest.arsenal!).name;
  it('you start in a helicopter, in the air and always flying; it can hover', () => {
    let s = fresh();
    expect(s.quest.kind).toBe('sky'); expect(ride(s)).toBe('Helicopter'); expect(craftOf(s.quest.arsenal!)).toBe('heli'); expect(s.quest.counters.hearts).toBe(4);
    s.quest.enemies!.enemies = [];
    for (let i = 0; i < 120; i++) s = stepRun(s, idle, 1 / 60, env);
    expect(Math.abs(s.vehicle.speed)).toBeLessThan(1); expect(s.quest.arsenal!.air.up).toBe(true);
  });
  it('each upgrade is a choice of two aircraft, up to two sci-fi ones', () => {
    const names = [['Jet', 'Racer'], ['Starfighter', 'Stealth wing'], ['Nova', 'Saucer']];
    for (const second of [false, true]) {
      const s = fresh(), a = s.quest.arsenal!;
      names.forEach((n, i) => { pickUp(a, second ? 'scifi' : 'upgrade'); expect(ride(s)).toBe(n[second ? 1 : 0]); expect(a.tier).toBe(i + 1); expect(a.hearts).toBe(tierDef(a).hearts); });
      pickUp(a, 'upgrade'); expect(a.tier).toBe(3); expect(ride(s)).toBe(names[2][second ? 1 : 0]);
    }
    // Faster, tougher or stronger every time.
    SKY_RIDES.slice(1).forEach((pair, i) => { for (const r of pair) for (const b of SKY_RIDES[i]) { expect(r!.hearts).toBeGreaterThan(b!.hearts - 1); const dps = (x: typeof r) => (x!.power * x!.guns!.length) / x!.fireMul; expect(dps(r)).toBeGreaterThan(dps(b)); } });
  });
  it('the two discs come together after a while, farther apart than on the street; planes keep moving, and each has its trick', () => {
    let s = fresh(); const q = s.quest, a = q.arsenal!, at = { ...s.vehicle.pos };
    a.tierSec = SKY_FIRST_UPGRADE_SEC - 0.2; const step = () => { q.enemies!.enemies = []; a.monsters = []; a.items = a.items.filter(i => i.kind === 'upgrade' || i.kind === 'scifi'); s.vehicle = { ...s.vehicle, pos: { ...at }, speed: 0 }; s = stepRun(s, idle, 1 / 30, env); };
    step(); expect(a.items).toHaveLength(0); for (let i = 0; i < 40; i++) step();
    expect(a.items.map(i => i.kind).sort()).toEqual(['scifi', 'upgrade']); expect(Math.hypot(a.items[0].pos.x - a.items[1].pos.x, a.items[0].pos.y - a.items[1].pos.y)).toBeCloseTo(22, 3);
    pickUp(a, 'upgrade'); expect(craftOf(a)).toBe('jet'); a.items = [];
    for (let i = 0; i < 90; i++) { q.enemies!.invulnSec = 9; s = stepRun(s, idle, 1 / 60, env); } expect(s.vehicle.speed).toBeGreaterThan(12);
    pickUp(a, 'upgrade'); pickUp(a, 'scifi'); expect(craftOf(a)).toBe('ufo');
  });
  it('out of hearts you drop back one aircraft, to the one you had; in the helicopter it is over', () => {
    let s = fresh(); const a = s.quest.arsenal!; pickUp(a, 'scifi'); pickUp(a, 'upgrade'); expect(ride(s)).toBe('Starfighter');
    a.hearts = 1; s = hit(s); expect(ride(s)).toBe('Racer'); expect(a.banner!.text).toContain('Lost the Starfighter');
    a.hearts = 1; s = hit(s); expect(ride(s)).toBe('Helicopter'); expect(isOver(s)).toBe(false);
    for (let n = 3; n >= 0; n--) { s = hit(s); expect(s.quest.counters.hearts).toBe(n); }
    expect(s.quest.over).toBe('defeated');
  });
  it('enemies get tougher with your aircraft and with time (up to a point); there are no flights to pick up, and no Minelayers', () => {
    for (const tier of [0, 3]) {
      const s = fresh(), q = s.quest, a = q.arsenal!, f = q.enemies!; for (let i = 0; i < tier; i++) pickUp(a, 'upgrade');
      q.counters.sec = 600; a.giantAt = a.airshipAt = 1e9;
      const kinds = new Set<string>();
      for (let i = 0; i < 150; i++) {
        f.enemies = []; f.invulnSec = 1e9; q.counters.spawnIn = 0; q.counters.moveIn = 0; a.monsters = [];
        QUESTS.sky.tick!(q, 1 / 60, env, { pos: s.vehicle.pos, heading: 0, fire: false, speed: 9, crashed: false });
        for (const e of f.enemies) { kinds.add(e.kind); expect(e.hp).toBe(SHOOTER_HP[e.kind] + tier + SKY_HP_MOST); }
        expect(a.items.some(it => ['fly', 'jet', 'ufo'].includes(it.kind))).toBe(false);
      }
      expect(kinds.size).toBeGreaterThan(5); expect(kinds.has('minelayer')).toBe(false);
    }
  });
  it('turrets aim where you will be, so flying straight on gets you hit; anywhere else they aim at where you are', () => {
    const miss = (leads: boolean, turn: number) => {
      const f = newField(1); if (leads) f.leads = true;
      const e = addEnemy(f, 'turret', { x: 40, y: 30 }); e.cd = 0;
      let p = { x: 0, y: 0 }, h = 0, best = 1e9;
      for (let i = 0; i < 240; i++) {
        h += turn / 60; const v = { x: Math.cos(h) * 30, y: Math.sin(h) * 30 }; p = { x: p.x + v.x / 60, y: p.y + v.y / 60 };
        f.invulnSec = 9; stepEnemies(f, 1 / 60, p, v, () => false); if (f.bullets.length) e.cd = 9;
        for (const b of f.bullets) best = Math.min(best, Math.hypot(b.pos.x - p.x, b.pos.y - p.y));
      }
      return best;
    };
    expect(miss(true, 0)).toBeLessThan(3); expect(miss(false, 0)).toBeGreaterThan(5); expect(miss(true, -1.2)).toBeGreaterThan(5);
    let s = fresh(); s = stepRun(s, idle, 1 / 60, env); expect(s.quest.enemies!.leads).toBe(false); pickUp(s.quest.arsenal!, 'upgrade'); s = stepRun(s, idle, 1 / 60, env); expect(s.quest.enemies!.leads).toBe(true); expect(startRun(env, createFog(map), 5, 'survival').quest.enemies!.leads).toBeUndefined();
  });
  it('three to start with, as in Survival; the better your aircraft, and the longer you last, the faster they come', () => {
    const count = (tier: number, from = 0) => { let s = fresh(); expect(s.quest.enemies!.enemies).toHaveLength(3); const at = { ...s.vehicle.pos }, a = s.quest.arsenal!; a.giantAt = a.airshipAt = 1e9; s.quest.counters.sec = from; for (let i = 0; i < tier; i++) pickUp(a, 'upgrade'); for (let i = 0; i < 60 * 30; i++) { s.quest.enemies!.invulnSec = 1e9; a.monsters = []; a.items = []; s.vehicle = { ...s.vehicle, pos: { ...at } }; s = stepRun(s, idle, 1 / 30, env); } return s.quest.enemies!.enemies.length - 3; };
    const low = count(0); expect(low).toBeLessThan(6); expect(count(3)).toBeGreaterThan(low * 1.8); expect(count(0, 240)).toBeGreaterThan(low * 1.8);
  });
  it('has its own records, apart from Survival’s', () => {
    const a = recordSurvival(defaultSave(), 'hanoi', 90, 1200, 'sky');
    expect(a).toMatchObject({ high: 1200, isNewHigh: true, best: 90 }); expect(a.save.survivalHigh).toBeUndefined();
    expect(recordSurvival(a.save, 'hanoi', 50, 700)).toMatchObject({ high: 700, isNewHigh: true });
    const store = { getItem: (k: string) => (k === SAVE_KEY ? JSON.stringify({ ...a.save, skyBest: 'x' }) : null) } as unknown as Storage;
    expect(loadSave(store).skyHigh).toEqual({ hanoi: 1200 }); expect(loadSave(store).skyBest).toBeUndefined();
    expect(recordRows(a.save, id => id).map(r => r.value)).toContain('1,200');
  });
  it('is in the Battle menu, and the choice is remembered', () => {
    expect(GROUPS.battle).toContain('sky');
    expect(loadSettings({ getItem: (k: string) => (k === SETTINGS_KEY ? '{"quest":"sky"}' : null) } as unknown as Storage).quest).toBe('sky');
  });
});
