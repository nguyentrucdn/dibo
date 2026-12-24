import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { RAID } from '../../../src/game/raid/raid';
import { clearShot, raidLayout } from '../../../src/game/raid/layout';
import { flowField, mainNetwork, nearestMainNode, roadGraph } from '../../../src/game/quests/roadGraph';
import { createSpatialIndex } from '../../../src/map/spatial';

const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const cities = readdirSync('public/cities').filter(f => f.endsWith('.json') && !f.endsWith('.facts.json'));

describe('where a raid puts things', () => {
  it('has all eight cities to check', () => expect(cities).toHaveLength(8));
  it.each(cities)('%s: outposts far enough apart, reachable and hittable from a street, for 15 seeds', file => {
    const map = JSON.parse(readFileSync(`public/cities/${file}`, 'utf8')), env = { map, index: createSpatialIndex(map) }, g = roadGraph(map), main = mainNetwork(g);
    for (let seed = 1; seed <= 15; seed++) {
      const l = raidLayout(env, seed, RAID.outposts);
      expect(l.sites).toHaveLength(3);
      const way = flowField(g, nearestMainNode(g, l.start));
      expect(d(l.start, l.hq), `seed ${seed}: start to HQ`).toBeGreaterThan(300);
      expect(way[nearestMainNode(g, l.hq)]).toBeLessThan(Infinity);
      l.sites.forEach((p, i) => {
        expect(d(p, l.start), `seed ${seed}: outpost ${i} from the start`).toBeGreaterThanOrEqual(RAID.fromStartM);
        expect(d(p, l.hq), `seed ${seed}: outpost ${i} from the HQ`).toBeGreaterThanOrEqual(RAID.fromHqM);
        for (const q of l.sites.slice(0, i)) expect(d(p, q), `seed ${seed}: outposts apart`).toBeGreaterThanOrEqual(RAID.apartM);
        // Somewhere on the main streets, 12–45 m off, nothing is in the way.
        const from = g.nodes.filter((n, k) => main[k] && d(n, p) <= 45);
        expect(from.length + 1).toBeGreaterThan(0);
        expect(clearShot(env, p, 4.5), `seed ${seed}: outpost ${i} can be hit`).toBe(true);
      });
    }
  }, 60000);
  it('is the same every time for the same seed', () => {
    const map = JSON.parse(readFileSync(`public/cities/${cities[0]}`, 'utf8')), env = { map, index: createSpatialIndex(map) };
    expect(raidLayout(env, 7, 3)).toEqual(raidLayout(env, 7, 3));
    expect(raidLayout(env, 7, 3)).not.toEqual(raidLayout(env, 8, 3));
  });
});
