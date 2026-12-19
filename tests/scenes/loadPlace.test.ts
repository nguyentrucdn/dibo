import { describe, it, expect, vi } from 'vitest';
vi.mock('../../src/map/places', async (orig) => ({ ...(await orig<typeof import('../../src/map/places')>()), fetchOverpass: vi.fn(async () => { throw new Error('offline'); }) }));
import { loadPlace } from '../../src/scenes/loadPlace';

describe('loadPlace', () => {
  it('a failed download says so (so travel can retry instead of skipping the city)', async () => {
    const r = await loadPlace({ id: 'w-x', name: 'X', lat: 1, lon: 2 }, () => {});
    expect('fail' in r && r.reason).toBe('download');
  });
});
