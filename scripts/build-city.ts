// Usage: npm run build-city <cityId> [looks]
// `looks`: keep the streets, houses and places of the map there is, and only renew what the 3D city adds (heights, lanes, trees).
// Fetches OSM data for the city bbox from Overpass and writes public/cities/<id>.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { getCity } from '../src/map/cities';
import { enrich } from '../src/map/enrich';
import { fitStreets } from '../src/map/fitStreets';
import { parseOverpass } from '../src/map/parseOverpass';
import { fetchOverpass } from '../src/map/places';

const city = getCity(process.argv[2] ?? '');
const json0 = await fetchOverpass(city.bbox, { log: console.log, headers: { 'User-Agent': 'dibo-city-builder' } });
const fresh = parseOverpass(json0, city.bbox), map = process.argv[3] === 'looks' ? enrich(JSON.parse(readFileSync(`public/${city.dataUrl}`, 'utf8')), fresh) : fitStreets(fresh);
const round = (v: number) => Math.round(v * 10) / 10;
const json = JSON.stringify(map, (k, v) => (typeof v === 'number' && k !== 'lat' && k !== 'lon' ? round(v) : v));
writeFileSync(`public/${city.dataUrl}`, json);
const count = (k: string) => map.areas.filter(a => a.kind === k).length;
console.log(`roads=${map.roads.length} buildings=${count('building')} water=${count('water')} parks=${count('park')} pois=${map.pois.length} heights=${map.areas.filter(a => a.tallM || a.floors).length} lanes=${map.roads.filter(r => r.lanes).length} trees=${map.trees?.length ?? 0} bytes=${json.length}`);
