import * as THREE from 'three';
import { LIE, box, melt, rod, tint } from '../shapes';

/** The castle you defend, `R` metres from its middle to its corners' reach: walls with teeth, four red-roofed towers, a gate to the south (+z), a keep. */
export function castleShape(R: number): THREE.BufferGeometry {
  const h = R * 0.72, wall = Math.max(2.2, R * 0.09), high = Math.max(6, R * 0.24), STONE = 0xb7b2a6, PALE = 0xcfcabd, DARK = 0x857f73, RED = 0xc93a30, gate = Math.max(4, R * 0.24), parts: THREE.BufferGeometry[] = [];
  const cone = (c: number, r: number, l: number, p = {}, n = 24) => tint(new THREE.ConeGeometry(r, l, n), c, p);
  parts.push(box(0x8fb35e, 2 * h, 0.3, 2 * h, { y: 0.18 }), box(0xcdbb93, gate, 0.32, h, { y: 0.2, z: h / 2 }));
  const along = (x: number, z: number, l: number, turn: boolean) => {
    parts.push(box(STONE, turn ? wall : l, high, turn ? l : wall, { x, y: high / 2, z }), box(DARK, turn ? wall + 0.3 : l, 0.7, turn ? l : wall + 0.3, { x, y: 0.35, z }), box(PALE, turn ? wall + 0.5 : l, 0.45, turn ? l : wall + 0.5, { x, y: high, z }));
    const n = Math.max(2, Math.round(l / 2.2)); for (let i = 0; i < n; i++) { const o = -l / 2 + (i + 0.5) * (l / n); for (const s of [-1, 1]) parts.push(box(PALE, turn ? 0.6 : 1.1, 1.1, turn ? 1.1 : 0.6, { x: x + (turn ? (s * wall) / 2 : o), y: high + 0.7, z: z + (turn ? o : (s * wall) / 2) })); }
  };
  along(0, -h, 2 * h, false); along(-h, 0, 2 * h, true); along(h, 0, 2 * h, true); const side = h - gate / 2; for (const s of [-1, 1]) along(s * (gate / 2 + side / 2), h, side, false);
  // The gate: an arch with a shut door, under a little roof of its own.
  parts.push(box(PALE, gate + 1.6, 2, wall + 1.2, { y: high + 0.6, z: h }), box(0x6b4630, gate, high * 0.95, 0.5, { y: high * 0.47, z: h + 0.2 }), ...[-0.3, 0, 0.3].map(k => box(0x3a2a20, 0.16, high * 0.95, 0.1, { x: gate * k, y: high * 0.47, z: h + 0.5 })), ...[0.3, 0.7].map(k => box(0x3a2a20, gate, 0.25, 0.1, { y: high * k, z: h + 0.5 })));
  const t = Math.max(3, R * 0.2), tall = high * 1.75;
  for (const x of [-h, h]) for (const z of [-h, h]) parts.push(rod(STONE, t * 0.92, t, tall, { x, y: tall / 2, z }, 28), rod(PALE, t * 1.14, t * 1.05, 1.2, { x, y: tall, z }, 28), cone(RED, t * 1.3, tall * 0.62, { x, y: tall + 0.6 + tall * 0.31, z }), rod(DARK, 0.08, 0.08, 2, { x, y: tall * 1.62 + 1.2, z }, 6), box(0xffd54f, 1.5, 0.8, 0.06, { x: x + 0.8, y: tall * 1.62 + 1.9, z }), ...[0, 1, 2, 3].map(i => box(0x2b2620, 0.4, 1.6, 0.4, { x: x + Math.cos(i * LIE + 0.78) * t * 0.9, y: tall * 0.62, z: z + Math.sin(i * LIE + 0.78) * t * 0.9, ry: -i * LIE - 0.78 })));
  const k = R * 0.27, keep = high * 2.2;
  parts.push(box(PALE, 2 * k, keep, 2 * k, { y: keep / 2 }), box(STONE, 2 * k + 1, 1, 2 * k + 1, { y: keep }), tint(new THREE.ConeGeometry(k * 1.75, keep * 0.55, 4).rotateY(Math.PI / 4), 0x2b74c9, { y: keep + 0.5 + keep * 0.275 }), rod(0x3e2723, 0.12, 0.16, keep * 0.35, { y: keep * 1.7 }, 8), ...[-1, 0, 1].flatMap(i => [0.35, 0.68].flatMap(y => [[i * k * 0.6, k], [i * k * 0.6, -k]].map(([x, z]) => box(0x2b2620, 0.9, 1.9, 0.12, { x, y: keep * y, z: z * 1.005 })))), ...[-1, 0, 1].flatMap(i => [0.35, 0.68].flatMap(y => [k, -k].map(x => box(0x2b2620, 0.12, 1.9, 0.9, { x: x * 1.005, y: keep * y, z: i * k * 0.6 })))));
  return melt(parts, true);
}
/** Where its flag flies. */
export const flagAt = (R: number): number => { const keep = Math.max(6, R * 0.24) * 2.2; return keep * 1.85; };
