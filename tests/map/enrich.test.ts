import { describe, it, expect } from 'vitest';
import { enrich } from '../../src/map/enrich';
import type { MapData } from '../../src/map/types';

const ring = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }], pts = [{ x: 0, y: 0 }, { x: 50, y: 0 }];
const map = (more: object, road: object, trees?: MapData['trees']): MapData => ({ center: { lat: 0, lon: 0 }, bounds: { w: 100, h: 100 }, roads: [{ id: 'w1', cls: 'major', pts, widthM: 10, roundabout: false, ...road }, { id: 'w1.1', cls: 'major', pts, widthM: 10, roundabout: false }], areas: [{ id: 'w2', kind: 'building', ring, ...more }, { id: 'w3', kind: 'building', ring }], pois: [], ...(trees ? { trees } : {}) });
describe('adding to a map what only the 3D city uses', () => {
  it('heights, looks, lanes, bridges and trees come; streets, houses and places stay exactly as they were', () => {
    const old = map({}, {}), fresh = map({ floors: 40, tallM: 130, paint: '#aabbcc', ring: [{ x: 5, y: 5 }] }, { lanes: 4, oneway: true, bridge: true, widthM: 99, name: 'New name' }, [{ x: 3, y: 4 }]); fresh.areas.push({ id: 'w9', kind: 'building', ring }); fresh.roads.push({ ...fresh.roads[0], id: 'w9' });
    const before = JSON.stringify(old), got = enrich(old, fresh); expect(JSON.stringify(old)).toBe(before);
    expect(got.areas).toHaveLength(2); expect(got.areas[0]).toEqual({ id: 'w2', kind: 'building', ring, floors: 40, tallM: 130, paint: '#aabbcc' }); expect(got.areas[1]).toEqual(old.areas[1]);
    expect(got.roads[0]).toEqual({ ...old.roads[0], lanes: 4, oneway: true, bridge: true }); expect(got.roads[1]).toMatchObject({ id: 'w1.1', lanes: 4, widthM: 10 }); expect(got.roads).toHaveLength(2);
    expect(got.trees).toEqual([{ x: 3, y: 4 }]);
  });
  it('doing it again forgets what the map no longer says', () => { const got = enrich(enrich(map({}, {}), map({ floors: 4 }, { lanes: 4 }, [{ x: 1, y: 1 }])), map({}, {})); expect(got).toEqual(map({}, {})); });
});
