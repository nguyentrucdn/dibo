import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { newField } from '../../../src/game/enemies';
import { raidFits, raidLayout } from '../../../src/game/raid/layout';
import { newRaid, outpostsAt, starTimes, toughness } from '../../../src/game/raid/raid';
import { QUESTS } from '../../../src/game/quests';
import { createFog } from '../../../src/game/fog';
import { startRun, stepRun } from '../../../src/game/run';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { MapData } from '../../../src/map/types';

const load = (c: string) => { const map = JSON.parse(readFileSync(`public/cities/${c}.json`, 'utf8')); return { map, index: createSpatialIndex(map), featured: new Set<string>(), level: 1 }; };
const env = load('hanoi-old-quarter');
/** A grid of streets `n` × `n`, `gap` metres apart, round the middle. */
const grid = (n: number, gap: number): MapData => {
  const half = ((n - 1) * gap) / 2, line = (k: number, flip: boolean) => ({ id: `${flip}${k}`, cls: 'minor' as const, widthM: 7, roundabout: false, pts: Array.from({ length: n }, (_, i) => (flip ? { x: k * gap - half, y: i * gap - half } : { x: i * gap - half, y: k * gap - half })) });
  return { center: { lat: 0, lon: 0 }, bounds: { w: (n - 1) * gap, h: (n - 1) * gap }, roads: Array.from({ length: n }, (_, k) => [line(k, false), line(k, true)]).flat(), areas: [], pois: [] };
};

describe('raid levels', () => {
  it('15% more health a level, at most double; 50% more for each friend', () => {
    expect(toughness(1, 1)).toBe(1); expect(toughness(3, 1)).toBeCloseTo(1.3); expect(toughness(50, 1)).toBe(2); expect(toughness(1, 4)).toBe(2.5);
    const f = newField(1), { raid } = newRaid(env, f, 5, 3, 2);
    expect(raid.level).toBe(3); expect(f.enemies.find(e => e.site === 0)!.hp).toBe(Math.round(60 * 1.3 * 1.5)); expect(f.enemies.find(e => e.kind === 'silo')!.boss!.maxHp).toBe(Math.round(360 * 1.95));
  });
  it('from level 3 a fourth outpost, which gives the Gunship, and longer for the stars', () => {
    expect([1, 2, 3, 9].map(outpostsAt)).toEqual([3, 3, 4, 4]); expect(starTimes(3)).toEqual([420, 600]); expect(starTimes(4)).toEqual([510, 690]);
    let s = startRun({ ...env, raidLevel: 3 }, createFog(env.map), 5, 'raid'); const f = s.quest.enemies!, tiers: number[] = [];
    expect(QUESTS.raid.hud(s.quest).task).toBe('Outposts 0/4');
    for (let i = 0; i < 4; i++) { f.enemies = f.enemies.filter(e => e.site !== i); s = stepRun(s, { throttle: 0, steer: 0, honk: false }, 1 / 30, env); tiers.push(s.quest.arsenal!.tier); }
    expect(tiers).toEqual([1, 2, 3, 4]); expect(s.quest.raid!.hq.open).toBe(true);
  });
  it('four outposts fit in every city', () => {
    for (const c of ['amsterdam-canal-ring', 'can-tho-ninh-kieu', 'da-lat-centre', 'ha-giang-town', 'hanoi-old-quarter', 'hoi-an-ancient-town', 'lisbon-baixa-alfama', 'saigon-district-1']) expect(raidFits(load(c)), c).toBe(true);
  }, 30000);
});

describe('a raid Anywhere', () => {
  it('on a big map it stays round the middle, so you never drive for minutes', () => {
    const map = grid(51, 100), e = { map, index: createSpatialIndex(map) };
    for (let seed = 1; seed < 6; seed++) { const l = raidLayout(e, seed, 4); expect(l.scale).toBe(1); for (const p of [l.start, l.hq, ...l.sites]) expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(900); }
    expect(raidFits(e)).toBe(true);
  });
  it('a village with a few streets has no room', () => { const map = grid(3, 60); expect(raidFits({ map, index: createSpatialIndex(map) })).toBe(false); });
});
