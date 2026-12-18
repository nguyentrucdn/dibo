import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { roadGraph, nearestNode, flowField, stepOnRoads } from '../../../src/game/quests/roadGraph';
import { createSpatialIndex, surfaceAt } from '../../../src/map/spatial';
import type { MapData, Vec2 } from '../../../src/map/types';

// A U of streets around a solid block: the only way from A to C is along B.
const U: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 400, h: 300 },
  roads: [
    { id: 'A', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }] },
    { id: 'B', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 200, y: 0 }, { x: 200, y: 100 }] },
    { id: 'C', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 200, y: 100 }, { x: 0, y: 100 }] },
  ],
  areas: [{ id: 'block', kind: 'building', ring: [{ x: -10, y: 10 }, { x: 190, y: 10 }, { x: 190, y: 90 }, { x: -10, y: 90 }] }],
  pois: [],
};
const ix = createSpatialIndex(U);

describe('road graph', () => {
  it('joins streets where they share a point', () => {
    const g = roadGraph(U);
    expect(g.nodes).toHaveLength(5);                       // (0,0) (100,0) (200,0) (200,100) (0,100)
    const corner = nearestNode(g, { x: 200, y: 0 });
    expect(g.adj[corner].length).toBe(2);
  });
  it('the graph is built once per map', () => expect(roadGraph(U)).toBe(roadGraph(U)));
  it('flowField gives road distance to the target', () => {
    const g = roadGraph(U);
    const f = flowField(g, nearestNode(g, { x: 0, y: 100 }));
    expect(f[nearestNode(g, { x: 0, y: 0 })]).toBeCloseTo(500);
  });
  it('a monster follows the streets around the block, never cutting through', () => {
    const g = roadGraph(U);
    const player: Vec2 = { x: 0, y: 100 };
    const m = { pos: { x: 0, y: 0 } as Vec2, next: -1 };
    let t = 0;
    for (; t < 300 && Math.hypot(m.pos.x - player.x, m.pos.y - player.y) > 2; t += 1 / 30) {
      stepOnRoads(g, m, player, 3, 1 / 30);
      expect(surfaceAt(ix, m.pos), `at t=${t.toFixed(1)}`).toBe('road');
    }
    expect(t).toBeGreaterThan(500 / 3 - 2);               // took the long way: ~500 m at 3 m/s
    expect(t).toBeLessThan(500 / 3 + 10);
  });
  it('real city: every road point is a graph node and monsters stay on roads', () => {
    const hanoi: MapData = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8'));
    const hix = createSpatialIndex(hanoi);
    const g = roadGraph(hanoi);
    expect(g.nodes.length).toBeGreaterThan(1000);
    const player = hanoi.roads[10].pts[0];
    const m = { pos: { ...hanoi.roads[200].pts[0] }, next: -1 };
    for (let i = 0; i < 600; i++) {
      stepOnRoads(g, m, player, 3, 1 / 10);
      expect(['road']).toContain(surfaceAt(hix, m.pos));
    }
  });
});

import { stepToward, flowFieldTo } from '../../../src/game/quests/roadGraph';
describe('heading for the nearest of several targets', () => {
  // A square ring road around a block, 100 m a side, with a spur road leading in from the east.
  const ring: MapData = {
    center: { lat: 0, lon: 0 }, bounds: { w: 600, h: 600 },
    roads: [
      { id: 'sq', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: -50, y: -50 }, { x: 0, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 0, y: 50 }, { x: -50, y: 50 }, { x: -50, y: 0 }, { x: -50, y: -50 }] },
      { id: 'east', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: 50, y: 0 }, { x: 150, y: 0 }, { x: 250, y: 0 }] },
      { id: 'west', cls: 'minor', widthM: 8, roundabout: false, pts: [{ x: -50, y: 0 }, { x: -150, y: 0 }, { x: -250, y: 0 }] },
    ],
    areas: [], pois: [],
  };
  const g = roadGraph(ring);
  const sides = [{ x: 50, y: 0 }, { x: -50, y: 0 }, { x: 0, y: 50 }, { x: 0, y: -50 }].map(p => nearestNode(g, p));
  it('flowFieldTo with several targets measures the distance to the nearest one', () => {
    const f = flowFieldTo(g, sides);
    expect(f[nearestNode(g, { x: 250, y: 0 })]).toBeCloseTo(200);
    expect(f[nearestNode(g, { x: -250, y: 0 })]).toBeCloseTo(200);
  });
  it('a walker from the east arrives on the east side, one from the west on the west side', () => {
    for (const [from, sign] of [[{ x: 250, y: 0 }, 1], [{ x: -250, y: 0 }, -1]] as const) {
      const m = { pos: { ...from }, next: -1 };
      // ~200 m at 3 m/s: stop as soon as it reaches the ring (in the game, that's the castle wall).
      for (let i = 0; i < 1200 && Math.hypot(m.pos.x, m.pos.y) > 50.5; i++) stepToward(g, m, sides, { x: 0, y: 0 }, 3, 1 / 10);
      expect(Math.hypot(m.pos.x, m.pos.y)).toBeLessThanOrEqual(50.5);
      expect(Math.sign(m.pos.x)).toBe(sign);
    }
  });
});
