import { describe, it, expect } from 'vitest';
import { MAP_MARGIN_M } from '../../src/map/spatial';
import { MAP_PIXEL_BUDGET, pxPerMFor } from '../../src/render/mapStyle';
import { bboxAround, placeId, parseSearchResults, checkPlayable, overpassQuery, PLACE_SIZE_M } from '../../src/map/places';
import { makeProjection } from '../../src/map/project';
import { createSpatialIndex } from '../../src/map/spatial';
import { loadFixtureMap } from '../fixtures';
import type { MapData } from '../../src/map/types';

describe('picking any place', () => {
  it('bboxAround makes a ~2.5 km square centred on the point', () => {
    const b = bboxAround(52.37, 4.89);
    const proj = makeProjection({ lat: 52.37, lon: 4.89 });
    const sw = proj.toLocal(b.south, b.west), ne = proj.toLocal(b.north, b.east);
    expect(ne.x - sw.x).toBeCloseTo(PLACE_SIZE_M, -1);
    expect(sw.y - ne.y).toBeCloseTo(PLACE_SIZE_M, -1);
    expect((b.south + b.north) / 2).toBeCloseTo(52.37, 6);
    expect(PLACE_SIZE_M).toBe(2500);
  });
  it('a whole Anywhere map, drawn, fits the GPU pixel budget (phones)', () => {
    const side = PLACE_SIZE_M + 2 * MAP_MARGIN_M, px = pxPerMFor(side * side);
    expect(side * side * px * px).toBeLessThanOrEqual(MAP_PIXEL_BUDGET);
    expect(px).toBeGreaterThanOrEqual(1.4);                          // still sharp enough up close
  });
  it('placeId is stable for nearby taps (≈10 m)', () => {
    expect(placeId(21.028512, 105.854213)).toBe('place:21.0285,105.8542');
    expect(placeId(21.028549, 105.854201)).toBe(placeId(21.028512, 105.854213));
  });
  it('parses search results and skips junk', () => {
    const r = parseSearchResults([
      { display_name: 'Hoàn Kiếm, Hà Nội, Việt Nam', lat: '21.0285', lon: '105.8542' },
      { display_name: 'broken', lat: 'x', lon: '1' },
      'nope',
    ]);
    expect(r).toEqual([{ name: 'Hoàn Kiếm', detail: 'Hà Nội, Việt Nam', lat: 21.0285, lon: 105.8542 }]);
    expect(parseSearchResults({ error: 'oops' })).toEqual([]);
  });
  it('the Overpass query covers the bbox and the same features as the built-in cities', () => {
    const q = overpassQuery({ south: 1, west: 2, north: 3, east: 4 });
    expect(q).toContain('way[highway](1,2,3,4)');
    expect(q).toContain('way[building](1,2,3,4)');
    expect(q).toContain('node[natural=tree](1,2,3,4)'); expect(q).toContain('way[natural=tree_row](1,2,3,4)');
    expect(q).toContain('[out:json]');
  });
});

describe('checkPlayable', () => {
  it('a real town centre is playable', () => {
    const map = loadFixtureMap();
    expect(checkPlayable(map, createSpatialIndex(map))).toEqual({ ok: true });
  });
  it('the middle of nowhere is not', () => {
    const empty: MapData = { center: { lat: 0, lon: 0 }, bounds: { w: 1200, h: 1200 }, roads: [], areas: [], pois: [] };
    expect(checkPlayable(empty, createSpatialIndex(empty))).toEqual({ ok: false, reason: 'roads' });
  });
  it('streets but no shops is not', () => {
    const map = { ...loadFixtureMap(), pois: [] };
    expect(checkPlayable(map, createSpatialIndex(map))).toEqual({ ok: false, reason: 'places' });
  });
});

import { fetchOverpass, OVERPASS_MIRRORS } from '../../src/map/places';
describe('fetchOverpass', () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const busy = () => new Response('busy', { status: 502 });
  const bbox = { south: 1, west: 2, north: 3, east: 4 };
  it('falls back to the next mirror straight away when one is busy', async () => {
    const urls: string[] = [];
    const fetchFn = async (url: string) => { urls.push(url); return urls.length === 1 ? busy() : ok({ elements: [] }); };
    const sleeps: number[] = [];
    const json = await fetchOverpass(bbox, { fetchFn, sleep: async ms => { sleeps.push(ms); } });
    expect(json).toEqual({ elements: [] });
    expect(urls).toEqual([OVERPASS_MIRRORS[0], OVERPASS_MIRRORS[1]]);
    expect(sleeps).toEqual([]);
    expect(OVERPASS_MIRRORS.length).toBeGreaterThanOrEqual(3);
  });
  it('waits only after every mirror was busy, then gives up after the last round', async () => {
    let calls = 0;
    const sleeps: number[] = [];
    await expect(fetchOverpass(bbox, { fetchFn: async () => { calls++; return busy(); }, sleep: async ms => { sleeps.push(ms); }, maxAttempts: 2 }))
      .rejects.toThrow();
    expect(calls).toBe(2 * OVERPASS_MIRRORS.length);
    expect(sleeps).toHaveLength(1);
  });
  it('a network error counts as busy', async () => {
    let calls = 0;
    const json = await fetchOverpass(bbox, { fetchFn: async () => { if (calls++ === 0) throw new TypeError('offline'); return ok({ elements: [1] }); }, sleep: async () => {} });
    expect(json).toEqual({ elements: [1] });
  });
});

describe('fetchOverpass progress', () => {
  const bbox = { south: 0, west: 0, north: 0.01, east: 0.01 };
  const streamed = (chunks: string[], total?: number) => () => {
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({ start(c) { for (const ch of chunks) c.enqueue(enc.encode(ch)); c.close(); } });
    return Promise.resolve(new Response(body, { status: 200, headers: total ? { 'Content-Length': String(total) } : {} }));
  };

  it('reports the bytes as they arrive, and still returns the parsed map', async () => {
    const seen: ({ bytes: number; total?: number } | null)[] = [];
    const json = await fetchOverpass(bbox, { fetchFn: streamed(['{"elements"', ':[1,2]}']), onProgress: p => seen.push(p) });
    expect(json).toEqual({ elements: [1, 2] });
    expect(seen).toEqual([null, { bytes: 11 }, { bytes: 18 }]);
  });

  it('starts the count again when a server sends something unusable and the next one is tried', async () => {
    const seen: ({ bytes: number } | null)[] = [];
    let n = 0;
    const fetchFn = () => { n++; return n === 1 ? streamed(['<html>busy'])() : streamed(['{"elements":[]}'])(); };
    await fetchOverpass(bbox, { fetchFn, onProgress: p => seen.push(p) });
    expect(seen).toEqual([null, { bytes: 10 }, null, { bytes: 15 }]);
  });

  it('passes the size on when the server sends it', async () => {
    const seen: ({ bytes: number; total?: number } | null)[] = [];
    await fetchOverpass(bbox, { fetchFn: streamed(['{"elements":[]}'], 15), onProgress: p => seen.push(p) });
    expect(seen.at(-1)).toEqual({ bytes: 15, total: 15 });
  });
});
