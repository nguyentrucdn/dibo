import { describe, it, expect } from 'vitest';
import { Ink } from '../../src/render/sky/street/ink';
import { drawBigWarnings } from '../../src/render/fight/bossArt';
import { drawMonsterTricks, drawNewEnemies } from '../../src/render/fight/enemyArt';
import { addEnemy, newField } from '../../src/game/enemies';
import type { Monster } from '../../src/game/quests/types';

type G = Parameters<typeof drawBigWarnings>[0];
const tris = (i: Ink) => { const { pos, n } = i.data; return Array.from({ length: n / 3 }, (_, t) => [0, 1, 2].map(k => ({ x: pos[(t * 3 + k) * 3], z: pos[(t * 3 + k) * 3 + 2] }))); };
const area = (t: { x: number; z: number }[]) => Math.abs((t[1].x - t[0].x) * (t[2].z - t[0].z) - (t[2].x - t[0].x) * (t[1].z - t[0].z)) / 2;
const total = (i: Ink) => tris(i).reduce((s, t) => s + area(t), 0);
describe('ground ink: the flat warnings, painted on the 3D street', () => {
  it('shapes cover what they would on the flat map', () => {
    const i = new Ink(); i.fillStyle(0xff0000, 0.5).fillCircle(10, 20, 4); expect(total(i)).toBeGreaterThan(Math.PI * 16 * 0.95); expect(total(i)).toBeLessThan(Math.PI * 16);
    i.clear(); expect(i.data.n).toBe(0);
    i.lineStyle(2, 0xffffff, 1).lineBetween(0, 0, 10, 0); expect(total(i)).toBeCloseTo(20);
    i.clear(); i.fillStyle(0, 1).fillRect(0, 0, 3, 5); expect(total(i)).toBeCloseTo(15);
    // A star: its middle is inside, its corners are not joined across.
    i.clear(); const star = Array.from({ length: 10 }, (_, k) => ({ x: Math.cos(k * Math.PI / 5) * (k % 2 ? 1 : 3), y: Math.sin(k * Math.PI / 5) * (k % 2 ? 1 : 3) })); i.fillStyle(0, 1).fillPoints(star, true);
    expect(total(i)).toBeCloseTo(Math.abs(star.reduce((s, p, k) => { const q = star[(k + 1) % 10]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2, 3);
  });
  it('a bent line has no holes or doubled corners', () => {
    const i = new Ink(); i.lineStyle(1, 0, 1).strokePoints(Array.from({ length: 33 }, (_, k) => ({ x: Math.cos(k / 32 * 2 * Math.PI) * 10, y: Math.sin(k / 32 * 2 * Math.PI) * 10 })), false);
    expect(total(i)).toBeCloseTo(2 * Math.PI * 10, 0);
  });
  it('colour and see-through are kept, later over earlier, and a full page is not written past its end', () => {
    const i = new Ink(6); i.fillStyle(0x00ff00, 0.25).fillTriangle(0, 0, 1, 0, 0, 1).fillStyle(0xff0000, 1).fillTriangle(0, 0, 1, 0, 0, 1).fillTriangle(0, 0, 1, 0, 0, 1);
    expect(i.data.n).toBe(6); expect([...i.data.col.slice(0, 4)]).toEqual([0, 1, 0, 0.25]); expect([...i.data.col.slice(12, 16)]).toEqual([1, 0, 0, 1]);
  });
  it('every warning the flat map draws paints something here too', () => {
    const paint = (f: (g: G) => void) => { const i = new Ink(); f(i as unknown as G); return i.data.n; }, field = newField(1), at = { x: 5, y: 5 };
    const ram = addEnemy(field, 'rammer', at); ram.ram = { state: 'rev', leftSec: 0.5, dir: 1, leftM: 0, next: 0 };
    expect(paint(g => drawNewEnemies(g, 1, field, null))).toBeGreaterThan(0);
    for (const kind of ['rocketTruck', 'shieldTower'] as const) { const f = newField(1), e = addEnemy(f, kind, at); e.cd = 0.1; expect(paint(g => drawNewEnemies(g, 1, f, null)), kind).toBeGreaterThan(0); }
    const f = newField(1), boss = addEnemy(f, 'fortress', at); boss.hp = 9; boss.boss = { maxHp: 9, phase: 1, calmSec: 0, cd: 0, cd2: 0, n: 0, heading: 0, marks: [{ to: at, leftSec: 0.5, ofSec: 1, r: 4 }], beam: { dir: 0, turn: 1, warnSec: 1, leftSec: 3 } };
    expect(paint(g => drawBigWarnings(g, g, 1, f, null))).toBeGreaterThan(300);
    const m = (x: Partial<Monster>) => ({ id: 1, kind: 'slime', pos: at, hp: 1, next: 0, ...x }) as Monster;
    for (const x of [m({ fuse: 0.4 }), m({ kind: 'beetle', face: 1 }), m({ kind: 'mole', dig: { state: 'rise', sec: 0.2 } }), m({ kind: 'witch', brew: { leftSec: 1, kind: 'slime', pos: { x: 9, y: 9 }, skin: 0 } }), m({ kind: 'frog', hop: { from: at, to: { x: 9, y: 9 }, leftSec: 0.3 } })]) expect(paint(g => drawMonsterTricks(g, 1, [x], null)), x.kind).toBeGreaterThan(0);
  });
});
