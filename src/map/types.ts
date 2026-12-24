/** Local metric coordinates: metres, +x east, +y south (screen-aligned). */
export type Vec2 = { x: number; y: number };
export type LatLon = { lat: number; lon: number };
export type BBox = { south: number; west: number; north: number; east: number };

export type RoadClass = 'major' | 'minor' | 'alley';
export type Road = { id: string; cls: RoadClass; pts: Vec2[]; widthM: number; roundabout: boolean; name?: string };

export type AreaKind = 'building' | 'water' | 'park';
/** ring: polygon vertices, not repeating the first point at the end. */
export type Area = { id: string; kind: AreaKind; ring: Vec2[]; /** What the map knows of a building; mostly nothing. */ floors?: number; roof?: 'flat' | 'gable' | 'hip' | 'mansard'; paint?: string; roofPaint?: string };

export type PoiKind = 'shop' | 'food' | 'market' | 'landmark' | 'other';
export type Poi = { id: string; name: string; kind: PoiKind; pos: Vec2; tags: Record<string, string> };

export type MapData = {
  center: LatLon;
  bounds: { w: number; h: number };
  roads: Road[];
  areas: Area[];
  pois: Poi[];
};
