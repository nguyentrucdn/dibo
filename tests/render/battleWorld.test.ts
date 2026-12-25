import { describe, it, expect } from 'vitest';
import { newArsenal, type ArsItemKind } from '../../src/game/arsenal';
import { MONSTERS, startBattle } from '../../src/game/battle/battle';
import { newField, addEnemy } from '../../src/game/enemies';
import { isSkyKind } from '../../src/game/skyMonsters';
import type { Monster, MonsterKind } from '../../src/game/quests/types';
import type { RunState } from '../../src/game/run';
import { discsOf, pipsOf, worldOf, worldOfMatch, type Looks } from '../../src/render/sky/street/battleWorld';
import { footOf } from '../../src/render/sky/street/battle';
import { castleShape, flagAt } from '../../src/render/sky/street/castle3d';
import { inRoom, makeRoom } from '../../src/render/sky/street/rooms';
import type { Area } from '../../src/map/types';
import { ITEM_COLOR, ITEM_ICON } from '../../src/scenes/itemLook';
import { atStreetLevel, isBattle, GROUPS } from '../../src/scenes/menuModel';
import { marksOver, threatsTo } from '../../src/scenes/threats';

const looks: Looks = { icon: ITEM_ICON, color: ITEM_COLOR }, at = { x: 1, y: 2 };
const run = (q: object): RunState => ({ quest: { kind: 'survival', stops: [], timeLeftSec: 1, totalTimeSec: 1, over: false, seed: 0, counters: {}, ...q }, vehicle: { pos: at, heading: 0.5, speed: 3, wobbleSec: 0 } }) as unknown as RunState;
describe('a battle as the 3D street draws it', () => {
  it('every game but Flight Survival is at street level; the battles are seen from higher up', () => {
    for (const g of [...GROUPS.deliveries, ...GROUPS.battle, ...GROUPS.challenges]) if (g !== 'surprise') { expect(atStreetLevel(g), g).toBe(g !== 'sky'); expect(isBattle(g), g).toBe(['fight', 'survival', 'breakthrough', 'raid'].includes(g)); }
  });
  it('every item has a disc, and an upgrade shows the ride it gives', () => {
    const a = newArsenal(1), kinds = Object.keys(ITEM_ICON) as ArsItemKind[]; a.items = kinds.map((kind, id) => ({ id, kind, pos: at }));
    const d = discsOf(a, looks); expect(d.length).toBe(kinds.length - 1);   // (nothing to swap on a scooter)
    for (const x of d) { expect(x.icon).toBeTruthy(); expect(x.color).toBeGreaterThan(0); }
    const by = (tier: number, kind: ArsItemKind) => { const b = newArsenal(1); b.tier = tier; b.items = [{ id: 1, kind, pos: at }]; return discsOf(b, looks)[0]; };
    expect(by(0, 'upgrade')).toMatchObject({ ride: 'sports', big: true }); expect(by(0, 'scifi')).toMatchObject({ ride: 'hoverbike' }); expect(by(3, 'upgrade')).toMatchObject({ craft: 'heli' }); expect(by(3, 'scifi')).toMatchObject({ craft: 'star' }); expect(by(1, 'swap')).toMatchObject({ ride: 'hoverbike' });
  });
  it('you, on the ground and in the air', () => {
    const a = newArsenal(1); a.tier = 2; expect(worldOf(run({ arsenal: a }), looks).fighters[0]).toMatchObject({ me: true, ride: 'ifv', craft: null });
    a.air = { ...a.air, up: true, sec: 5, craft: 'jet' }; expect(worldOf(run({ arsenal: a }), looks).fighters[0].craft).toBe('jet');
    expect(worldOf(run({ arsenal: a }), looks, [], true).fighters[0].out).toBe(true); expect(worldOf(run({ kind: 'fight' }), looks).fighters[0].ride).toBe('tank');
  });
  it('a match: you first, where you are; the others with their names; attackers as their monsters', () => {
    const roads = [{ id: 'r', name: '', cls: 'street', widthM: 8, pts: Array.from({ length: 21 }, (_, i) => ({ x: i * 40 - 400, y: 0 })) }, { id: 's', name: '', cls: 'street', widthM: 8, pts: Array.from({ length: 21 }, (_, i) => ({ x: 0, y: i * 40 - 400 })) }];
    const map = { center: { lat: 0, lon: 0 }, bounds: { w: 900, h: 900 }, roads, areas: [], pois: [] } as never, env = { map, index: { cells: new Map(), cellM: 50, roads } as never, featured: new Set<string>(), level: 1 };
    const { battle } = startBattle(env as never, 1, 'versus', [{ id: 'a', name: 'An', role: 'defender' }, { id: 'b', name: 'Bo', role: 'attacker' }]);
    const w = worldOfMatch(battle, 'b', { pos: { x: 9, y: 9 }, heading: 1, speed: 2, wobbleSec: 0 }); expect(w.fighters.map(f => f.id)).toEqual(['b', 'a']);
    expect(w.fighters[0]).toMatchObject({ me: true, pos: { x: 9, y: 9 } }); expect(w.fighters[0].monster).toBeTruthy(); expect(w.fighters[0].name).toBeUndefined(); expect(w.fighters[1]).toMatchObject({ name: 'An', ride: 'tank' }); expect(w.fighters[1].monster).toBeUndefined(); expect(w.castle!.r).toBeGreaterThan(5);
  });
  it('pips show only in the castle games, red when your blaster is too weak', () => { expect(pipsOf('brute', undefined).n).toBe(0); expect(pipsOf('slime', 1).n).toBe(0); expect(pipsOf('brute', 1)).toEqual({ n: 3, tough: true }); expect(pipsOf('brute', 3)).toEqual({ n: 3, tough: false }); });
  it('every monster of the streets stands on its feet', () => { for (const k of (Object.keys(MONSTERS) as MonsterKind[]).filter(x => !isSkyKind(x))) { expect(footOf(k), k).toBeLessThan(-0.3); expect(footOf(k), k).toBeGreaterThan(-3); } });
  it('the castle fits its place on the ground, its flag above everything', () => { for (const R of [18, 30, 45]) { const g = castleShape(R); g.computeBoundingBox(); const b = g.boundingBox!; expect(b.min.y).toBeGreaterThan(-0.1); expect(b.max.x).toBeLessThan(R + 1); expect(flagAt(R)).toBeGreaterThan(b.max.y * 0.8); } });
});
describe('who can hit you from out of the picture', () => {
  it('near ones you cannot see, nearest first; not the sleeping, the seen or the far', () => {
    const f = newField(1), put = (x: number, more = {}) => Object.assign(addEnemy(f, 'turret', { x, y: 0 }), more); put(40); put(20); put(30, { idle: true }); put(400); put(-25);
    const m = [{ id: 1, kind: 'slime', pos: { x: 10, y: 0 }, hp: 1, next: 0 }, { id: 2, kind: 'mole', pos: { x: 5, y: 0 }, hp: 1, next: 0, dig: { state: 'under', sec: 1 } }] as Monster[];
    const t = threatsTo({ x: 0, y: 0 }, f.enemies, m, p => p.x < 0); expect(t.map(x => x.monster)).toEqual([true, false, false]); expect(t[1].near).toBeGreaterThan(t[2].near); for (const x of t) expect(x.angle).toBeCloseTo(0);
    expect(threatsTo({ x: 0, y: 0 }, f.enemies, m, () => true)).toEqual([]);
  });
  it('whoever could hurt you is either marked in the picture or pointed at from its edge: nobody is left out', () => {
    const f = newField(1), me = { x: 0, y: 0 }; for (const x of [20, 40, -25, -50, 400]) addEnemy(f, 'turret', { x, y: 0 });
    const m = [{ id: 1, kind: 'slime', pos: { x: 38, y: 0 }, hp: 1, next: 0 }, { id: 2, kind: 'slime', pos: { x: -12, y: 0 }, hp: 1, next: 0 }] as Monster[], seen = (p: { x: number }) => p.x > 0;
    const marks = marksOver(me, f.enemies, m, e => (seen(e.pos) ? { x: e.pos.x, y: 5 } : null));
    expect(marks.map(k => [k.x, k.monster])).toEqual([[20, false], [38, true], [40, false]]); expect(marks[0].near).toBeGreaterThan(marks[2].near);
    expect(threatsTo(me, f.enemies, m, seen).length + marks.length).toBe(6);
  });
  it('with a castle to defend, monsters count from farther off: they come for it, not for you', () => {
    const m = [{ id: 1, kind: 'slime', pos: { x: 80, y: 0 }, hp: 1, next: 0 }] as Monster[], me = { x: 0, y: 0 };
    expect(threatsTo(me, [], m, () => false)).toEqual([]); expect(threatsTo(me, [], m, () => false, true)).toHaveLength(1); expect(marksOver(me, [], m, () => at, true)).toHaveLength(1);
  });
});
describe('making room for something big', () => {
  const sq = (x: number, s: number) => [{ x, y: 0 }, { x: x + s, y: 0 }, { x: x + s, y: s }, { x, y: s }];
  it('houses in the middle go, those at the edge are cut low, the rest stay', () => {
    const at = (id: string, ring: Area['ring']): Area => ({ id, kind: 'building', ring }), houses = [at('in', sq(0, 4)), at('edge', sq(16, 10)), at('out', sq(40, 8)), at('round', [{ x: -90, y: -90 }, { x: 90, y: -90 }, { x: 90, y: 90 }, { x: -90, y: 90 }])], rooms = [{ x: 0, y: 0, r: 18 }];
    expect(makeRoom(houses, rooms).map(b => [b.id, !!b.low])).toEqual([['edge', true], ['out', false], ['round', true]]); expect(makeRoom(houses, [])).toBe(houses);
    expect(inRoom(rooms, { x: 10, y: 0 })).toBe(true); expect(inRoom(rooms, { x: 30, y: 0 })).toBe(false);
  });
});
