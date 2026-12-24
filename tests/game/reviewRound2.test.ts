import { describe, it, expect } from 'vitest';
import { newAbilities, pressSkill, tickAbilities, type SkillId } from '../../src/game/abilities';
import { SURVIVAL_TIERS } from '../../src/game/arsenal';
import { MONSTERS, WALL_M } from '../../src/game/battle/battle';
import { makeBoss } from '../../src/game/bosses';
import { addEnemy, newField, stepEnemies, type EnemyKind } from '../../src/game/enemies';
import { hullAt } from '../../src/game/hull';
import { QUESTS } from '../../src/game/quests';
import type { Monster, QuestState } from '../../src/game/quests/types';
import { stepVehicle } from '../../src/game/vehicle';
import { VEHICLES } from '../../src/game/vehicles';
import { createSpatialIndex, surfaceAt } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';
import { O, d, env, stage } from '../fixtures/street';

const FRAME = 1 / 60;
/** One long street, 8 m wide, with houses right along both sides. */
const wall = (id: string, y0: number, y1: number) => ({ id, kind: 'building' as const, ring: [{ x: -400, y: y0 }, { x: 400, y: y0 }, { x: 400, y: y1 }, { x: -400, y: y1 }] });
const canyon: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 900, h: 400 }, pois: [], areas: [wall('n', 4, 90), wall('s', -90, -4)], roads: [{ id: 'r', cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 17 }, (_, i) => ({ x: -400 + 50 * i, y: 0 })) }] };
const index = createSpatialIndex(canyon), solid = (p: Vec2) => surfaceAt(index, p) === 'building';
const SLOWEST = Math.min(...Object.values(VEHICLES).map(v => v.speed), ...Object.values(SURVIVAL_TIERS).map(t => t.speed));

/** Whether flooring it or braking (0.3 s after the warning) gets you out of the first attack, with the real driving. */
function escapes(kind: EnemyKind, from: number, speed: number, share: number, shown: (e: ReturnType<typeof addEnemy>) => boolean): boolean {
  return [1, -1].some(pedal => {
    const f = newField(1), e = addEnemy(f, kind, { x: Math.cos(from) * 28, y: Math.sin(from) * 28 }); e.cd = 0; e.hp = 4;
    if (kind === 'airship') { makeBoss(e, 1); e.boss!.calmSec = 0; e.hp = e.boss!.maxHp * share; e.boss!.phase = share < 0.3 ? 3 : 1; }
    let v = { pos: { x: 0, y: 0 }, heading: 0, speed, wobbleSec: 0 }, since = -1;
    for (let i = 0; i < 60 * 8; i++) {
      const on = shown(e); if (on && since < 0) since = 0; if (!on && since > 0) return true; if (since >= 0) since += FRAME;
      v = stepVehicle(v, { throttle: since > 0.3 ? pedal : speed / (20 * SLOWEST), steer: 0 }, FRAME, index, { grip: 1, speedMul: SLOWEST }).v;
      if (stepEnemies(f, FRAME, v.pos, { x: v.speed, y: 0 }, solid, hullAt(v.pos, v.heading)).hit) return false;
    }
    return false;
  });
}
const SPEEDS = [0, 2, 4, 6, 8, 10, 12, 14], BEARINGS = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);

describe('in a narrow street between houses, the slowest vehicle can drive out of', () => {
  it('the Airship’s bombs, five or seven, from a standstill or at any speed', () => {
    const stuck: string[] = [];
    for (const share of [1, 0.2]) for (const v of SPEEDS) for (const b of BEARINGS) if (!escapes('airship', b, v, share, e => e.boss!.marks.length > 0)) stuck.push(`${share} ${v} ${b.toFixed(1)}`);
    expect(stuck).toEqual([]);
  });
  it('the Helicopter’s strip', () => {
    const stuck: string[] = [];
    for (const v of SPEEDS) for (const b of BEARINGS) if (!escapes('helicopter', b, v, 1, e => e.heli?.state === 'mark' || e.heli?.state === 'run')) stuck.push(`${v} ${b.toFixed(1)}`);
    expect(stuck).toEqual([]);
  });
});

describe('a Mole in the castle game', () => {
  it('still comes up before the wall after it has come up by a tank or a decoy', () => {
    for (const lure of ['tank', 'decoy'] as const) {
      const q = QUESTS.fight.start(env, 1).quest, b = q.fight!, ab = (q.abilities = newAbilities('decoy')); b.monsters = []; b.spawnInSec = b.itemInSec = 1e9; b.toSpawn = 999; b.castle = { pos: { x: 300, y: 0 }, r: 20, gates: [] };
      const m: Monster = { id: 1, kind: 'mole', pos: { x: 235, y: 0 }, hp: MONSTERS.mole.hp, next: -1 }; b.monsters.push(m);
      let me = lure === 'tank' ? { x: 240, y: 0 } : { x: -400, y: 0 }, ups: number[] = [], was = ''; if (lure === 'decoy') pressSkill(ab, q, { x: 240, y: 0 }, 0);
      for (let i = 0; i < 60 * 60 && !q.over; i++) {
        q.counters.hearts = 3; QUESTS.fight.tick!(q, FRAME, env, { pos: me, heading: 0, fire: false, speed: 0, crashed: false }); tickAbilities(ab, FRAME);
        const now = m.dig!.state; if (now === 'up' && was !== 'up') { ups.push(d(m.pos, b.castle.pos)); me = { x: -400, y: 0 }; } was = now;
      }
      expect(q.over, lure).toBe('overrun'); expect(ups[0], lure).toBeGreaterThan(50); expect(ups[ups.length - 1], lure).toBeLessThan(20 + WALL_M + 20);
    }
  });
});

describe('smaller things', () => {
  const near = (kind: 'fortress' | 'airship', at: Vec2, skill: SkillId = 'deflect') => { const f = newField(1), e = addEnemy(f, kind, at), ab = newAbilities(skill); makeBoss(e, 1); e.boss!.calmSec = 0; return { f, e, ab, step: (me: Vec2) => { stepEnemies(f, FRAME, me, O, () => false, hullAt(me, 0), ab); tickAbilities(ab, FRAME); } }; };
  it('Rammers and Drones far away don’t stop a boss from sending its own', () => {
    for (const [kind, sent, share] of [['fortress', 'rammer', 0.2], ['airship', 'spinner', 0.5]] as const) {
      const s = near(kind, { x: 40, y: 0 }); s.e.hp = s.e.boss!.maxHp * share; for (let i = 0; i < 4; i++) addEnemy(s.f, sent, { x: 2000 + i * 400, y: 0 }); const n = s.f.enemies.length;
      for (let i = 0; i < 60 * 12; i++) s.step(O); expect(s.f.enemies.length, kind).toBeGreaterThan(n);
    }
  });
  it('Deflect flashes once, not on every frame, against the Fortress and its beam', () => {
    const flashes = (set: (s: ReturnType<typeof near>) => void, me: Vec2) => { const s = near('fortress', { x: 0, y: 0 }); set(s); pressSkill(s.ab, {} as QuestState, me, 0); for (let i = 0; i < 30; i++) s.step(me); return s.ab.fx.filter(x => x.k === 'bounce').length; };
    expect(flashes(() => {}, { x: 9, y: 0 })).toBe(1);
    expect(flashes(s => { s.e.hp = 80; s.e.boss!.phase = 2; s.e.boss!.beam = { dir: -0.1, turn: 1, warnSec: 0, leftSec: 3 }; }, { x: 30, y: 0 })).toBe(1);
  });
  it('a sleeping Swamp witch doesn’t start a brew', () => {
    const s = stage(), w = s.mon('witch', { x: 60, y: 0 }, false), z = s.mon('slime', { x: 38, y: 0 }); z.hp = 1; s.step({ fire: true }); s.run(1.2);
    expect(s.b.monsters).not.toContain(z); expect(w.awake).toBe(false); expect(w.brew).toBeUndefined();
  });
});
