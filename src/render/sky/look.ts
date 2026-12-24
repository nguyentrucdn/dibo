import * as THREE from 'three';
import { picture } from './bits';
import { GRID } from './cityMesh';
import type { CityStyle, Face } from './cityStyle';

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
/** Rows of tiles, pale so the roof's colour shows; its corner is plain white, for what isn't tiled. */
const roofTiles = () => { const t = picture(64, 64, c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 64); for (let y = 0; y < 64; y += 16) { c.fillStyle = 'rgba(30,15,10,0.34)'; c.fillRect(0, y, 64, 2.5); for (let x = 0; x < 64; x += 8) { c.fillStyle = 'rgba(30,15,10,0.16)'; c.fillRect(x + 6, y, 2, 16); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + 1, y + 4, 2, 10); } } c.fillStyle = '#ffffff'; c.fillRect(0, 60, 4, 4); }); return tile(t); };
/** Shopfronts: glass, a door, a sign and a striped awning. */
function shops(colors: CityStyle['awnings']): { map: THREE.Texture; glow: THREE.Texture } {
  const map = picture(PX, CELL * 2, c => {
    const H = CELL * 2; c.fillStyle = '#efe6d8'; c.fillRect(0, 0, PX, H);
    for (let i = 0; i < GRID; i++) {
      const x = i * CELL;
      c.fillStyle = '#4c6472'; c.fillRect(x + 5, 48, 34, 62); c.fillStyle = '#7fa3b5'; c.fillRect(x + 5, 48, 34, 20); c.fillStyle = '#5b4133'; c.fillRect(x + 43, 44, 16, 80); c.fillStyle = '#c9a65b'; c.fillRect(x + 46, 84, 3, 5);
      c.fillStyle = colors[i]; c.fillRect(x + 2, 8, 60, 13);
      for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? '#ffffff' : colors[i]; c.fillRect(x + 2 + k * 10, 24, 10, 17); }
    }
    c.fillStyle = 'rgba(40,30,25,0.35)'; c.fillRect(0, 41, PX, 5);
  });
  const glow = picture(PX, CELL * 2, c => { c.fillStyle = '#000'; c.fillRect(0, 0, PX, CELL * 2); for (let i = 0; i < GRID; i++) { c.fillStyle = i === 2 ? '#3a2a12' : '#ffcf80'; c.fillRect(i * CELL + 5, 48, 34, 62); c.fillStyle = colors[i]; c.fillRect(i * CELL + 2, 8, 60, 13); } });
  return { map: tile(map), glow: tile(glow) };
}

export type CityLook = { walls: THREE.Material[]; shops: THREE.Material; roofs: THREE.Material; dispose(): void };
export function cityLook(light: Light, st: CityStyle): CityLook {
  const made: THREE.Texture[] = [];
  const wall = ({ map, glow }: { map: THREE.Texture; glow: THREE.Texture }, k: number) => {
    made.push(map, glow);
    return new THREE.MeshLambertMaterial({ map, vertexColors: true, ...(light.lit ? { emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: k } : {}) });
  };
  const k = light === LIGHT.night ? 1 : 0.55, walls = st.faces.map(x => wall(windows(x), k)), shop = wall(shops(st.awnings), k * 1.1), cover = roofTiles(), roofs = new THREE.MeshLambertMaterial({ vertexColors: true, map: cover });
  made.push(cover);
  return { walls, shops: shop, roofs, dispose() { for (const t of made) t.dispose(); for (const m of [...walls, shop, roofs]) m.dispose(); } };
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
