// Usage: npm run add-houses <cityId>...   (needs the duckdb command: https://duckdb.org)
// Real houses that OpenStreetMap doesn't have, seen from the air by Google and Microsoft, from Overture Maps.
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { getCity } from '../src/map/cities';
import { fitHouses } from '../src/map/fitHouses';
import { makeProjection } from '../src/map/project';
import { AREA_CLIP_MARGIN_M } from '../src/map/parseOverpass';
import type { MapData, Vec2 } from '../src/map/types';

const RELEASE = '2026-12-16.0', run = promisify(execFile), json = async (url: string) => (await fetch(url)).json();
// The world's buildings come in some 500 files: the catalogue says which part of it each one covers.
const { extent, links } = await json(`https://stac.overturemaps.org/${RELEASE}/buildings/building/collection.json`) as { extent: { spatial: { bbox: number[][] } }; links: { rel: string; href: string }[] };
const parts = links.filter(l => l.rel === 'item').map((l, i) => ({ href: l.href, box: extent.spatial.bbox[i + 1] }));
await Promise.all(process.argv.slice(2).map(async id => {
  const city = getCity(id), file = `public/${city.dataUrl}`, map = JSON.parse(readFileSync(file, 'utf8')) as MapData, p = makeProjection(map.center), x = map.bounds.w / 2 + AREA_CLIP_MARGIN_M, y = map.bounds.h / 2 + AREA_CLIP_MARGIN_M, nw = p.toLatLon(-x, -y), se = p.toLatLon(x, y);
  const files = await Promise.all(parts.filter(({ box: [w, s, e, n] }) => w < se.lon && e > nw.lon && s < nw.lat && n > se.lat).map(async f => `'${Object.values((await json(f.href)).assets as Record<string, { href: string }>).map(a => a.href).find(h => h.startsWith('https') && h.includes('amazonaws'))}'`));
  const sql = `install httpfs; load httpfs; install spatial; load spatial;
    select ST_AsGeoJSON(geometry) as g from read_parquet([${files.join()}])
    where bbox.xmin > ${nw.lon} and bbox.xmax < ${se.lon} and bbox.ymin > ${se.lat} and bbox.ymax < ${nw.lat} and sources[1].dataset <> 'OpenStreetMap' order by id;`;
  const { stdout } = await run('duckdb', ['-json', '-c', sql], { maxBuffer: 1 << 28 });
  const rows = JSON.parse(stdout.slice(stdout.lastIndexOf('[{"g"'))) as { g: string | { type: string; coordinates: number[][][] | number[][][][] } }[];
  const rings = rows.flatMap(({ g }): Vec2[][] => { const s = typeof g === 'string' ? JSON.parse(g) : g; return (s.type === 'Polygon' ? [s.coordinates[0]] : s.coordinates.map((c: number[][][]) => c[0])).map((r: number[][]) => r.slice(0, -1).map(([lon, lat]) => p.toLocal(lat, lon))); });
  const houses = fitHouses(map, rings); map.houses = houses; writeFileSync(file, JSON.stringify(map));
  console.log(`${id}: ${rings.length} outlines, ${houses.length} kept`);
}));
