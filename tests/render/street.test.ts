import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { kindsForLevel } from '../../src/game/enemies';
import { QualityGuard, SLOW, firstQuality } from '../../src/render/sky/street/quality';
import { SHOOTERS, isStreetShooter } from '../../src/render/sky/street/shooters';
import { catShape, duckShape } from '../../src/render/sky/street/props';

const run = (g: QualityGuard, fps: number, sec: number) => { for (let i = 0; i < fps * sec; i++) g.step(1 / fps); return g.now; };
describe('how much the street view draws', () => {
  it('starts by the device', () => {
    expect(firstQuality({ touch: false })).toBe('full'); expect(firstQuality({ touch: true, cores: 8, memoryGb: 8 })).toBe('medium'); expect(firstQuality({ touch: true, cores: 4 })).toBe('light');
  });
  it('steps down while it stays slow, at last to the flat map, and stays there', () => {
    const g = new QualityGuard('full'), enough = SLOW.graceSec + SLOW.sec + 0.5;
    expect(run(g, 30, enough)).toBe('medium'); expect(run(g, 30, enough)).toBe('light'); expect(run(g, 30, 20)).toBe('light');
    expect(run(g, 18, enough)).toBe('flat'); expect(run(g, 60, 10)).toBe('flat');
  });
  it('a smooth run, single hitches and another tab change nothing', () => {
    const g = new QualityGuard('full'); run(g, 60, 5); for (let i = 0; i < 20; i++) { g.step(0.2); run(g, 60, 1); g.step(5); } expect(g.now).toBe('full');
  });
});
describe('what a delivery meets at street level', () => {
  const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); }, sound = (g: THREE.BufferGeometry) => { for (const k of ['position', 'normal', 'color']) expect([...g.attributes[k].array].every(Number.isFinite)).toBe(true); };
  it('every shooter Deliveries can send has a machine: standing on the ground, about a van’s height', () => {
    for (const k of kindsForLevel(99)) {
      expect(isStreetShooter(k)).toBe(true); if (!isStreetShooter(k)) continue;
      const p = SHOOTERS[k](); sound(p.body); sound(p.top); p.body.computeBoundingBox(); p.top.computeBoundingBox();
      expect(p.body.boundingBox!.min.y).toBeCloseTo(0, 1); const top = p.y + p.top.boundingBox!.max.y; expect(top).toBeGreaterThan(2); expect(top).toBeLessThan(5); expect(p.muzzle[1]).toBeLessThan(top + 0.3);
    }
  });
  it('ducks and the cat stand on the ground; the cat is about as round as the rules say', () => {
    for (const g of [duckShape(), catShape()]) { sound(g); g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeGreaterThan(-0.2); }
    const c = size(catShape()); expect(c.x).toBeGreaterThan(1.8); expect(c.x).toBeLessThan(2.8);
  });
});
