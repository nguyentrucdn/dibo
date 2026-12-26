import { describe, it, expect } from 'vitest';
import { squaresOf } from '../../src/render/sky/cityMesh';
import { shopOf, signsOf } from '../../src/render/sky/realPlaces';
import type { Area, MapData, Poi } from '../../src/map/types';

const road: MapData['roads'][number] = { id: 'r', cls: 'minor', pts: [{ x: 0, y: 0 }, { x: 200, y: 0 }], widthM: 7, roundabout: false };
const poi = (id: string, x: number, y: number, tags: Record<string, string>, kind: Poi['kind'] = 'food'): Poi => ({ id, name: `Quán ${id}`, kind, pos: { x, y }, tags });
describe('real names over the shops', () => {
  const house: Area = { id: 'w', kind: 'building', ring: [{ x: 0, y: 5 }, { x: 16, y: 5 }, { x: 16, y: 20 }, { x: 0, y: 20 }] };
  it('go on the bay of the wall by the street that is nearest, one to a bay', () => {
    const sq = { ...squaresOf({ roads: [road], areas: [house], pois: [poi('a', 2, 9, { amenity: 'cafe' }), poi('b', 14, 9, { amenity: 'pharmacy' }, 'other'), poi('c', 14, 9, {}), poi('off', 90, 60, {})] }, { x0: -20, y0: -50, x1: 220, y1: 200 })[0] };
    const s = signsOf(sq); expect([...s.keys()].every(k => k.startsWith('w:'))).toBe(true); expect([...s.values()].map(p => p.id).sort()).toEqual(['a', 'b', 'c']); expect(new Set(s.keys()).size).toBe(3);
  });
  it('each sort of place has its shop front; temples and the like get no sign', () => {
    expect(shopOf(poi('a', 0, 0, { amenity: 'cafe' }))).toBe(1); expect(shopOf(poi('a', 0, 0, { amenity: 'pharmacy' }, 'other'))).toBe(4); expect(shopOf(poi('a', 0, 0, { shop: 'bakery' }, 'shop'))).toBe(5); expect(shopOf(poi('a', 0, 0, { shop: 'odd' }, 'shop'))).toBe(2); expect(shopOf(poi('a', 0, 0, { amenity: 'restaurant' }))).toBe(0);
    expect(shopOf(poi('a', 0, 0, { historic: 'yes' }, 'landmark'))).toBeNull(); expect(shopOf(poi('a', 0, 0, { amenity: 'parking' }, 'other'))).toBeNull();
  });
  it('houses seen from the air stand in the 3D city like any other, and carry names too', () => {
    const map = { roads: [road], areas: [], houses: [[0, 5, 9, 5, 9, 15, 0, 15]], pois: [poi('a', 4, 18, {})] }, [sq] = squaresOf(map, { x0: -20, y0: -50, x1: 220, y1: 200 });
    expect(sq.buildings.map(b => [b.id, b.kind, b.ring.length])).toEqual([['ov0', 'building', 4]]); expect([...signsOf(sq).keys()][0]).toMatch(/^ov0:/);
  });
});
