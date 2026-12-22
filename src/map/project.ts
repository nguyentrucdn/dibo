import type { LatLon, Vec2 } from './types';

const M_PER_DEG_LAT = 110540;
const M_PER_DEG_LON_EQ = 111320;

/** Equirectangular projection around a center; accurate enough for a few km. */
export function makeProjection(center: LatLon) {
  const kx = M_PER_DEG_LON_EQ * Math.cos((center.lat * Math.PI) / 180);
  return {
    toLocal(lat: number, lon: number): Vec2 {
      return { x: (lon - center.lon) * kx, y: -(lat - center.lat) * M_PER_DEG_LAT };
    },
    toLatLon(x: number, y: number): LatLon {
      return { lat: center.lat - y / M_PER_DEG_LAT, lon: center.lon + x / kx };
    },
  };
}
