import { describe, it, expect } from 'vitest';
import type Phaser from 'phaser';
import { ARC_SEC, drawArc, drawBalls, drawCraft, drawHoles, drawPower, drawRide, jumpScale } from '../../src/render/fight/weaponArt';

/** Counts what is drawn, and refuses fillCircle and numbers that aren't. */
const pen = () => {
  let n = 0;
  const g: unknown = new Proxy({}, { get: (_, k) => (...a: unknown[]) => { if (k === 'fillCircle') throw new Error('fillCircle'); if (JSON.stringify(a).includes('null')) throw new Error(`NaN in ${String(k)}`); n++; return g; } });
  return { g: g as Phaser.GameObjects.Graphics, n: () => n };
};
const O = { x: 0, y: 0 };
describe('sci-fi weapons are drawn', () => {
  it('the beam, the drones and the Tesla ring; nothing without a weapon', () => {
    const n = (kind: 'laser' | 'tesla' | 'drones' | null, beam = 0) => { const p = pen(); drawPower(p.g, p.g, 1.3, O, 1, kind && { kind, sec: 5, cd: 0 }, beam); return p.n(); };
    expect(n(null)).toBe(0); expect(n('laser')).toBe(0); expect(n('laser', 3)).toBeGreaterThan(0); expect(n('drones')).toBeGreaterThan(0); expect(n('tesla')).toBeGreaterThan(0);
  });
  it('lightning fades, also between two in the same place', () => {
    const p = pen(); drawArc(p.g, p.g, { pts: [O, { x: 9, y: 0 }, { x: 9, y: 0 }], age: 0.01 }); expect(p.n()).toBeGreaterThan(0); const q = pen(); drawArc(q.g, q.g, { pts: [O, { x: 9, y: 0 }], age: ARC_SEC }); expect(q.n()).toBe(0);
  });
  it('a black hole, from the throw to its last moment', () => {
    for (const h of [{ flySec: 0.2, sec: 1.5 }, { flySec: 0, sec: 1.5 }, { flySec: 0, sec: 0.7 }, { flySec: -0.01, sec: 0 }]) { const p = pen(); drawHoles(p.g, p.g, 2, [{ from: O, pos: { x: 20, y: 0 }, ...h }]); expect(p.n()).toBeGreaterThan(0); }
  });
  it('flames, the UFO’s beam and where it throws; the helicopter needs nothing', () => {
    const n = (craft: 'heli' | 'jet' | 'star' | 'ufo' | null, grab: Parameters<typeof drawCraft>[7] = null) => { const p = pen(); drawCraft(p.g, p.g, 1.3, O, 1, craft, 20, grab); return p.n(); };
    expect(n(null)).toBe(0); expect(n('heli')).toBe(0); for (const c of ['jet', 'star', 'ufo'] as const) expect(n(c)).toBeGreaterThan(0); expect(n('ufo', { e: 1, sec: 0.2, at: O, to: { x: 25, y: 0 } })).toBeGreaterThan(n('ufo'));
  });
  it('the glow under a hover ride, the Mech’s feet and plasma balls; nothing for today’s rides or in the air', () => {
    const n = (tier: number, sf: boolean, air = false) => { const p = pen(); drawRide(p.g, p.g, 1.3, O, 1, { tier, scifi: [0, 1, 2, 3, 4].map(i => sf && i === tier) }, air); return p.n(); };
    for (const t of [1, 2, 3]) { expect(n(t, true)).toBeGreaterThan(0); expect(n(t, false)).toBe(0); expect(n(t, true, true)).toBe(0); } expect(n(0, false)).toBe(0);
    const p = pen(); drawBalls(p.g, p.g, 1, [{ pos: O }]); expect(p.n()).toBe(0); drawBalls(p.g, p.g, 1, [{ pos: O, ball: true }]); expect(p.n()).toBeGreaterThan(0); expect(jumpScale(0.35, 0.35)).toBeCloseTo(1); expect(jumpScale(0.17, 0.35)).toBeGreaterThan(1.4);
  });
});
