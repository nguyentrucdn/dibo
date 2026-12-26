import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import type { TileHouse } from './overture';

/** Overture Maps publishes a new map of the world each month and drops the old ones, so its catalogue is asked for the latest. */
const CATALOGUE = 'https://stac.overturemaps.org/catalog.json', tilesOf = (release: string) => `https://tiles.overturemaps.org/${release}/buildings.pmtiles`;
/** A request that hangs is given up after this long. */
const GIVE_UP_MS = 25_000;

let world: Promise<PMTiles> | null = null;
async function open(): Promise<PMTiles> {
  const res = await fetch(CATALOGUE, { signal: AbortSignal.timeout(GIVE_UP_MS) }), { latest } = await res.json() as { latest?: string };
  if (!latest) throw new Error('No Overture release');
  return new PMTiles(tilesOf(latest));
}

/** The houses in one piece of a tile file, in degrees, without those OpenStreetMap has too (the map holds them already). */
export function housesIn(data: ArrayBuffer, z: number, x: number, y: number): TileHouse[] {
  const layer = new VectorTile(new PbfReader(new Uint8Array(data))).layers.building, out: TileHouse[] = [];
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const f = layer.feature(i), p = f.properties;
    if (p['@geometry_source'] === 'OpenStreetMap') continue;
    const g = f.toGeoJSON(x, y, z).geometry, id = String(p.id ?? `${x},${y},${i}`);
    const rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(c => c[0]) : [];
    rings.forEach((r, k) => out.push({ id: k ? `${id}#${k}` : id, ring: r.slice(0, -1) }));
  }
  return out;
}

export async function fetchTile(z: number, x: number, y: number): Promise<TileHouse[]> {
  world ??= open().catch(e => { world = null; throw e; });
  const tile = await (await world).getZxy(z, x, y, AbortSignal.timeout(GIVE_UP_MS));
  return tile ? housesIn(tile.data, z, x, y) : [];
}
