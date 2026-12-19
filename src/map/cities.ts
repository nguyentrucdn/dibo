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
  {
    id: 'hoi-an-ancient-town',
    name: 'Hội An',
    areaName: 'the Ancient Town',
    bbox: { south: 15.871, west: 108.32, north: 15.884, east: 108.336 },
    dataUrl: 'cities/hoi-an-ancient-town.json',
    factsUrl: 'cities/hoi-an-ancient-town.facts.json',
  },
  {
    id: 'saigon-district-1',
    name: 'Ho Chi Minh City',
    areaName: 'District 1',
    bbox: { south: 10.768, west: 106.694, north: 10.781, east: 106.707 },
    dataUrl: 'cities/saigon-district-1.json',
    factsUrl: 'cities/saigon-district-1.facts.json',
  },
  {
    id: 'ha-giang-town',
    name: 'Hà Giang',
    areaName: 'the town centre',
    bbox: { south: 22.816, west: 104.975, north: 22.83, east: 104.99 },
    dataUrl: 'cities/ha-giang-town.json',
    factsUrl: 'cities/ha-giang-town.facts.json',
  },
  {
    id: 'da-lat-centre',
    name: 'Đà Lạt',
    areaName: 'Xuân Hương Lake',
    bbox: { south: 11.935, west: 108.429, north: 11.948, east: 108.444 },
    dataUrl: 'cities/da-lat-centre.json',
    factsUrl: 'cities/da-lat-centre.facts.json',
  },
  {
    id: 'can-tho-ninh-kieu',
    name: 'Cần Thơ',
    areaName: 'Ninh Kiều',
    bbox: { south: 10.028, west: 105.779, north: 10.04, east: 105.792 },
    dataUrl: 'cities/can-tho-ninh-kieu.json',
    factsUrl: 'cities/can-tho-ninh-kieu.facts.json',
  },
];

export const getCity = (id: string): CityDef => {
  const c = CITIES.find(c => c.id === id);
  if (!c) throw new Error(`unknown city ${id}`);
  return c;
};
