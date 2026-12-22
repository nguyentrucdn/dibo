import { cellKey, cellOf, chunkGrid, preloadKeys, type ChunkGrid, type ChunkPart } from './chunks';
import { forgetCaches } from './mapCaches';
import { createSpatialIndex, indexArea, indexRoad, type SpatialIndex } from './spatial';
import type { MapData } from './types';

/**
 * The endless map of one run: a copy of the preloaded map that grows a square at a time. The preload itself is
 * shared by every run of the city and is never changed, so the next run starts from it again.
 */
export type World = { map: MapData; index: SpatialIndex; grid: ChunkGrid; loaded: Set<string> };

export function createWorld(base: MapData): World {
  const map: MapData = { ...base, roads: [...base.roads], areas: [...base.areas], pois: [...base.pois] };
  const index = createSpatialIndex(map), grid = chunkGrid(map), loaded = new Set(preloadKeys(grid));
  index.extent = p => { const c = cellOf(grid, p); return loaded.has(cellKey(c.cx, c.cy)); };
  return { map, index, grid, loaded };
}

/** A square has arrived: it joins the map, the wall moves past it, and everything worked out from the map is redone. */
export function addChunk(world: World, key: string, part: ChunkPart): void {
  const { map, index } = world;
  map.roads.push(...part.roads);
  map.areas.push(...part.areas);
  map.pois.push(...part.pois);
  for (const r of part.roads) indexRoad(index, r);
  for (const a of part.areas) indexArea(index, a);
  world.loaded.add(key);
  forgetCaches(map);
  forgetCaches(index);
}
