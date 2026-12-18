// Usage: npm run build-city <cityId>
// Fetches OSM data for the city bbox from Overpass and writes public/cities/<id>.json.
import { writeFileSync } from 'node:fs';
import { getCity } from '../src/map/cities';
import { parseOverpass } from '../src/map/parseOverpass';
import { fetchOverpass } from '../src/map/places';

const city = getCity(process.argv[2] ?? '');
const json0 = await fetchOverpass(city.bbox, { log: console.log, headers: { 'User-Agent': 'dibo-city-builder' } });
const map = parseOverpass(json0, city.bbox);
const round = (v: number) => Math.round(v * 10) / 10;
const json = JSON.stringify(map, (k, v) => (typeof v === 'number' && k !== 'lat' && k !== 'lon' ? round(v) : v));
writeFileSync(`public/${city.dataUrl}`, json);
const count = (k: string) => map.areas.filter(a => a.kind === k).length;
console.log(`roads=${map.roads.length} buildings=${count('building')} water=${count('water')} parks=${count('park')} pois=${map.pois.length} bytes=${json.length}`);
