import * as THREE from 'three';
import { picture } from '../bits';
import { LIE, melt, rod, tint } from '../shapes';

/** What a delivery meets at street level: stops, ducks, a giant cat, speech. Everything faces +x. Metres. */
const orb = (c: number, r: number, p = {}, s: [number, number, number] = [1, 1, 1]) => tint(new THREE.SphereGeometry(r, 20, 14).scale(...s), c, p);
const cone = (c: number, r: number, h: number, p = {}, n = 14) => tint(new THREE.ConeGeometry(r, h, n), c, p);

/** A duck, bigger than life so that you see it in time. */
export const duckShape = () => melt([
  orb(0xfff176, 0.55, { y: 0.62 }, [1.3, 0.85, 0.95]), orb(0xfff176, 0.34, { x: 0.62, y: 1.24 }), cone(0xfff176, 0.26, 0.6, { x: -0.78, y: 0.86, rz: 1.05 }), tint(new THREE.SphereGeometry(0.2, 14, 10).scale(1.3, 0.4, 0.9), 0xff8f00, { x: 1, y: 1.16 }),
  ...[-1, 1].flatMap(z => [orb(0x17191b, 0.05, { x: 0.86, y: 1.36, z: z * 0.18 }), orb(0xfdd835, 0.4, { x: -0.05, y: 0.7, z: z * 0.46 }, [1.15, 0.6, 0.3]), rod(0xff8f00, 0.045, 0.045, 0.3, { x: 0.05, y: 0.16, z: z * 0.2 }, 8), tint(new THREE.SphereGeometry(0.17, 10, 8).scale(1.4, 0.2, 1), 0xff8f00, { x: 0.14, y: 0.03, z: z * 0.2 })]),
], true);
/** A sleeping cat with a body 1 m round: it is drawn as big as the rules say. */
export const catShape = () => {
  const FUR = 0xffa45c, DARK = 0xd97a34, PALE = 0xffe3c4;
  return melt([
    orb(FUR, 1, { y: 0.5 }, [1, 0.62, 0.86]), orb(PALE, 0.6, { x: 0.28, y: 0.28, z: 0.3 }, [1, 0.5, 0.9]), orb(FUR, 0.46, { x: 0.82, y: 0.42, z: 0.34 }, [1, 0.86, 1]), orb(PALE, 0.2, { x: 1.18, y: 0.32, z: 0.42 }, [0.8, 0.7, 1.1]), orb(0xe57373, 0.055, { x: 1.33, y: 0.4, z: 0.45 }),
    ...[-1, 1].flatMap(s => [cone(DARK, 0.17, 0.32, { x: 0.76, y: 0.86, z: 0.34 + s * 0.24, rx: s * 0.25 }, 4), tint(new THREE.TorusGeometry(0.085, 0.018, 6, 14, Math.PI), 0x4e2a12, { x: 1.2, y: 0.52, z: 0.4 + s * 0.17, ry: LIE, rx: Math.PI }), ...[0, 1].map(i => rod(0xfff8ee, 0.007, 0.007, 0.5, { x: 1.2, y: 0.32 + i * 0.05, z: 0.42 + s * 0.36, rx: LIE + s * (0.1 + i * 0.12) }, 4))]),
    ...[-0.68, -0.42, -0.14, 0.14, 0.4].map(x => tint(new THREE.TorusGeometry(Math.sqrt(1 - x * x), 0.045, 8, 30, Math.PI * 0.62).rotateZ(Math.PI * 0.19).rotateY(LIE).scale(1, 0.62, 0.86), DARK, { x, y: 0.5 })),
    ...Array.from({ length: 9 }, (_, i) => { const a = 2.6 + i * 0.24; return orb(i % 3 === 2 ? DARK : FUR, 0.17 - i * 0.006, { x: Math.cos(a) * 1.02, y: 0.17, z: Math.sin(a) * 0.98 }); }),
    ...[0.12, 0.62].map(z => orb(PALE, 0.17, { x: 1.02, y: 0.12, z: z + 0.1 }, [1.5, 0.75, 1])),
  ], true);
};
/** What stands over a stop: a sign you can read from far off. */
export function pin(icon: string, color: string, num = 0): THREE.CanvasTexture {
  return picture(256, 300, c => {
    c.fillStyle = color; c.strokeStyle = '#ffffff'; c.lineWidth = 12; c.beginPath(); c.arc(128, 124, 108, Math.PI * 0.72, Math.PI * 0.28); c.lineTo(128, 290); c.closePath(); c.fill(); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.font = num ? '900 150px system-ui, sans-serif' : '118px system-ui, sans-serif'; c.fillText(num ? String(num) : icon, 128, 130);
  });
}
/** A speech bubble, and how wide it is for its height. */
export function speech(text: string): { map: THREE.CanvasTexture; wide: number } {
  const probe = document.createElement('canvas').getContext('2d')!; probe.font = '700 52px system-ui, sans-serif'; const w = Math.min(1000, Math.ceil(probe.measureText(text).width) + 72), h = 130;
  return { wide: w / h, map: picture(w, h, c => { c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(4, 4, w - 8, 92, 30); c.moveTo(w / 2 - 18, 94); c.lineTo(w / 2, 126); c.lineTo(w / 2 + 18, 94); c.fill(); c.fillStyle = '#222222'; c.font = '700 52px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, 52, w - 40); }) };
}
/** The runaway pup, about a metre long (it is drawn bigger): its body with the head, one leg (hung from its hip), and the tail. */
export const PUP = { hips: [[0.34, 0.17], [0.34, -0.17], [-0.36, 0.17], [-0.36, -0.17]] as const, hipY: 0.44, tail: [-0.55, 0.66] as const };
export const pupParts = () => {
  const COAT = 0xc98a4b, DARK = 0x7a4a24, PALE = 0xfff1dc;
  return {
    body: melt([
      orb(COAT, 0.3, { x: 0.02, y: 0.56 }, [1.9, 0.92, 0.95]), orb(PALE, 0.25, { x: 0.2, y: 0.47 }, [1.3, 0.85, 0.9]), orb(DARK, 0.2, { x: -0.25, y: 0.68, z: 0.09 }, [1.2, 0.6, 0.9]), orb(COAT, 0.2, { x: 0.52, y: 0.76 }, [0.9, 1.2, 0.85]),
      orb(COAT, 0.27, { x: 0.68, y: 0.98 }), orb(PALE, 0.15, { x: 0.9, y: 0.9 }, [1.3, 0.8, 0.95]), orb(0x201512, 0.055, { x: 1.08, y: 0.95 }), orb(0xe8667a, 0.06, { x: 1.02, y: 0.8 }, [1.3, 0.35, 0.9]),
      tint(new THREE.TorusGeometry(0.2, 0.04, 8, 22), 0xd8352f, { x: 0.56, y: 0.8, ry: LIE, rx: 0.4 }), orb(0xffd54f, 0.05, { x: 0.74, y: 0.7 }),
      ...[-1, 1].flatMap(s => [orb(DARK, 0.17, { x: 0.6, y: 0.98, z: s * 0.27 }, [0.7, 1.35, 0.4]), orb(0xffffff, 0.06, { x: 0.89, y: 1.07, z: s * 0.11 }), orb(0x17110e, 0.045, { x: 0.93, y: 1.07, z: s * 0.115 })]),
    ], true),
    leg: melt([rod(COAT, 0.085, 0.065, 0.36, { y: -0.18 }, 12), orb(PALE, 0.09, { x: 0.03, y: -0.39 }, [1.3, 0.6, 1])], true),
    tail: melt([tint(new THREE.TorusGeometry(0.2, 0.05, 8, 14, 1.9), COAT, { x: -0.18, y: 0.02 }), orb(PALE, 0.07, { x: -0.245, y: 0.21 })], true),
  };
};
/** How tall and wide a race's gate is (m, inside). */
export const GATE = { w: 11, h: 5.6 };
/** A race's gate, standing across the way it is driven through (+x): two posts, a banner for the picture to go on. */
export const gateShape = (color: number) => melt([-1, 1].flatMap(s => [rod(0x37474f, 0.5, 0.62, 0.35, { y: 0.17, z: s * GATE.w / 2 }, 18), ...Array.from({ length: 5 }, (_, i) => rod(i % 2 ? 0xffffff : color, 0.2, 0.2, GATE.h / 5, { y: (i + 0.5) * GATE.h / 5, z: s * GATE.w / 2 }, 16)), orb(color, 0.34, { y: GATE.h + 1.5, z: s * GATE.w / 2 }), rod(0xffffff, 0.12, 0.2, 1.5, { y: GATE.h + 0.7, z: s * GATE.w / 2 }, 12)]), true);
/** What is written on it: its number, or a chequered flag at the finish. */
export const gateSign = (text: string, color: string, last: boolean): THREE.CanvasTexture => picture(1024, 128, c => {
  c.fillStyle = color; c.fillRect(0, 0, 1024, 128);
  for (let x = 0; x < 1024; x += 32) for (let y = 0; y < 128; y += 32) if (last || x < 192 || x >= 832) { c.fillStyle = (x + y) / 32 % 2 ? '#111111' : '#ffffff'; c.fillRect(x, y, 32, 32); }
  c.font = '900 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 20; c.lineJoin = 'round'; c.strokeStyle = '#1b1b1b'; c.strokeText(text, 512, 68); c.fillStyle = '#ffffff'; c.fillText(text, 512, 68);
});
