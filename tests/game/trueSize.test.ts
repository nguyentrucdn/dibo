import { describe, it, expect } from 'vitest';
import { newArsenal } from '../../src/game/arsenal';
import { startBattle, stepBattle } from '../../src/game/battle/battle';
import { HULL, distToHull, hullAt } from '../../src/game/hull';
import { BODY, bodyOf } from '../../src/game/ride';
import { startRun, stepRun } from '../../src/game/run';
import type { QuestEnv, QuestState } from '../../src/game/quests/types';
import { createSpatialIndex } from '../../src/map/spatial';
import { createFog } from '../../src/game/fog';
import { loadFixtureMap } from '../fixtures';

const map = loadFixtureMap(), env = (trueSize?: boolean): QuestEnv => ({ map, index: createSpatialIndex(map), featured: new Set(), level: 1, ...(trueSize === undefined ? {} : { trueSize }) });
const still = { throttle: 0, steer: 0, honk: false } as never;
describe('in 3D what you see is what gets hit', () => {
  it('every body is smaller than the one for all of the flat map, but still points somewhere', () => {
    for (const [k, b] of Object.entries(BODY)) { expect(b.halfLen, k).toBeLessThan(HULL.halfLen); expect(b.halfLen, k).toBeGreaterThan(0.2); expect(b.r, k).toBeLessThanOrEqual(HULL.r); }
    const len = (k: keyof typeof BODY) => 2 * (BODY[k].halfLen + BODY[k].r); expect(len('scooter')).toBeLessThan(2.6); expect(len('scooter')).toBeLessThan(len('sports')); expect(len('sports')).toBeLessThan(len('mbt'));
  });
  it('the body goes with what you ride; in the air, and on the flat map, it is the old one', () => {
    const a = newArsenal(1), q = (x: object) => ({ kind: 'survival', counters: {}, ...x }) as unknown as QuestState;
    expect(bodyOf(q({ arsenal: a }), env(true))).toBe(BODY.scooter); expect(bodyOf(q({ arsenal: { ...a, tier: 3 } }), env(true))).toBe(BODY.mbt); expect(bodyOf(q({ breakthrough: { vehicle: 'truck' } }), env(true))).toBe(BODY.truck);
    expect(bodyOf(q({ kind: 'classic' }), env(true))).toBe(BODY.scooter); expect(bodyOf(q({ kind: 'taxi' }), env(true))).toBe(BODY.taxi);
    expect(bodyOf(q({ arsenal: { ...a, air: { ...a.air, up: true } } }), env(true))).toBe(HULL); expect(bodyOf(q({ arsenal: a }), env())).toBe(HULL); expect(bodyOf(q({ arsenal: a }), env(false))).toBe(HULL);
  });
  /** A Survival run with a shot standing `ahead` m in front of the scooter: does it hurt? */
  const shotAhead = (trueSize: boolean | undefined, ahead: number) => {
    const e = env(trueSize), s = startRun(e, createFog(map), 5, 'survival'), f = s.quest.enemies!, v = s.vehicle, c = Math.cos(v.heading), z = Math.sin(v.heading);
    f.enemies = []; f.invulnSec = 0; f.graceSec = 0; s.quest.arsenal!.monsters = [];
    f.bullets = [{ pos: { x: v.pos.x + c * ahead + z * 0.5, y: v.pos.y + z * ahead - c * 0.5 }, vel: { x: -z * 30, y: c * 30 }, leftM: 1, flownM: 0, r: 1.4, kind: 'pellet' } as never];
    const h = f.hits; stepRun(s, still, 1 / 30, e); return f.hits > h;
  };
  it('a shot crossing 3.5 m ahead of the scooter misses in 3D and hits on the flat map; one through its middle hits in both', () => {
    expect(shotAhead(undefined, 3.5)).toBe(true); expect(shotAhead(true, 3.5)).toBe(false); expect(shotAhead(undefined, 0)).toBe(true); expect(shotAhead(true, 0)).toBe(true);
  });
  it('and so does a monster at the castle, 5 m ahead of the tank', () => {
    const hurt = (trueSize?: boolean) => {
      const e = env(trueSize), { battle: b } = startBattle(e, 3, 'solo', [{ id: 'me', name: '', role: 'defender' }]), p = b.players[0], pos = { x: 0, y: 0 };
      b.spawnInSec = b.itemInSec = 1e9; b.toSpawn = 0; b.castle = { pos: { x: 250, y: 100 }, r: 10, gates: [] }; b.monsters = [{ id: 1, kind: 'zombie', pos: { x: 5, y: 0 }, hp: 3, next: -1 }]; const had = p.hearts;
      stepBattle(b, 1 / 60, e, { me: { pos, heading: 0, fire: false } }); return p.hearts < had;
    };
    expect(distToHull({ x: 5, y: 0 }, hullAt({ x: 0, y: 0 }, 0))).toBeLessThan(1.6); expect(hurt()).toBe(true); expect(hurt(true)).toBe(false);
  });
});
