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
  {
    id: 'amsterdam-canal-ring',
    name: 'Amsterdam',
    areaName: 'the Canal Ring',
    bbox: { south: 52.364, west: 4.88, north: 52.377, east: 4.899 },
    dataUrl: 'cities/amsterdam-canal-ring.json',
    factsUrl: 'cities/amsterdam-canal-ring.facts.json',
  },
  {
    id: 'lisbon-baixa-alfama',
    name: 'Lisbon',
    areaName: 'Baixa & Alfama',
    bbox: { south: 38.706, west: -9.143, north: 38.717, east: -9.128 },
    dataUrl: 'cities/lisbon-baixa-alfama.json',
    factsUrl: 'cities/lisbon-baixa-alfama.facts.json',
  },
];

export const getCity = (id: string): CityDef => {
  const c = CITIES.find(c => c.id === id);
  if (!c) throw new Error(`unknown city ${id}`);
  return c;
};
