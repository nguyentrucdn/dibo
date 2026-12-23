import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { startRun, stepRun, type RunInput, type RunState } from '../../src/game/run';
import { ABILITY, newAbilities, pressSkill, rechargeShare, tickAbilities, type SkillId } from '../../src/game/abilities';
import { SURVIVAL_TIERS, TIERS, setTier } from '../../src/game/arsenal';
import { createFog } from '../../src/game/fog';
import { MAX_SPEED } from '../../src/game/vehicle';
import type { QuestEnv, QuestKind } from '../../src/game/quests/types';
import { MAP_MARGIN_M, createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

/** A road grid every 50 m (gentle bends give the street assist something to pull on), and a block of flats at x 200–230. */
const roads: MapData['roads'] = [];
for (let y = -200; y <= 200; y += 50) roads.push({ id: `h${y}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 13 }, (_, i) => ({ x: -300 + 50 * i, y })) });
for (let x = -300; x <= 300; x += 50) roads.push({ id: `v${x}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 9 }, (_, i) => ({ x, y: -200 + 50 * i })) });
const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 640, h: 440 }, roads, pois: [],
  areas: [{ id: 'flats', kind: 'building', ring: [{ x: 210, y: 10 }, { x: 240, y: 10 }, { x: 240, y: 40 }, { x: 210, y: 40 }] }],
};
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
const henv: QuestEnv = { map: hanoi, index: createSpatialIndex(hanoi), featured: new Set(), level: 1 };
const idle: RunInput = { throttle: 0, steer: 0, honk: false };

/** A Survival run with nobody about, parked at `at`. */
const quiet = (at = { x: 0, y: 0 }, heading = 0): RunState => {
  const s = startRun(env, createFog(map), 3, 'survival');
  s.quest.enemies!.enemies = []; s.quest.counters.spawnIn = 1e9; s.quest.arsenal!.streetIn = 1e9;
  s.vehicle = { pos: { ...at }, heading, speed: 0, wobbleSec: 0 };
  return s;
};
/** Press dash, then step until the dash is over. */
const dash = (s: RunState, dt = 1 / 60, input = idle, e = env) => {
  stepRun(s, { ...input, dash: true }, dt, e);
  for (let i = 0; i < 100 && s.quest.abilities!.dashSec > 0; i++) stepRun(s, input, dt, e);
  return s;
};

describe('who gets abilities', () => {
  it('only the three fighting quests', () => {
    for (const k of ['fight', 'breakthrough', 'survival'] as QuestKind[]) expect(startRun(henv, createFog(hanoi), 1, k).quest.abilities?.skill, k).toBe('deflect');
    for (const k of ['classic', 'batch', 'combo', 'taxi', 'pup', 'race'] as QuestKind[]) expect(startRun(henv, createFog(hanoi), 1, k).quest.abilities, k).toBeUndefined();
    expect(startRun({ ...env, skill: 'emp' }, createFog(map), 1, 'survival').quest.abilities!.skill).toBe('emp');
  });
  it('a delivery ignores both presses', () => {
    const play = (o: Partial<RunInput>) => {
      const s = startRun(henv, createFog(hanoi), 4, 'classic');
      for (let i = 0; i < 60; i++) stepRun(s, { throttle: 1, steer: 0.1, honk: false, ...o }, 1 / 60, henv);
      return { v: s.vehicle, q: s.quest };
    };
    expect(play({ dash: true, ability: true })).toEqual(play({}));
  });
});

describe('dash', () => {
  it('covers about 16 m whatever the vehicle or frame time', () => {
    for (const tier of [0, 3]) for (const dt of [1 / 60, 1 / 30, 0.1]) {
      const s = quiet(); setTier(s.quest.arsenal!, tier);
      dash(s, dt);
      expect(s.vehicle.pos.x, `tier ${tier} dt ${dt}`).toBeGreaterThanOrEqual(15);
      // The last 0.1 s frame also holds 0.05 s of ordinary driving (at most 1.25 m).
      expect(s.vehicle.pos.x, `tier ${tier} dt ${dt}`).toBeLessThanOrEqual(dt === 0.1 ? 17.1 : 16.5);
    }
  });
  it('ignores the stick and the pull of the street', () => {
    expect(dash(quiet(undefined, 0.3), 1 / 60, { ...idle, steer: 1 }).vehicle.heading).toBe(0.3);
    expect(dash(quiet(undefined, 0.3)).vehicle.heading).toBe(0.3);
  });
  it("afterwards you're at your top speed, not coasting on from 45 m/s", () => {
    for (const tier of [0, 3]) {
      const s = quiet(); setTier(s.quest.arsenal!, tier);
      dash(s);
      expect(s.vehicle.speed).toBeCloseTo(MAX_SPEED * SURVIVAL_TIERS[TIERS[tier]].speed, 5);
    }
  });
  it('a wall ends it, free of charge, even on slow frames', () => {
    for (const dt of [1 / 60, 0.1]) {
      const s = quiet({ x: 202, y: 25 });
      stepRun(s, { ...idle, dash: true }, dt, env);
      for (let i = 0; i < 60 && s.quest.abilities!.dashSec > 0; i++) stepRun(s, idle, dt, env);
      expect(surfaceAt(env.index, s.vehicle.pos)).not.toBe('building');
      expect(s.vehicle.pos.x).toBeGreaterThan(207);
      expect(s.quest.abilities!.dashSec).toBe(0);
      expect(s.vehicle.speed).toBe(0); expect(s.vehicle.wobbleSec).toBe(0);
      expect(s.elapsedSec).toBeLessThan(0.3);          // well before the 0.35 s were up
      expect(s.quest.arsenal!.hearts).toBe(3);
    }
  });
  it('costs no time in Defend the castle, where crashes do; the map edge stops it too', () => {
    const s = startRun(env, createFog(map), 3, 'fight');
    s.quest.fight!.monsters = []; s.quest.fight!.toSpawn = 99; s.quest.fight!.spawnInSec = 1e9;
    s.vehicle = { pos: { x: 320 + MAP_MARGIN_M - 8, y: 0 }, heading: 0, speed: 0, wobbleSec: 0 };
    const t0 = s.quest.timeLeftSec;
    dash(s);
    expect(s.vehicle.pos.x).toBeLessThanOrEqual(320 + MAP_MARGIN_M);
    expect(s.vehicle.speed).toBe(0);
    expect(t0 - s.quest.timeLeftSec).toBeCloseTo(s.elapsedSec, 5);
  });
  it('recharges for 5 s from the press', () => {
    const s = quiet({ x: -250, y: 0 }), ab = s.quest.abilities!;
    dash(s);
    const wait = (until: number) => { while (s.elapsedSec < until) stepRun(s, idle, 1 / 60, env); };
    wait(4.9);
    stepRun(s, { ...idle, dash: true }, 1 / 60, env);
    expect(ab.dashSec).toBe(0);
    wait(5.1);
    stepRun(s, { ...idle, dash: true }, 1 / 60, env);
    expect(ab.dashSec).toBeGreaterThan(0);
  });
  it('frees a webbed tank', () => {
    const s = startRun(env, createFog(map), 3, 'fight');
    s.quest.fight!.monsters = []; s.quest.fight!.toSpawn = 99; s.quest.fight!.spawnInSec = 1e9;
    s.vehicle = { pos: { x: 0, y: 0 }, heading: 0, speed: 0, wobbleSec: 0 };
    s.quest.fight!.players[0].stuckSec = 1.5;
    dash(s);
    expect(s.vehicle.pos.x).toBeGreaterThan(10);
    expect(s.quest.fight!.players[0].stuckSec).toBe(0);
  });
});

describe('skills recharge from the press', () => {
  const q = () => quiet().quest;
  it.each([['deflect', 8], ['emp', 15], ['decoy', 15]] as [SkillId, number][])('%s: %d s', (skill, sec) => {
    const ab = newAbilities(skill), quest = q();
    expect(rechargeShare(ab)).toEqual({ dash: 1, skill: 1 });
    expect(pressSkill(ab, quest, { x: 0, y: 0 }, 0)).toBe(true);
    expect(rechargeShare(ab).skill).toBe(0);
    tickAbilities(ab, sec - 0.1);
    expect(pressSkill(ab, quest, { x: 0, y: 0 }, 0)).toBe(false);
    tickAbilities(ab, 0.2);
    expect(pressSkill(ab, quest, { x: 0, y: 0 }, 0)).toBe(true);
  });
  it('Deflect lasts 0.6 s; the decoy stays where you dropped it for 5 s', () => {
    const d = newAbilities('deflect'), c = newAbilities('decoy');
    pressSkill(d, q(), { x: 1, y: 2 }, 0.5); pressSkill(c, q(), { x: 1, y: 2 }, 0.5);
    expect(d.deflectSec).toBe(ABILITY.deflect.sec);
    expect(c.decoy).toMatchObject({ pos: { x: 1, y: 2 }, heading: 0.5, leftSec: 5, hits: 0 });
    tickAbilities(d, 0.61); expect(d.deflectSec).toBe(0);
    tickAbilities(c, 4.9); expect(c.decoy).not.toBeNull();
    tickAbilities(c, 0.2); expect(c.decoy).toBeNull();
  });
});
