import { describe, it, expect, vi } from 'vitest';
vi.mock('../../src/map/places', async (orig) => ({ ...(await orig<typeof import('../../src/map/places')>()), fetchOverpass: vi.fn(async () => { throw new Error('offline'); }) }));
vi.mock('../../src/map/overture', () => ({ realHouses: { near: vi.fn(async () => []) } }));
import { fixtureJson, loadFixtureMap } from '../fixtures';
import { realHouses } from '../../src/map/overture';
import { fetchOverpass } from '../../src/map/places';
import { loadPlace } from '../../src/scenes/loadPlace';

describe('loadPlace', () => {
  it('a failed download says so (so Breakthrough can retry instead of skipping the city)', async () => {
    const r = await loadPlace({ id: 'w-x', name: 'X', lat: 1, lon: 2 }, () => {});
    expect('fail' in r && r.reason).toBe('download');
  });
});

import { downloadStatus, estimatePercent } from '../../src/scenes/loadPlace';

describe('estimatePercent: an honest-looking bar without knowing the size', () => {
  it('starts at 0 and creeps up to at most 30% while the server prepares the map', () => {
    expect(estimatePercent(0, null)).toBe(0);
    expect(estimatePercent(10, null)).toBeGreaterThan(estimatePercent(5, null));
    expect(estimatePercent(600, null)).toBeLessThanOrEqual(30);
  });
  it('climbs with the data received, never past 95% before it is done', () => {
    const a = estimatePercent(20, { bytes: 200_000 }), b = estimatePercent(20, { bytes: 2_000_000 }), c = estimatePercent(20, { bytes: 50_000_000 });
    expect(a).toBeGreaterThan(estimatePercent(20, null));
    expect(b).toBeGreaterThan(a);
    expect(c).toBeLessThanOrEqual(95);
  });
  it('ignores a size from the server: a tiny error page from a busy server must not fill the bar', () => {
    expect(estimatePercent(2, { bytes: 900, total: 900 })).toBeLessThan(10);
  });
});

describe('downloadStatus: what the player sees while a map downloads', () => {
  it('the percent after the title, then the detail line', () => {
    expect(downloadStatus('X', 12, null, 25)).toBe('Downloading the map around X… 25%\nThe map server is preparing it · 12 s');
    expect(downloadStatus('X', 20, { bytes: 1_430_000 }, 70)).toBe('Downloading the map around X… 70%\n1.4 MB received · 20 s');
    expect(downloadStatus('X', 3, { bytes: 180_000 }, 40)).toBe('Downloading the map around X… 40%\n180 KB received · 3 s');
  });
  it('loadPlace reports the percent with each message, for the screens to draw a bar', async () => {
    const pcts: (number | undefined)[] = [];
    await loadPlace({ id: 'w-x', name: 'X', lat: 1, lon: 2 }, (_m, pct) => pcts.push(pct));
    expect(pcts[0]).toBe(0);
  });
});

describe('loadPlace brings the real houses too', () => {
  const place = { id: 'w-x', name: 'X', ...loadFixtureMap().center };
  const far = [{ x: 9000, y: 9000 }, { x: 9010, y: 9000 }, { x: 9010, y: 9010 }, { x: 9000, y: 9010 }];
  it('they are part of its map', async () => {
    vi.mocked(fetchOverpass).mockResolvedValueOnce(fixtureJson); vi.mocked(realHouses.near).mockResolvedValue([far]);
    const r = await loadPlace(place, () => {}); expect('map' in r && r.map.houses).toEqual([far.flatMap(p => [p.x, p.y])]);
  });
  it('none, or an error: the place opens without them', async () => {
    for (const none of [async () => [], async () => { throw new Error('gone'); }]) {
      vi.mocked(fetchOverpass).mockResolvedValueOnce(fixtureJson); vi.mocked(realHouses.near).mockImplementation(none);
      const r = await loadPlace(place, () => {}); expect('map' in r).toBe(true); expect('map' in r && r.map.houses).toBeUndefined();
    }
  });
});
