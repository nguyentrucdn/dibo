import { describe, it, expect } from 'vitest';
import { fitHouses, housesOf } from '../../src/map/fitHouses';
import type { MapData, Vec2 } from '../../src/map/types';

const box = (x: number, y: number, w = 8, h = 10): Vec2[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const map: MapData = {
  center: { lat: 0, lon: 0 }, bounds: { w: 400, h: 400 }, pois: [],
  roads: [{ id: 'a', cls: 'major', pts: [{ x: -200, y: 0 }, { x: 200, y: 0 }], widthM: 10, roundabout: false, lanes: 4 }, { id: 'b', cls: 'alley', pts: [{ x: 0, y: 0 }, { x: 0, y: 200 }], widthM: 4, roundabout: false }],
  areas: [{ id: 'w1', kind: 'building', ring: box(60, 20, 20, 20) }, { id: 'l', kind: 'water', ring: box(-150, 50, 50, 50) }],
};
describe('real houses the first map does not know', () => {
  it('those that fit are kept, as they are', () => { const got = fitHouses(map, [box(20, 20), box(5, 40)]); expect(got).toHaveLength(2); expect(housesOf({ houses: got })[0]).toEqual({ id: 'ov0', kind: 'building', ring: box(20, 20) }); });
  it('not one a road runs through or into, nor one that stands in a wide road drawn by its lanes', () => { expect(fitHouses(map, [box(20, -4), box(-3, 80), box(100, 6)])).toEqual([]); expect(fitHouses(map, [box(100, 8)])).toHaveLength(1); });
  it('not one the map has already, one in the water, one on another, a shed or a broken outline', () => {
    expect(fitHouses(map, [box(62, 22), box(-130, 70), box(100, 100, 3, 3), [{ x: 1, y: 1 }]])).toEqual([]); expect(fitHouses(map, [box(100, 100), box(101, 101)])).toHaveLength(1); expect(fitHouses(map, [box(100, 100), box(108, 100)])).toHaveLength(2);
  });
  it('those of a later square have names of their own', () => expect(housesOf({ houses: [[0, 0, 9, 0, 9, 9]] }, '2,1:')[0].id).toBe('2,1:ov0'));
  it('a map without them has none', () => expect(housesOf({})).toEqual([]));
});
