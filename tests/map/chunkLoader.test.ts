import { surfaceAt } from '../../src/map/spatial';
import { solidHouses } from '../../src/map/fitHouses';
import { describe, it, expect } from 'vitest';
import { ChunkLoader, BACKOFF_SEC, FETCH_TIMEOUT_SEC } from '../../src/map/chunkLoader';
import { createWorld } from '../../src/map/world';
import { cellRect, cellBBox, SKY_PREFETCH_M } from '../../src/map/chunks';
import { makeProjection } from '../../src/map/project';
import type { BBox, MapData } from '../../src/map/types';

const base = (): MapData => ({
  center: { lat: 10.8, lon: 106.7 }, bounds: { w: 1000, h: 1000 },
  roads: [{ id: 'w1', cls: 'major', widthM: 10, roundabout: false, pts: [{ x: -560, y: 100 }, { x: 560, y: 100 }] }],
  areas: [], pois: [],
});

/** Overpass JSON for one street from (560,100) to (900,100), in the world's frame. */
const json = (map: MapData) => {
  const p = makeProjection(map.center), a = p.toLatLon(500, 100), b = p.toLatLon(900, 100);
  return { elements: [
    { type: 'node', id: 1, lat: a.lat, lon: a.lon }, { type: 'node', id: 2, lat: b.lat, lon: b.lon },
    { type: 'way', id: 7, nodes: [1, 2], tags: { highway: 'primary' } },
  ] };
};

function setup(reachM?: number) {
  const world = createWorld(base());
  let t = 0;
  const calls: { bbox: BBox; resolve: (v: unknown) => void; reject: (e: unknown) => void }[] = [];
  const loader = new ChunkLoader(world, bbox => new Promise((resolve, reject) => { calls.push({ bbox, resolve, reject }); }), () => t, reachM);
  return { world, loader, calls, tick: (s: number) => { t += s; }, flush: () => new Promise(r => setTimeout(r, 0)) };
}
const nearEast = { x: 510, y: 100 };   // 50 m inside the right edge, by cell (2,1)

describe('ChunkLoader', () => {
  it('fetches nothing deep inside the preload', () => {
    const s = setup();
    s.loader.update({ x: 0, y: 0 });
    expect(s.calls).toHaveLength(0);
  });

  it('near the edge, fetches the nearest cell first, one at a time', () => {
    const s = setup();
    s.loader.update(nearEast);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].bbox).toEqual(cellBBox(s.world.map, cellRect(s.world.grid, 2, 1)));
    s.loader.update(nearEast);
    expect(s.calls).toHaveLength(1);
  });

  it('Flight Survival asks from farther off, before the edge comes into sight', () => {
    const at = { x: 0, y: 100 };   // some 500 m from the edge
    const usual = setup(), sky = setup(SKY_PREFETCH_M);
    usual.loader.update(at); sky.loader.update(at);
    expect(usual.calls).toHaveLength(0);
    expect(sky.calls).toHaveLength(1);
  });

  it('applies a square and reports it once', async () => {
    const s = setup();
    s.loader.update(nearEast);
    s.calls[0].resolve(json(s.world.map));
    await s.flush();
    const got = s.loader.takeApplied();
    expect(got.map(a => a.key)).toEqual(['2,1']);
    expect(got[0].part.roads.length).toBeGreaterThan(0);
    expect(s.loader.takeApplied()).toEqual([]);
    expect(s.world.loaded.has('2,1')).toBe(true);
    // And the next square goes out.
    s.loader.update(nearEast);
    expect(s.calls).toHaveLength(2);
  });

  it('after a failure nothing at all is asked for 5, 10, 20, 20 s (a busy server gets no burst of other squares)', async () => {
    expect(BACKOFF_SEC).toEqual([5, 10, 20]);
    const s = setup();
    s.loader.update(nearEast);
    for (const wait of [5, 10, 20, 20]) {
      const n = s.calls.length;
      s.calls[n - 1].reject(new Error('Overpass unavailable'));
      await s.flush();
      s.loader.update(nearEast);
      s.tick(wait - 0.1); s.loader.update(nearEast);
      expect(s.calls).toHaveLength(n);
      s.tick(0.2); s.loader.update(nearEast);
      expect(s.calls).toHaveLength(n + 1);
    }
  });

  it('a success ends the wait: the next square goes out at once', async () => {
    const s = setup();
    s.loader.update(nearEast);
    s.calls[0].reject(new Error('Overpass unavailable'));
    await s.flush();
    s.tick(BACKOFF_SEC[0] + 0.1); s.loader.update(nearEast);
    s.calls[1].resolve(json(s.world.map));
    await s.flush();
    s.loader.update(nearEast);
    expect(s.calls).toHaveLength(3);
    s.calls[2].reject(new Error('Overpass unavailable'));   // the streak starts again from 5 s
    await s.flush();
    s.tick(BACKOFF_SEC[0] + 0.1); s.loader.update(nearEast);
    expect(s.calls).toHaveLength(4);
  });

  it('a failing server never throws out of update', async () => {
    const s = setup();
    for (let i = 0; i < 6; i++) {
      expect(() => s.loader.update(nearEast)).not.toThrow();
      s.calls[s.calls.length - 1]?.reject(new Error('Overpass unavailable'));
      await s.flush();
      s.tick(30);
    }
  });

  it('edge status', async () => {
    const s = setup();
    s.loader.update(nearEast);
    expect(s.loader.edgeStatus({ x: 550, y: 100 }, 0)).toBe('loading');
    expect(s.loader.edgeStatus({ x: 550, y: 100 }, Math.PI)).toBe(null);
    s.calls[0].reject(new Error('Overpass unavailable'));
    await s.flush();
    expect(s.loader.edgeStatus({ x: 550, y: 100 }, 0)).toBe('retrying');
  });

  it('late result after dispose is ignored', async () => {
    const s = setup();
    s.loader.update(nearEast);
    s.loader.dispose();
    s.calls[0].resolve(json(s.world.map));
    await s.flush();
    expect(s.world.loaded.has('2,1')).toBe(false);
    expect(s.loader.takeApplied()).toEqual([]);
  });

  it('a request that never answers times out: it counts as a failure, loading moves on, and its late answer is ignored', async () => {
    const s = setup(), cells = s.world.loaded.size;
    s.loader.update(nearEast);
    expect(s.calls).toHaveLength(1);
    s.tick(FETCH_TIMEOUT_SEC - 1);
    s.loader.update(nearEast);
    expect(s.calls).toHaveLength(1);          // still waiting, within the limit
    s.tick(2);
    s.loader.update(nearEast);
    expect(s.loader.edgeStatus({ x: 555, y: 100 }, 0)).toBe('retrying');
    s.tick(BACKOFF_SEC[0] + 0.1); s.loader.update(nearEast);
    expect(s.calls).toHaveLength(2);          // not stalled: after the usual wait, asking goes on
    s.calls[0].resolve(json(s.world.map));   // the stuck one finally answers
    await s.flush();
    expect(s.loader.takeApplied()).toHaveLength(0);
    expect(s.world.loaded.size).toBe(cells);
  });

  describe('real houses along with a square', () => {
    const box = (x: number, y: number) => [{ x, y }, { x: x + 8, y }, { x: x + 8, y: y + 8 }, { x, y: y + 8 }];
    const withHouses = (houses: (rect: { x0: number }, waitMs: number) => Promise<ReturnType<typeof box>[]>) => {
      const world = createWorld(solidHouses({ ...base(), houses: [box(580, 200).flatMap(p => [p.x, p.y])] })), answers: ((v: unknown) => void)[] = [];
      return { world, answers, loader: new ChunkLoader(world, () => new Promise(r => { answers.push(r); }), () => 0, undefined, houses) };
    };
    it('those that fit its streets, and not those the city has already; they are solid', async () => {
      const asked: number[] = [], s = withHouses(async (_r, wait) => { asked.push(wait); return [box(650, 130), box(650, 96), box(580, 200)]; });
      s.loader.update(nearEast); expect(asked).toEqual([0]);   // on their way while the streets are
      s.answers[0](json(s.world.map)); await new Promise(r => setTimeout(r, 5));
      const [got] = s.loader.takeApplied(), own = got.part.areas.filter(a => a.id.includes('ov')); expect(own.map(a => a.ring)).toEqual([box(650, 130)]); expect(got.part.overture).toBe(true);
      expect(surfaceAt(s.world.index, { x: 654, y: 134 })).toBe('building');
      expect(asked).toHaveLength(2); expect(asked[1]).toBeLessThanOrEqual(2000);
    });
    it('one that reaches over the edge belongs to one square and is drawn in both', async () => {
      const s = withHouses(async () => { const { x0 } = cellRect(s.world.grid, 2, 1); return [box(x0 - 6, 160), box(x0 - 2, 190)]; });
      s.loader.update(nearEast); s.answers[0](json(s.world.map)); await new Promise(r => setTimeout(r, 5));
      const [{ part }] = s.loader.takeApplied(), ov = (l: { id: string; ring: { y: number }[] }[]) => l.filter(a => a.id.includes('ov')).map(a => a.ring[0].y);
      expect(ov(part.areas)).toEqual([190]); expect(ov(part.draw.areas)).toEqual(expect.arrayContaining([160, 190]));
    });
    it('without them the square comes all the same', async () => {
      const s = withHouses(async () => { throw new Error('gone'); });
      s.loader.update(nearEast); s.answers[0](json(s.world.map)); await new Promise(r => setTimeout(r, 5));
      const [got] = s.loader.takeApplied(); expect(got.key).toBe('2,1'); expect(got.part.overture).toBeUndefined();
    });
  });
});
