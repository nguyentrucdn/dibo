// Usage: npm run build-city <cityId>
// Fetches OSM data for the city bbox from Overpass and writes public/cities/<id>.json.
import { writeFileSync } from 'node:fs';
import { getCity } from '../src/map/cities';
import { parseOverpass } from '../src/map/parseOverpass';

const city = getCity(process.argv[2] ?? '');
const { south, west, north, east } = city.bbox;
const b = `${south},${west},${north},${east}`;
const query = `[out:json][timeout:90];
(
  way[highway](${b});
  way[building](${b});
  way[natural=water](${b}); way[leisure~"^(park|garden)$"](${b});
  relation[type=multipolygon][natural=water](${b}); relation[type=multipolygon][leisure=park](${b});
  nwr[name][~"^(shop|amenity|tourism|historic)$"~"."](${b});
);
(._;>;);
out body;`;

async function fetchOverpass(): Promise<unknown> {
  for (let attempt = 0, wait = 5; ; attempt++, wait *= 2) {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'dibo-city-builder' },
      body: 'data=' + encodeURIComponent(query),
    });
    if (res.ok) return res.json();
    if (attempt >= 5 || ![429, 502, 503, 504].includes(res.status)) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
    console.log(`Overpass ${res.status}, retrying in ${wait}s`);
    await new Promise(r => setTimeout(r, wait * 1000));
  }
}
const map = parseOverpass(await fetchOverpass(), city.bbox);
const round = (v: number) => Math.round(v * 10) / 10;
const json = JSON.stringify(map, (k, v) => (typeof v === 'number' && k !== 'lat' && k !== 'lon' ? round(v) : v));
writeFileSync(`public/${city.dataUrl}`, json);
const count = (k: string) => map.areas.filter(a => a.kind === k).length;
console.log(`roads=${map.roads.length} buildings=${count('building')} water=${count('water')} parks=${count('park')} pois=${map.pois.length} bytes=${json.length}`);
