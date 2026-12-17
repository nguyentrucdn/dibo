import type { BBox } from './types';

export type CityDef = { id: string; name: string; areaName: string; bbox: BBox; dataUrl: string; factsUrl: string };

export const CITIES: CityDef[] = [
  {
    id: 'hanoi-old-quarter',
    name: 'Hanoi',
    areaName: 'the Old Quarter',
    bbox: { south: 21.0255, west: 105.846, north: 21.039, east: 105.857 },
    dataUrl: 'cities/hanoi-old-quarter.json',
    factsUrl: 'cities/hanoi-old-quarter.facts.json',
  },
];

export const getCity = (id: string): CityDef => {
  const c = CITIES.find(c => c.id === id);
  if (!c) throw new Error(`unknown city ${id}`);
  return c;
};
