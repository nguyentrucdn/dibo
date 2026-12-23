import { newAbilities, pressDash, tickAbilities, type Abilities } from '../../src/game/abilities';
import { MONSTERS } from '../../src/game/battle/battle';
import { newCarry, startBreakthrough, stepBreakthrough, type BMonster } from '../../src/game/breakthrough';
import { addEnemy, type EnemyKind } from '../../src/game/enemies';
import type { MonsterKind, QuestEnv } from '../../src/game/quests/types';
import type { VehicleId } from '../../src/game/vehicles';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData, Vec2 } from '../../src/map/types';

/** Streets every 50 m over 1000 × 600 m; buildings fill the block right of and above the origin. */
const roads: MapData['roads'] = [];
for (let y = -300; y <= 300; y += 50) roads.push({ id: `h${y}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 21 }, (_, i) => ({ x: -500 + 50 * i, y })) });
for (let x = -500; x <= 500; x += 50) roads.push({ id: `v${x}`, cls: 'minor', widthM: 8, roundabout: false, pts: Array.from({ length: 13 }, (_, i) => ({ x, y: -300 + 50 * i })) });
export const grid: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 1000, h: 600 }, roads, pois: [],
  areas: [{ id: 'block', kind: 'building', ring: [{ x: 8, y: 8 }, { x: 42, y: 8 }, { x: 42, y: 42 }, { x: 8, y: 42 }] }],
};
export const env: QuestEnv = { map: grid, index: createSpatialIndex(grid), featured: new Set(), level: 1 };
export const O: Vec2 = { x: 0, y: 0 };
export const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** An empty Breakthrough stage with you at the origin; put in what the test needs. */
export function stage(ab: Abilities = newAbilities('emp'), vehicle: VehicleId = 'taxi') {
  const { state: b, field: f } = startBreakthrough(env, 7, newCarry(vehicle));
  b.monsters = []; b.items = []; f.enemies = []; f.graceSec = 0;
  const mon = (kind: MonsterKind, pos: Vec2, awake = true): BMonster => { const m = { id: b.nextId++, kind, pos: { ...pos }, hp: MONSTERS[kind].hp, next: -1, awake, frozenSec: 0 }; b.monsters.push(m); return m; };
  const gun = (kind: EnemyKind, pos: Vec2, hp: number) => { const e = addEnemy(f, kind, pos); e.hp = hp; e.cd = 1e9; return e; };
  const step = (o: Partial<{ pos: Vec2; heading: number; speed: number; fire: boolean }> = {}, dt = 1 / 60) => {
    f.invulnSec = Math.max(0, f.invulnSec - dt);
    stepBreakthrough(b, f, dt, env, { pos: O, heading: 0, speed: 0, fire: false, shot: false, abilities: ab, ...o });
    tickAbilities(ab, dt);
  };
  const run = (sec: number, o: Parameters<typeof step>[0] = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) step(o); };
  /** A dash from the origin along x: 0.35 s in 21 frames. */
  const dash = () => { pressDash(ab, O, 0); for (let i = 0; i < 21; i++) step({ pos: { x: i * 0.75, y: 0 } }); };
  return { b, f, ab, mon, gun, step, run, dash, kinds: () => b.monsters.map(m => m.kind), heard: (k: string) => b.fx.filter(e => e.k === k).length };
}
