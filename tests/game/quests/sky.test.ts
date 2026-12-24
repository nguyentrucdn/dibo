import { describe, it, expect } from 'vitest';
import { QUESTS } from '../../../src/game/quests';
import { startRun, stepRun, isOver } from '../../../src/game/run';
import { addEnemy, newField, stepEnemies } from '../../../src/game/enemies';
import { createFog } from '../../../src/game/fog';
import { SHOOTER_HP } from '../../../src/game/breakthrough';
import { craftOf } from '../../../src/game/arsenal';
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

describe('3D Survival', () => {
  it('you fly the Starfighter from the first second, always moving', () => {
    let s = fresh();
    expect(s.quest.kind).toBe('sky'); expect(craftOf(s.quest.arsenal!)).toBe('star'); expect(s.quest.counters.hearts).toBe(5);
    s.quest.enemies!.enemies = [];
    for (let i = 0; i < 120; i++) s = stepRun(s, idle, 1 / 60, env);
    expect(s.vehicle.speed).toBeGreaterThan(15); expect(craftOf(s.quest.arsenal!)).toBe('star');
  });
  it('the last heart ends it: there is no other ride to drop back to', () => {
    let s = fresh();
    for (let n = 4; n >= 0; n--) { s = hit(s); expect(s.quest.counters.hearts).toBe(n); }
    expect(isOver(s)).toBe(true); expect(s.quest.over).toBe('defeated');
  });
  it('enemies are as tough as on Survival’s scooter, and there are no upgrades, flights or Minelayers', () => {
    const s = fresh(), q = s.quest, a = q.arsenal!, f = q.enemies!;
    q.counters.sec = 600; a.giantAt = a.airshipAt = 1e9; a.tierSec = 1e4;
    const kinds = new Set<string>();
    for (let i = 0; i < 150; i++) {
      f.enemies = []; f.invulnSec = 1e9; q.counters.spawnIn = 0; q.counters.moveIn = 0; a.monsters = [];
      QUESTS.sky.tick!(q, 1 / 60, env, { pos: s.vehicle.pos, heading: 0, fire: false, speed: 9, crashed: false });
      for (const e of f.enemies) { kinds.add(e.kind); expect(e.hp).toBe(SHOOTER_HP[e.kind]); }
      expect(a.items.some(it => ['upgrade', 'scifi', 'fly', 'jet', 'ufo'].includes(it.kind))).toBe(false);
    }
    expect(kinds.size).toBeGreaterThan(5); expect(kinds.has('minelayer')).toBe(false);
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
    expect(fresh().quest.enemies!.leads).toBe(true); expect(startRun(env, createFog(map), 5, 'survival').quest.enemies!.leads).toBeUndefined();
  });
  it('more of them, sooner: six to start with, and they come faster than in Survival', () => {
    const count = (kind: 'sky' | 'survival') => { let s = startRun(env, createFog(map), 5, kind); const from = s.quest.enemies!.enemies.length, at = { ...s.vehicle.pos }; s.quest.arsenal!.giantAt = 1e9; for (let i = 0; i < 60 * 30; i++) { s.quest.enemies!.invulnSec = 1e9; s.quest.arsenal!.monsters = []; s.vehicle = { ...s.vehicle, pos: { ...at } }; s = stepRun(s, idle, 1 / 30, env); } return [from, s.quest.enemies!.enemies.length - from]; };
    const [from, more] = count('sky'), [, usual] = count('survival');
    expect(from).toBe(6); expect(more).toBeGreaterThan(usual * 1.5);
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
