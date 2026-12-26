/** Local metric coordinates: metres, +x east, +y south (screen-aligned). */
export type Vec2 = { x: number; y: number };
export type LatLon = { lat: number; lon: number };
export type BBox = { south: number; west: number; north: number; east: number };

export type RoadClass = 'major' | 'minor' | 'alley';
export type Road = { id: string; cls: RoadClass; pts: Vec2[]; widthM: number; roundabout: boolean; name?: string; /** The map marks it as a bridge or flyover. */ bridge?: true; oneway?: true; /** How many lanes the map says it has. */ lanes?: number };

export type AreaKind = 'building' | 'water' | 'park';
/** ring: polygon vertices, not repeating the first point at the end. */
export type Area = { id: string; kind: AreaKind; ring: Vec2[]; /** What the map knows of a building; mostly nothing. */ floors?: number; /** How high it is with its roof (m). */ tallM?: number; roof?: 'flat' | 'gable' | 'hip' | 'mansard'; paint?: string; roofPaint?: string; /** 3D only: cut down to a low wall, where a castle or headquarters stands. */ low?: true };

export type PoiKind = 'shop' | 'food' | 'market' | 'landmark' | 'other';
export type Poi = { id: string; name: string; kind: PoiKind; pos: Vec2; tags: Record<string, string> };

/** A tree the map knows; `kind` when it says so. */
export type MapTree = Vec2 & { kind?: 'palm' | 'needle' };

export type MapData = {
  center: LatLon;
  bounds: { w: number; h: number };
  roads: Road[];
  areas: Area[];
  pois: Poi[];
  /** 3D only: real trees. */
  trees?: MapTree[];
  /** Houses OpenStreetMap doesn't have, from Overture Maps; each x, y, x, y, … As kept and sent: to play, see `solidHouses`. */
  houses?: number[][];
  /** Some of its buildings are from Overture Maps (they must be named). */
  overture?: true;
};
