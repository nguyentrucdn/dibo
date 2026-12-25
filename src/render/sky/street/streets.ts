import * as THREE from 'three';
import type { MapData, Vec2 } from '../../../map/types';
import { picture } from '../bits';

/** A strip `w` wide along a line, `y` up, with round ends so that streets join. */
function strip(pts: Vec2[], w: number, y: number, pos: number[]) {
  const tri = (...p: [number, number][]) => { for (const [x, z] of p) pos.push(x, y, z); };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], m = Math.hypot(b.x - a.x, b.y - a.y); if (m < 0.01) continue;
    const nx = (-(b.y - a.y) / m) * (w / 2), ny = ((b.x - a.x) / m) * (w / 2);
    tri([a.x + nx, a.y + ny], [b.x + nx, b.y + ny], [b.x - nx, b.y - ny]); tri([a.x + nx, a.y + ny], [b.x - nx, b.y - ny], [a.x - nx, a.y - ny]);
  }
  for (const p of pts) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, b = ((k + 1) / 16) * Math.PI * 2; tri([p.x, p.y], [p.x + (Math.cos(b) * w) / 2, p.y + (Math.sin(b) * w) / 2], [p.x + (Math.cos(a) * w) / 2, p.y + (Math.sin(a) * w) / 2]); }
}
const R = Math.random, tiled = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t; };
/** Asphalt, 9 m of it: grain, repairs, cracks and stains. */
const asphalt = () => tiled(picture(1024, 1024, c => {
  c.fillStyle = '#6a6b6d'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26; i++) { const x = R() * 1024, y = R() * 1024, r = 60 + R() * 170; for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); g.addColorStop(0, i % 2 ? 'rgba(30,30,34,0.13)' : 'rgba(170,165,155,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } }
  for (let i = 0; i < 52000; i++) { const v = R(); c.fillStyle = v < 0.5 ? `rgba(25,25,28,${0.1 + R() * 0.25})` : `rgba(205,200,190,${0.05 + R() * 0.2})`; c.fillRect(R() * 1024, R() * 1024, 1 + R() * 2.2, 1 + R() * 2.2); }
  for (const [x, y, w, h] of [[120, 640, 250, 130], [700, 150, 120, 260]]) { c.fillStyle = 'rgba(38,38,42,0.42)'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(20,20,22,0.5)'; c.lineWidth = 3; c.strokeRect(x, y, w, h); }
  c.lineWidth = 1.6; c.strokeStyle = 'rgba(22,22,24,0.65)'; for (let k = 0; k < 7; k++) { let x = 100 + R() * 800, y = 100 + R() * 800; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 14; i++) c.lineTo((x += (R() - 0.4) * 34), (y += (R() - 0.5) * 40)); c.stroke(); }
}));
/** Pavement, 3 m of it: worn paving stones in two tones. */
const paving = () => tiled(picture(1024, 1024, c => {
  c.fillStyle = '#8f887c'; c.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 168 + R() * 26, red = (x + y) % 4 === 0; c.fillStyle = red ? `rgb(${v},${v * 0.8},${v * 0.7})` : `rgb(${v},${v * 0.97},${v * 0.9})`; c.fillRect(x * 128 + 3, y * 128 + 3, 122, 122); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x * 128 + 3, y * 128 + 3, 122, 3); }
  for (let i = 0; i < 16000; i++) { c.fillStyle = `rgba(60,50,40,${R() * 0.16})`; c.fillRect(R() * 1024, R() * 1024, 2, 2); }
  for (let i = 0; i < 14; i++) { const x = R() * 1024, y = R() * 1024, r = 30 + R() * 80, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(50,42,34,0.2)'); g.addColorStop(1, 'rgba(50,42,34,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
}));
let layers: { mat: THREE.Material; size: number }[] | null = null;
const LAYERS = () => (layers ??= [[paving(), 3, 0xffffff], [null, 1, 0xc9c4b8], [asphalt(), 9, 0xffffff], [null, 1, 0xe9e6da]].map(([map, size, color], k) => ({ size: size as number, mat: new THREE.MeshStandardMaterial({ map: map as THREE.Texture | null, bumpMap: map as THREE.Texture | null, bumpScale: k ? 1.6 : 2.4, color: color as number, roughness: 0.93, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -k - 1, polygonOffsetUnits: -(k + 1) * 2 }) })));
/** Paved sidewalks, kerbs, asphalt and worn paint. */
export function streets(roads: MapData['roads'], decks: { a: Vec2; b: Vec2; half: number; alley: boolean }[] = []): THREE.Group {
  const g = new THREE.Group(), out: number[][] = [[], [], [], []];
  const bar = (p: Vec2, q: Vec2, w: number) => { const m = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = (-(q.y - p.y) / m) * w / 2, ny = ((q.x - p.x) / m) * w / 2, Y = 0.13; out[3].push(p.x + nx, Y, p.y + ny, q.x + nx, Y, q.y + ny, q.x - nx, Y, q.y - ny, p.x + nx, Y, p.y + ny, q.x - nx, Y, q.y - ny, p.x - nx, Y, p.y - ny); };
  // A bridge has a plain concrete walkway instead of tiles.
  for (const d of decks) if (!d.alley) strip([d.a, d.b], d.half * 2 + 4.2, 0.07, out[1]);
  for (const r of roads) {
    const wide = r.cls !== 'alley'; if (wide) { strip(r.pts, r.widthM + 4.6, 0.05, out[0]); strip(r.pts, r.widthM + 0.5, 0.08, out[1]); }
    strip(r.pts, r.widthM, 0.1, out[2]);
    if (!wide || r.widthM < 6) continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1], m = Math.hypot(b.x - a.x, b.y - a.y), u = { x: (b.x - a.x) / m, y: (b.y - a.y) / m }, at = (k: number, s = 0) => ({ x: a.x + u.x * k - u.y * s, y: a.y + u.y * k + u.x * s });
      // Dashes between lanes; a solid line down the middle of a wide road with traffic both ways.
      const lanes = r.widthM < 9 ? 2 : r.lanes && r.lanes > 1 ? r.lanes : Math.max(2, Math.round(r.widthM / 3.5));
      for (let n = 1; n < lanes; n++) { const s = (n / lanes - 0.5) * r.widthM; if (!r.oneway && lanes > 3 && n * 2 === lanes) { if (m > 16) for (const o of [-0.14, 0.14]) bar(at(6, o), at(m - 6, o), 0.1); } else for (let k = 6; k + 3 < m - 6; k += 7.5) bar(at(k, s), at(k + 3, s), 0.13); }
      for (const s of [-1, 1]) if (m > 16) bar(at(7, s * (r.widthM / 2 - 0.35)), at(m - 7, s * (r.widthM / 2 - 0.35)), 0.09);
      // A crossing before a long street's corner.
      if (m > 60 && r.widthM >= 7) for (let s = -r.widthM / 2 + 0.7; s < r.widthM / 2 - 0.4; s += 1) bar(at(8.5, s), at(11.5, s), 0.5);
    }
  }
  out.forEach((pos, i) => {
    if (!pos.length) return;
    const { mat, size } = LAYERS()[i], geo = new THREE.BufferGeometry(), up = new Float32Array(pos.length), uv = new Float32Array((pos.length / 3) * 2);
    for (let k = 0; k < pos.length / 3; k++) { up[k * 3 + 1] = 1; uv[k * 2] = pos[k * 3] / size; uv[k * 2 + 1] = pos[k * 3 + 2] / size; }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(up, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = i; g.add(m);
  });
  return g;
}

