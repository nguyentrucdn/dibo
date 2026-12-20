import { describe, it, expect, vi } from 'vitest';
vi.mock('../../src/map/places', async (orig) => ({ ...(await orig<typeof import('../../src/map/places')>()), fetchOverpass: vi.fn(async () => { throw new Error('offline'); }) }));
import { loadPlace } from '../../src/scenes/loadPlace';

describe('loadPlace', () => {
  it('a failed download says so (so travel can retry instead of skipping the city)', async () => {
    const r = await loadPlace({ id: 'w-x', name: 'X', lat: 1, lon: 2 }, () => {});
    expect('fail' in r && r.reason).toBe('download');
  });
});

import { downloadStatus } from '../../src/scenes/loadPlace';

describe('downloadStatus: what the player sees while a map downloads', () => {
  it('counts the seconds while the map server prepares the map', () => {
    expect(downloadStatus('Thảo Điền', 12, null)).toBe('Downloading the map around Thảo Điền…\nThe map server is preparing it · 12 s');
  });
  it('shows the megabytes received, with a percentage when the size is known', () => {
    expect(downloadStatus('X', 20, { bytes: 1_430_000 })).toBe('Downloading the map around X…\n1.4 MB received · 20 s');
    expect(downloadStatus('X', 20, { bytes: 1_500_000, total: 3_000_000 })).toBe('Downloading the map around X…\n50% · 1.5 of 3.0 MB');
    expect(downloadStatus('X', 3, { bytes: 180_000 })).toBe('Downloading the map around X…\n180 KB received · 3 s');
    expect(downloadStatus('X', 3, { bytes: 300_000, total: 600_000 })).toBe('Downloading the map around X…\n50% · 300 of 600 KB');
  });
});
