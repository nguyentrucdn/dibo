import * as THREE from 'three';
import { picture } from './bits';
import { COVERS, GRID, GROUNDS, type Cover, type Ground } from './houses';
import type { CityStyle, Face } from './cityStyle';

// Haze and colour are taken from inside each shape: at the middle of the pixel, which can lie just outside, thin roof edges far away came out as dark specks.
for (const k of ['fog_pars_vertex', 'fog_pars_fragment', 'color_pars_vertex', 'color_pars_fragment'] as const) THREE.ShaderChunk[k] = THREE.ShaderChunk[k].replace(/varying (\w+ v(?:FogDepth|Color))/g, 'centroid varying $1');

/** The times of day a 3D run can have. `sunAt`: where the light comes from. `lit`: windows, lamps and headlights are on. */
export type Hour = 'day' | 'sunset' | 'night';
export const HOURS: Hour[] = ['day', 'sunset', 'night'];
export type Light = { top: string; haze: string; sun: number; sunK: number; sunAt: [number, number, number]; air: number; ground: number; airK: number; disc: string; cloud: number; lit: boolean; far: number };
export const LIGHT: Record<Hour, Light> = {
  day: { top: '#2f86dc', haze: '#cfe6f3', sun: 0xfff0d0, sunK: 2.9, sunAt: [-0.6, 0.95, -0.5], air: 0xdcefff, ground: 0xc2a883, airK: 1.55, disc: '#fffbe8', cloud: 0xffffff, lit: false, far: 540 },
  sunset: { top: '#4b5fae', haze: '#ffc49a', sun: 0xff9c54, sunK: 3.3, sunAt: [-0.9, 0.42, -0.35], air: 0xf3c9d6, ground: 0x8a6458, airK: 1.35, disc: '#fff0c4', cloud: 0xffd3bd, lit: true, far: 520 },
  night: { top: '#070d2a', haze: '#2b3c6b', sun: 0xa9c1ff, sunK: 1.15, sunAt: [0.55, 0.9, -0.4], air: 0x7f95d8, ground: 0x2c2c4a, airK: 1.0, disc: '#f4f7ff', cloud: 0x4a5a8c, lit: true, far: 500 },
};

const PX = 256, CELL = PX / GRID;
const rnd = (() => { let s = 7; return () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 2 ** 32; }; })();
const tile = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };

const speckle = (c: CanvasRenderingContext2D, colors: string[], n: number, w: number, h: number) => { for (let i = 0; i < n; i++) { c.fillStyle = colors[i % colors.length]; c.fillRect(rnd() * PX, rnd() * PX, w, h); } };
/** What the wall is made of, in pale greys (the house's own colour shows through). */
function material(c: CanvasRenderingContext2D, wall: Face['wall']) {
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, PX, PX);
  if (wall === 'brick') { c.fillStyle = 'rgba(255,240,225,0.5)'; for (let y = 0; y < PX; y += 5) { c.fillRect(0, y, PX, 1); for (let x = (y % 10) ? 0 : 6; x < PX; x += 12) c.fillRect(x, y, 1, 5); } speckle(c, ['rgba(40,15,10,0.16)', 'rgba(255,200,170,0.12)'], 420, 11, 4); }
  else if (wall === 'wood') { for (let x = 0; x < PX; x += 7) { c.fillStyle = `rgba(40,22,10,${0.1 + rnd() * 0.14})`; c.fillRect(x, 0, 6, PX); c.fillStyle = 'rgba(25,12,5,0.35)'; c.fillRect(x + 6, 0, 1, PX); } }
  else if (wall === 'stone') { for (let y = 0; y < PX; y += 11) for (let x = (y % 22) ? -10 : 0; x < PX; x += 21) { c.fillStyle = `rgba(70,55,40,${rnd() * 0.16})`; c.fillRect(x, y, 20, 10); c.fillStyle = 'rgba(60,45,35,0.18)'; c.fillRect(x, y + 10, 21, 1); c.fillRect(x + 20, y, 1, 11); } }
  else if (wall === 'tiles') { for (let y = 0; y < PX; y += 8) for (let x = 0; x < PX; x += 8) { c.fillStyle = (x + y) % 16 ? 'rgba(30,80,150,0.20)' : 'rgba(255,255,255,0.4)'; c.beginPath(); c.moveTo(x + 4, y); c.lineTo(x + 8, y + 4); c.lineTo(x + 4, y + 8); c.lineTo(x, y + 4); c.fill(); c.fillStyle = 'rgba(30,60,110,0.12)'; c.fillRect(x, y, 8, 0.7); c.fillRect(x, y, 0.7, 8); } }
  else if (wall === 'timber') { c.fillStyle = 'rgba(84,52,32,0.92)'; for (let y = 0; y < PX; y += CELL) { c.fillRect(0, y, PX, 5); c.fillRect(0, y + 38, PX, 4); for (let x = 0; x < PX; x += CELL) { c.fillRect(x, y, 5, CELL); c.fillRect(x + 14, y, 3, CELL); c.fillRect(x + 48, y, 3, CELL); } } c.lineWidth = 4; c.strokeStyle = 'rgba(84,52,32,0.92)'; for (let y = 0; y < PX; y += CELL) for (let x = 0; x < PX; x += CELL * 2) { c.beginPath(); c.moveTo(x + 4, y + 62); c.lineTo(x + 15, y + 42); c.moveTo(x + CELL * 2 - 2, y + 62); c.lineTo(x + CELL * 2 - 13, y + 42); c.stroke(); } }
  else if (wall === 'earth') { for (let y = 0; y < PX; y += 16) { c.fillStyle = `rgba(90,50,20,${0.05 + rnd() * 0.12})`; c.fillRect(0, y, PX, 15); c.fillStyle = 'rgba(70,40,18,0.28)'; c.fillRect(0, y + 15, PX, 1); } speckle(c, ['rgba(80,45,20,0.18)', 'rgba(255,225,180,0.2)'], 700, 3, 2); }
  else speckle(c, ['rgba(90,70,50,0.05)', 'rgba(255,255,255,0.3)'], 600, 3, 2);
}
/** One front, floor upon floor, and which of its windows are lit. */
function windows(face: Face): { map: THREE.Texture; glow: THREE.Texture } {
  const lit = Array.from({ length: GRID * GRID }, () => rnd()), [wx, wy, ww, wh] = face.win, full = ww >= CELL;
  const cells = (f: (x: number, y: number, i: number) => void) => { for (let i = 0; i < GRID * GRID; i++) f((i % GRID) * CELL, Math.floor(i / GRID) * CELL, i); };
  /** The hole itself, with a round head if it has one. */
  const hole = (c: CanvasRenderingContext2D, x: number, y: number, m: number) => { c.beginPath(); const l = x + wx - m, t = y + wy - m, w = ww + 2 * m, h = wh + 2 * m; if (face.arch) { c.moveTo(l, t + h); c.lineTo(l, t + w / 2); c.arc(l + w / 2, t + w / 2, w / 2, Math.PI, 0); c.lineTo(l + w, t + h); } else c.rect(l, t, w, h); c.fill(); };
  const map = picture(PX, PX, c => {
    material(c, face.wall);
    cells((x, y) => {
      c.fillStyle = face.band ?? 'rgba(60,45,35,0.14)'; c.fillRect(x, y + CELL - (face.band ? 9 : 4), CELL, face.band ? 9 : 4); c.fillStyle = 'rgba(40,30,25,0.18)'; c.fillRect(x, y + CELL - 1, CELL, 1);
      if (!full) { c.fillStyle = face.frame ?? '#efe7d8'; hole(c, x, y, 3); }
      const g = c.createLinearGradient(0, y + wy, 0, y + wy + wh), tone = face.glass; g.addColorStop(0, tone ?? '#a8c6d6'); g.addColorStop(0.45, tone ?? '#5d7b8e'); g.addColorStop(1, tone ?? '#3f5866'); c.fillStyle = g; hole(c, x, y, 0);
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x + wx, y + wy + 2, ww, wh * 0.22);
      c.fillStyle = face.frame ?? '#efe7d8'; const bars = Math.max(1, Math.round(ww / 16)); for (let k = 1; k <= bars; k++) if (full || k < bars || bars === 1) c.fillRect(x + wx + (ww * k) / (bars === 1 ? 2 : bars) - 0.8, y + wy + (face.arch ? 4 : 0), 1.6, wh - (face.arch ? 4 : 0));
      if (!full) c.fillRect(x + wx, y + wy + wh * 0.38, ww, 1.4);
      if (face.shutter) { const w = Math.min(10, wx - 3); for (const l of [x + wx - 3 - w, x + wx + ww + 3]) { c.fillStyle = face.shutter; c.fillRect(l, y + wy - 1, w, wh + 2); c.fillStyle = 'rgba(0,0,0,0.18)'; for (let k = 3; k < wh; k += 4) c.fillRect(l + 1, y + wy + k, w - 2, 1.2); } }
      if (face.balcony) { const l = Math.max(2, wx - 8), w = CELL - 2 * l, t = y + wy + wh - 11; c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x + l, t + 12, w, 4); c.fillStyle = face.balcony; c.fillRect(x + l, t, w, 2); c.fillRect(x + l, t + 10, w, 2); for (let k = 0; k <= w; k += 4) c.fillRect(x + l + k, t, 1.3, 11); }
    });
  });
  const glow = picture(PX, PX, c => {
    c.fillStyle = '#000000'; c.fillRect(0, 0, PX, PX);
    cells((x, y, i) => { if (lit[i] > 0.42) return; c.fillStyle = ['#ffd27a', '#ffb84d', '#fff0c0', '#ffc766'][i % 4]; hole(c, x, y, 0); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x + wx + ww / 2 - 1, y + wy, 2, wh); });
  });
  return { map: tile(map), glow: tile(glow) };
}
/** What covers a roof, pale so the roof's own colour shows; its corner is plain white, for what isn't covered. */
const COVER: Record<Cover, (c: CanvasRenderingContext2D) => void> = {
  tiles: c => { for (let y = 0; y < 128; y += 16) { c.fillStyle = 'rgba(30,15,10,0.36)'; c.fillRect(0, y, 128, 2.5); for (let x = 0; x < 128; x += 8) { c.fillStyle = `rgba(30,15,10,${0.02 + rnd() * 0.13})`; c.fillRect(x, y + 2, 8, 14); c.fillStyle = 'rgba(30,15,10,0.2)'; c.fillRect(x + 6, y, 2, 16); c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(x + 1, y + 4, 2, 10); } } },
  // Curved tiles laid face up and face down in turn: strong ribs running down the roof, patches of moss.
  yinyang: c => { for (let x = 0; x < 128; x += 16) { const g = c.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, 'rgba(20,12,8,0.62)'); g.addColorStop(0.35, 'rgba(20,12,8,0.3)'); g.addColorStop(0.5, 'rgba(255,245,230,0.3)'); g.addColorStop(0.72, 'rgba(255,245,230,0.1)'); g.addColorStop(1, 'rgba(20,12,8,0.55)'); c.fillStyle = g; c.fillRect(x, 0, 16, 128); for (let y = (x / 16) % 2 ? 0 : 4; y < 128; y += 8) { c.fillStyle = `rgba(20,12,8,${0.12 + rnd() * 0.2})`; c.fillRect(x, y, 16, 1.6); } } for (let i = 0; i < 26; i++) { c.fillStyle = i % 3 ? 'rgba(84,110,52,0.26)' : 'rgba(225,215,190,0.22)'; c.beginPath(); c.ellipse(rnd() * 128, rnd() * 128, 3 + rnd() * 9, 2 + rnd() * 5, 0, 0, 7); c.fill(); } },
  // Corrugated sheets.
  tin: c => { for (let x = 0; x < 128; x += 8) { c.fillStyle = 'rgba(15,20,30,0.26)'; c.fillRect(x, 0, 2.5, 128); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x + 4, 0, 1.5, 128); } c.fillStyle = 'rgba(15,20,30,0.2)'; c.fillRect(0, 62, 128, 1.5); for (let i = 0; i < 7; i++) { c.fillStyle = 'rgba(120,60,25,0.12)'; c.fillRect(rnd() * 120, rnd() * 100, 6 + rnd() * 14, 20 + rnd() * 30); } },
  slate: c => { for (let y = 0; y < 128; y += 10.67) for (let x = Math.round(y / 10.67) % 2 ? -8 : 0; x < 128; x += 16) { c.fillStyle = `rgba(15,20,30,${rnd() * 0.24})`; c.fillRect(x, y, 15.3, 9.6); c.fillStyle = 'rgba(10,14,20,0.4)'; c.fillRect(x, y + 9.6, 16, 1.1); } },
};
const coverOf = (k: Cover) => tile(picture(128, 128, c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 128, 128); COVER[k](c); c.fillStyle = '#ffffff'; c.fillRect(0, 122, 6, 6); }));

/** The ground floor facing the street: four of them side by side, one floor high; and what glows in it at night. */
type Front = (c: CanvasRenderingContext2D, x: number, i: number, colors: CityStyle['awnings']) => void;
const H = CELL * 2, G: Record<Ground, [Front, Front]> = {
  // Glass, a door, a sign and a striped awning.
  awning: [(c, x, i, k) => {
    c.fillStyle = '#4c6472'; c.fillRect(x + 5, 48, 34, 62); c.fillStyle = '#7fa3b5'; c.fillRect(x + 5, 48, 34, 20); c.fillStyle = '#5b4133'; c.fillRect(x + 43, 44, 16, 80); c.fillStyle = '#c9a65b'; c.fillRect(x + 46, 84, 3, 5);
    c.fillStyle = k[i]; c.fillRect(x + 2, 8, 60, 13); c.fillStyle = 'rgba(255,255,255,0.85)'; for (let n = 0; n < 6; n++) c.fillRect(x + 12 + n * 7, 12, 4, 5);
    for (let n = 0; n < 6; n++) { c.fillStyle = n % 2 ? '#ffffff' : k[i]; c.fillRect(x + 2 + n * 10, 24, 10, 17); } c.fillStyle = 'rgba(40,30,25,0.35)'; c.fillRect(x, 41, CELL, 5);
  }, (c, x, i, k) => { c.fillStyle = i === 2 ? '#3a2a12' : '#ffcf80'; c.fillRect(x + 5, 48, 34, 62); c.fillStyle = k[i]; c.fillRect(x + 2, 8, 60, 13); }],
  // A big bright signboard over a shop that is open to the street, or shut behind a roller door.
  sign: [(c, x, i, k) => {
    c.fillStyle = k[i]; c.fillRect(x + 1, 6, 62, 30); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + 1, 35, 62, 2);
    c.fillStyle = i % 2 ? '#fff6c8' : '#ffffff'; for (let n = 0; n < 6; n++) c.fillRect(x + 8 + n * 8, 12, 5 + (n % 3), 9); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(x + 14, 26, 36, 3);
    if (i === 3) { c.fillStyle = '#9fabb2'; c.fillRect(x + 4, 42, 56, 82); c.fillStyle = 'rgba(40,50,60,0.35)'; for (let y = 45; y < 124; y += 5) c.fillRect(x + 4, y, 56, 1.5); return; }
    c.fillStyle = '#2f3338'; c.fillRect(x + 4, 42, 56, 82); c.fillStyle = '#4d463d'; c.fillRect(x + 8, 46, 48, 46);
    for (let n = 0; n < 15; n++) { c.fillStyle = ['#e0a23a', '#d8574a', '#7fb0c9', '#e9e2cf', '#7aa35a'][(n + i) % 5]; c.fillRect(x + 9 + (n % 5) * 9.4, 50 + Math.floor(n / 5) * 14, 7, 9); } c.fillStyle = '#a67a4e'; c.fillRect(x + 8, 96, 30, 20); c.fillStyle = '#efe6d4'; c.fillRect(x + 8, 94, 30, 3);
  }, (c, x, i, k) => { c.fillStyle = k[i]; c.fillRect(x + 1, 6, 62, 30); c.fillStyle = '#ffffff'; for (let n = 0; n < 6; n++) c.fillRect(x + 8 + n * 8, 12, 5 + (n % 3), 9); if (i !== 3) { c.fillStyle = '#ffdf9a'; c.fillRect(x + 8, 46, 48, 46); } }],
  // Planks between timber posts, some taken down for the day so that you see silk and lamps inside; a carved board on top.
  wood: [(c, x, i) => {
    c.fillStyle = '#94613c'; c.fillRect(x, 22, CELL, 106); c.fillStyle = '#6b4229'; c.fillRect(x, 22, CELL, 5); c.fillRect(x, 22, 5, 106); c.fillRect(x + CELL - 3, 22, 3, 106);
    for (let n = 6; n < 60; n += 7) { c.fillStyle = `rgba(35,18,8,${0.04 + rnd() * 0.16})`; c.fillRect(x + n, 27, 6, 98); c.fillStyle = 'rgba(25,12,5,0.55)'; c.fillRect(x + n + 6, 27, 1, 98); }
    if (i % 2 === 0) { c.fillStyle = '#4a2f1e'; c.fillRect(x + 11, 34, 42, 90); for (const [n, k] of [[0, '#d8433a'], [1, '#efb13a'], [2, '#3f9a8c'], [3, '#d86a9a']] as const) { c.fillStyle = k; c.fillRect(x + 14 + n * 9.6, 60, 7, 34); } c.fillStyle = '#ffce73'; c.beginPath(); c.ellipse(x + 32, 46, 7, 6, 0, 0, 7); c.fill(); c.fillStyle = '#8a5a38'; c.fillRect(x + 11, 100, 42, 10); }
    else { c.fillStyle = '#5a3a26'; c.fillRect(x + 12, 40, 40, 26); c.fillStyle = '#a8744a'; for (let n = 0; n < 5; n++) c.fillRect(x + 15 + n * 8, 40, 3, 26); }
    if (i === 0) { c.fillStyle = '#8c2f22'; c.fillRect(x + 10, 8, 44, 13); c.fillStyle = '#f0c860'; for (let n = 0; n < 3; n++) c.fillRect(x + 17 + n * 12, 11, 7, 7); }
  }, (c, x, i) => { if (i % 2 === 0) { c.fillStyle = '#c9843a'; c.fillRect(x + 11, 34, 42, 66); c.fillStyle = '#ffe0a0'; c.beginPath(); c.ellipse(x + 32, 46, 9, 8, 0, 0, 7); c.fill(); } }],
  // Somebody's front door and window.
  house: [(c, x, i) => {
    c.fillStyle = 'rgba(70,60,50,0.22)'; c.fillRect(x, 112, CELL, 16); c.fillStyle = '#efe7d8';
    if (i === 1) { c.fillRect(x + 17, 38, 30, 90); c.fillStyle = '#6a4a34'; c.fillRect(x + 20, 41, 24, 87); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x + 23, 46, 18, 30); c.fillRect(x + 23, 82, 18, 36); c.fillStyle = '#d9b25f'; c.fillRect(x + 39, 82, 3, 4); return; }
    c.fillRect(x + 13, 40, 38, 50); c.fillStyle = '#58737f'; c.fillRect(x + 16, 43, 32, 44); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + 16, 43, 32, 12); c.fillStyle = '#efe7d8'; c.fillRect(x + 31, 43, 2, 44); c.fillRect(x + 16, 60, 32, 2); c.fillStyle = 'rgba(60,50,40,0.4)'; c.fillRect(x + 11, 90, 42, 4);
  }, (c, x, i) => { if (i % 3 === 0) { c.fillStyle = '#ffd27a'; c.fillRect(x + 16, 43, 32, 44); } }],
};
const groundOf = (k: Ground, colors: CityStyle['awnings']) => ({
  map: tile(picture(PX, H, c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, PX, H); speckle(c, ['rgba(90,70,50,0.05)'], 200, 3, 2); for (let i = 0; i < GRID; i++) G[k][0](c, i * CELL, i, colors); })),
  glow: tile(picture(PX, H, c => { c.fillStyle = '#000'; c.fillRect(0, 0, PX, H); for (let i = 0; i < GRID; i++) G[k][1](c, i * CELL, i, colors); })),
});
/** The side of a house in a row: plaster, stained by the rain, with a small window here and there. */
const sideWall = () => ({
  map: tile(picture(PX, PX, c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, PX, PX); for (let i = 0; i < 26; i++) { const x = rnd() * PX, g = c.createLinearGradient(0, 0, 0, 60 + rnd() * 120); g.addColorStop(0, 'rgba(70,60,50,0.16)'); g.addColorStop(1, 'rgba(70,60,50,0)'); c.fillStyle = g; c.fillRect(x, 0, 4 + rnd() * 16, PX); } for (let y = CELL - 2; y < PX; y += CELL) { c.fillStyle = 'rgba(60,45,35,0.1)'; c.fillRect(0, y, PX, 2); } for (const [x, y] of [[1, 1], [3, 2]]) { c.fillStyle = '#e9e2d4'; c.fillRect(x * CELL + 20, y * CELL + 18, 22, 22); c.fillStyle = '#5a7280'; c.fillRect(x * CELL + 22, y * CELL + 20, 18, 18); } })),
  glow: tile(picture(8, 8, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 8, 8); })),
});

export type CityLook = { walls: THREE.Material[]; shops: THREE.Material[]; roofs: THREE.Material[]; dispose(): void };
export function cityLook(light: Light, st: CityStyle): CityLook {
  const made: THREE.Texture[] = [];
  const wall = ({ map, glow }: { map: THREE.Texture; glow: THREE.Texture }, k: number) => {
    made.push(map, glow);
    return new THREE.MeshLambertMaterial({ map, vertexColors: true, ...(light.lit ? { emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: k } : {}) });
  };
  const k = light === LIGHT.night ? 1 : 0.55, walls = [...st.faces.map(x => wall(windows(x), k)), wall(sideWall(), k)], shops = GROUNDS.map(g => wall(groundOf(g, st.awnings), k * 1.1));
  const roofs = COVERS.map(x => { const map = coverOf(x); made.push(map); return new THREE.MeshLambertMaterial({ vertexColors: true, map }); });
  return { walls, shops, roofs, dispose() { for (const t of made) t.dispose(); for (const m of [...walls, ...shops, ...roofs]) m.dispose(); } };
}

/** The ground's own picture, where what is blue in it is water: it ripples, glitters and mirrors the sky. `glow`: lamplight on the street. */
export function groundLook(map: THREE.Texture, time: { value: number }, light: Light, glow?: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, ...(glow ? { emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.9 } : {}) });
  const sky = new THREE.Color(light.haze), sun = new THREE.Color(light.sun);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: time, uSky: { value: sky }, uSun: { value: sun } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uTime; uniform vec3 uSky; uniform vec3 uSun;\nfloat wave(vec2 p, float t){ return sin(p.x * 0.9 + t + sin(p.y * 0.6 + t * 0.7) * 1.7) * sin(p.y * 1.1 - t * 0.8 + sin(p.x * 0.5 - t * 0.5) * 1.5); }')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float wet = smoothstep(0.10, 0.22, diffuseColor.b - diffuseColor.r); float spark = 0.0;
        if (wet > 0.0) {
          float r = wave(vAt.xz * 0.35, uTime) * 0.5 + wave(vAt.zx * 0.9 + 3.0, uTime * 1.5) * 0.35; vec3 eye = normalize(cameraPosition - vAt);
          float mirror = pow(1.0 - clamp(eye.y, 0.0, 1.0), 3.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * (0.92 + r * 0.16), uSky, clamp(mirror * 0.75 + r * 0.08, 0.0, 0.8)), wet);
          spark = wet * pow(clamp(wave(vAt.xz * 1.5, uTime * 1.8) * 0.5 + wave(vAt.zx * 2.3 + 7.0, uTime * 2.3) * 0.5, 0.0, 1.0), 5.0);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSun * spark * 1.3;');
  };
  m.customProgramCacheKey = () => `ground${glow ? 1 : 0}`;
  return m;
}

/** The sky: a ball with haze at the horizon, so the ground melts into it; the sun or moon; stars at night. */
export function skyBall(light: Light): THREE.Group {
  const g = new THREE.Group(), geo = new THREE.SphereGeometry(1300, 32, 32), n = geo.attributes.position.count, tone = new Float32Array(n * 3), haze = new THREE.Color(light.haze), top = new THREE.Color(light.top), mix = new THREE.Color();
  for (let i = 0; i < n; i++) mix.copy(haze).lerp(top, Math.min(1, Math.max(0, geo.attributes.position.getY(i) / 1300 - 0.03) * 1.9)).toArray(tone, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  const night = light === LIGHT.night, at = new THREE.Vector3(...light.sunAt).normalize().multiplyScalar(1200), disc = new THREE.Sprite(new THREE.SpriteMaterial({
    fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
    map: picture(256, 256, c => { const h = c.createRadialGradient(128, 128, 0, 128, 128, 128), k = night ? 0.17 : 0.13; h.addColorStop(0, light.disc); h.addColorStop(k, light.disc); h.addColorStop(k + 0.03, night ? 'rgba(180,200,255,0.25)' : 'rgba(255,214,150,0.5)'); h.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = h; c.fillRect(0, 0, 256, 256); if (night) { c.fillStyle = 'rgba(150,165,200,0.5)'; for (const [x, y, r] of [[120, 120, 5], [136, 132, 4], [128, 142, 3]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } } }),
  }));
  disc.position.copy(at); disc.scale.setScalar(night ? 420 : 760); g.add(disc);
  if (night) {
    const p: number[] = []; for (let i = 0; i < 500; i++) { const a = rnd() * 6.283, y = 0.12 + rnd() * 0.85, r = Math.sqrt(1 - y * y); p.push(Math.cos(a) * r * 1250, y * 1250, Math.sin(a) * r * 1250); }
    g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false })));
  }
  g.renderOrder = -1; for (const o of g.children) o.renderOrder = -1;
  return g;
}

/** Hills along the horizon, in two rows paling into the haze; `high`: how high they reach (m), `steep`: 0 for rolling ones, 1 for limestone peaks. They come along with you. */
export function hills(light: Light, high: number, steep: number): THREE.Group {
  const g = new THREE.Group(), N = 180;
  [[1120, 1, 0.24], [900, 0.6, 0.42]].forEach(([r, k, tone], row) => {
    const pos: number[] = [], col: number[] = [], index: number[] = [], foot = new THREE.Color(light.haze), top = foot.clone().lerp(new THREE.Color(light === LIGHT.night ? 0x0c1430 : light.lit ? 0x5a4a6e : 0x4a7566), tone);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, w = (f: number, p: number) => Math.sin(a * f + p + row * 2.3), roll = 0.5 + 0.22 * w(3, 0.4) + 0.16 * w(7, 1.9) + 0.09 * w(13, 4), peak = 1 - Math.abs(w(11, 0.8)) * 0.65 - Math.abs(w(23, 2)) * 0.2, y = high * k * Math.max(0.12, roll * (1 - steep) + peak * roll * 1.6 * steep);
      pos.push(Math.cos(a) * r, -40, Math.sin(a) * r, Math.cos(a) * r, y, Math.sin(a) * r); foot.toArray(col, i * 6); top.toArray(col, i * 6 + 3);
      if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(index);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
  });
  return g;
}
