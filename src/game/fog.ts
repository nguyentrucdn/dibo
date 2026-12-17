import type { MapData, Vec2 } from '../map/types';

export type FogSample = { key: string; p: Vec2; revealed: boolean };
export type Fog = { samples: FogSample[]; byKey: Map<string, FogSample>; grid: Map<string, FogSample[]>; cellM: number; revealedCount: number };

const SAMPLE_M = 10;
const CELL_M = 40;
const cellKey = (x: number, y: number) => `${x},${y}`;

/** Points every ≤ 10 m along each road, keyed "roadId:i". */
function sampleRoads(map: MapData): { key: string; p: Vec2 }[] {
  const out: { key: string; p: Vec2 }[] = [];
  for (const r of map.roads) {
    let i = 0;
    out.push({ key: `${r.id}:${i++}`, p: r.pts[0] });
    let carry = 0; // distance since last sample
    for (let s = 0; s + 1 < r.pts.length; s++) {
      const a = r.pts[s], b = r.pts[s + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let d = SAMPLE_M - carry;
      while (d <= len) {
        const t = d / len;
        out.push({ key: `${r.id}:${i++}`, p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } });
        d += SAMPLE_M;
      }
      carry = len - (d - SAMPLE_M);
    }
    if (carry > 0.5) out.push({ key: `${r.id}:${i++}`, p: r.pts[r.pts.length - 1] });
  }
  return out;
}

export function createFog(map: MapData, revealed: string[] = []): Fog {
  const fog: Fog = { samples: [], byKey: new Map(), grid: new Map(), cellM: CELL_M, revealedCount: 0 };
  for (const { key, p } of sampleRoads(map)) {
    const s: FogSample = { key, p, revealed: false };
    fog.samples.push(s);
    fog.byKey.set(key, s);
    const ck = cellKey(Math.floor(p.x / CELL_M), Math.floor(p.y / CELL_M));
    (fog.grid.get(ck) ?? fog.grid.set(ck, []).get(ck)!).push(s);
  }
  for (const k of revealed) {
    const s = fog.byKey.get(k);
    if (s && !s.revealed) { s.revealed = true; fog.revealedCount++; }
  }
  return fog;
}

export function revealAround(fog: Fog, p: Vec2, radiusM = 40): number {
  let n = 0;
  const r = Math.ceil(radiusM / fog.cellM);
  const cx = Math.floor(p.x / fog.cellM), cy = Math.floor(p.y / fog.cellM);
  for (let x = cx - r; x <= cx + r; x++)
    for (let y = cy - r; y <= cy + r; y++)
      for (const s of fog.grid.get(cellKey(x, y)) ?? [])
        if (!s.revealed && Math.hypot(s.p.x - p.x, s.p.y - p.y) <= radiusM) { s.revealed = true; n++; }
  fog.revealedCount += n;
  return n;
}

export const fogSamples = (fog: Fog): readonly FogSample[] => fog.samples;
export const revealedKeys = (fog: Fog): string[] => fog.samples.filter(s => s.revealed).map(s => s.key);
/** 0–100, one decimal: a single run in a big district is often well under 1%. */
export const percentRevealed = (fog: Fog): number =>
  fog.samples.length === 0 ? 0 : Math.floor((fog.revealedCount / fog.samples.length) * 1000) / 10;
