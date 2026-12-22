import { describe, it, expect } from 'vitest';
import { addChunk, createWorld } from '../../src/map/world';
import { insideWorld } from '../../src/map/spatial';
import { flowField, nearestNode, roadGraph } from '../../src/game/quests/roadGraph';
import { roadsideSpot } from '../../src/game/enemies';
import { createRng } from '../../src/game/rng';
import { stepVehicle, type Vehicle } from '../../src/game/vehicle';
import type { ChunkPart } from '../../src/map/chunks';
import type { MapData } from '../../src/map/types';

// A 1000 m preload, drawn to ±560: a 2×2 grid of 560 m cells. One street runs east across it at y = 100.
const base = (): MapData => ({
  center: { lat: 10.8, lon: 106.7 }, bounds: { w: 1000, h: 1000 },
  roads: [{ id: 'w1', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: -560, y: 100 }, { x: 560, y: 100 }] }],
  areas: [], pois: [],
});
const east: ChunkPart = {
  roads: [{ id: 'w1@2,1', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: 560, y: 100 }, { x: 900, y: 100 }] }],
  areas: [], pois: [], draw: { roads: [], areas: [] },
};
const driveEast = (w: ReturnType<typeof createWorld>, secs: number) => {
  let v: Vehicle = { pos: { x: 400, y: 100 }, heading: 0, speed: 0, wobbleSec: 0 };
  let maxX = v.pos.x;
  for (let t = 0; t < secs * 60; t++) { v = stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60, w.index).v; maxX = Math.max(maxX, v.pos.x); }
  return maxX;
};

describe('world', () => {
  it('createWorld does not touch the base map', () => {
    const b = base(), w = createWorld(b);
    addChunk(w, '2,1', east);
    expect(b.roads).toHaveLength(1);
    expect(w.map.roads).toHaveLength(2);
  });

  it('the wall is the loaded edge', () => {
    const w = createWorld(base());
    expect(insideWorld(w.index, { x: 0, y: 0 })).toBe(true);
    expect(insideWorld(w.index, { x: 700, y: 100 })).toBe(false);
    addChunk(w, '2,1', east);
    expect(insideWorld(w.index, { x: 700, y: 100 })).toBe(true);
    expect(insideWorld(w.index, { x: 700, y: -100 })).toBe(false);   // cell (2,0) is still not loaded
  });

  it('a road crossing the seam joins the road graph', () => {
    const w = createWorld(base());
    roadGraph(w.map);   // built before the square arrives
    addChunk(w, '2,1', east);
    const g = roadGraph(w.map);
    expect(Number.isFinite(flowField(g, nearestNode(g, { x: 900, y: 100 }))[nearestNode(g, { x: -560, y: 100 })])).toBe(true);
  });

  it('shooters can spawn on new streets', () => {
    const w = createWorld(base());
    roadsideSpot(w.map, createRng(1), { x: 0, y: 0 }, 0, 300);   // fills its cache
    addChunk(w, '2,1', east);
    expect(roadsideSpot(w.map, createRng(1), { x: 800, y: 100 }, 0, 60)).not.toBeNull();
  });

  it('driving stops at the loaded edge and continues once loaded', () => {
    const w = createWorld(base());
    expect(driveEast(w, 30)).toBeLessThan(561);
    addChunk(w, '2,1', east);
    expect(driveEast(w, 30)).toBeGreaterThan(600);
  });
});
