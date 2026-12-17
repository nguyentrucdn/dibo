import { describe, it, expect } from 'vitest';
import { pickChaos, CHAOS_DEFS } from '../../src/game/chaos/select';
import { createRng } from '../../src/game/rng';
import { loadFixtureMap } from '../fixtures';
import type { Vehicle } from '../../src/game/vehicle';
import { closestOnSeg } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';

const map = loadFixtureMap();
const noRoundabout: MapData = { ...map, roads: map.roads.filter(r => !r.roundabout) };
const car = (x: number, y: number): Vehicle => ({ pos: { x, y }, heading: 0, speed: 0, wobbleSec: 0 });
const def = (k: string) => CHAOS_DEFS.find(d => d.kind === k)!;

describe('pickChaos', () => {
  it('returns 1–3 events with unique kinds', () => {
    for (let s = 0; s < 300; s++) {
      const ev = pickChaos(map, createRng(s), 5, 120);
      expect(ev.length).toBeGreaterThanOrEqual(1);
      expect(ev.length).toBeLessThanOrEqual(3);
      expect(new Set(ev.map(e => e.kind)).size).toBe(ev.length);
    }
  });
  it('start times fall within 10%–70% of the time limit', () => {
    for (let s = 0; s < 100; s++)
      for (const e of pickChaos(map, createRng(s), 5, 100)) {
        expect(e.startAtSec).toBeGreaterThanOrEqual(10);
        expect(e.startAtSec).toBeLessThanOrEqual(70);
      }
  });
  it('skips the giant cat when there is no roundabout, still ≥ 1 event', () => {
    for (let s = 0; s < 200; s++) {
      const ev = pickChaos(noRoundabout, createRng(s), 10, 120);
      expect(ev.length).toBeGreaterThanOrEqual(1);
      expect(ev.map(e => e.kind)).not.toContain('giantCat');
    }
  });
  it('absurd events get more common with level', () => {
    const share = (level: number) => {
      let withAbsurd = 0;
      for (let s = 0; s < 500; s++) if (pickChaos(map, createRng(s), level, 120).some(e => e.layer === 'absurd')) withAbsurd++;
      return withAbsurd / 500;
    };
    expect(share(1)).toBeLessThan(0.35);
    expect(share(6)).toBeGreaterThan(0.7);
  });
});

describe('spawn hooks', () => {
  it('rush hour spawns on a major road', () => {
    const p = def('rushHour').findSpawn(map, createRng(1))!;
    const main = map.roads.find(r => r.cls === 'major')!;
    expect(Math.abs(p.y - main.pts[0].y)).toBeLessThan(1); // fixture's only major road is horizontal
  });
  it('ducks spawn within 50 m of water or park', () => {
    for (let s = 0; s < 20; s++) {
      const p = def('ducks').findSpawn(map, createRng(s))!;
      const near = map.areas.filter(a => a.kind !== 'building').some(a => a.ring.some((q, i) => {
        const c = closestOnSeg(p, q, a.ring[(i + 1) % a.ring.length]);
        return Math.hypot(c.x - p.x, c.y - p.y) <= 50;
      }));
      expect(near).toBe(true);
    }
  });
  it('giant cat needs a roundabout', () => {
    expect(def('giantCat').findSpawn(noRoundabout, createRng(1))).toBeNull();
    expect(def('giantCat').findSpawn(map, createRng(1))).not.toBeNull();
  });
});

describe('event behavior', () => {
  it('honking near ducks costs 3 s, far away costs nothing', () => {
    const d = def('ducks');
    const spawn = d.findSpawn(map, createRng(2))!;
    const ev = d.create(spawn, 0, map, createRng(2));
    ev.active = true;
    const duck = ev.obstacles[0].pos;
    expect(ev.onHonk!(car(duck.x + 20, duck.y)).timePenaltySec).toBe(3);
    expect(ev.onHonk!(car(duck.x + 500, duck.y)).timePenaltySec).toBe(0);
  });
  it('booping the cat up close removes it', () => {
    const d = def('giantCat');
    const ev = d.create(d.findSpawn(map, createRng(1))!, 0, map, createRng(1));
    ev.active = true;
    const cat = ev.obstacles[0];
    ev.onHonk!(car(cat.pos.x + 200, cat.pos.y));
    expect(ev.obstacles).toHaveLength(1);
    ev.onHonk!(car(cat.pos.x + cat.radiusM + 5, cat.pos.y));
    expect(ev.obstacles).toHaveLength(0);
  });
  it('touching an obstacle bumps once per second: −2 s, mood −5', () => {
    const d = def('giantCat');
    const ev = d.create(d.findSpawn(map, createRng(1))!, 0, map, createRng(1));
    ev.active = true;
    const at = car(ev.obstacles[0].pos.x, ev.obstacles[0].pos.y);
    expect(ev.update(1 / 60, at)).toEqual({ timePenaltySec: 2, moodDelta: -5, bumped: true });
    expect(ev.update(1 / 60, at).bumped).toBe(false);
    for (let i = 0; i < 60; i++) ev.update(1 / 60, car(9999, 9999));
    expect(ev.update(1 / 60, at).bumped).toBe(true);
  });
  it('rush-hour cars move', () => {
    const d = def('rushHour');
    const ev = d.create(d.findSpawn(map, createRng(1))!, 0, map, createRng(1));
    ev.active = true;
    const before = { ...ev.obstacles[0].pos };
    for (let i = 0; i < 60; i++) ev.update(1 / 60, car(9999, 9999));
    expect(Math.hypot(ev.obstacles[0].pos.x - before.x, ev.obstacles[0].pos.y - before.y)).toBeGreaterThan(2);
    expect(ev.obstacles.length).toBeGreaterThanOrEqual(4);
  });
});
