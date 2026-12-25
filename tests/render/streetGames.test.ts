import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { GATE_M } from '../../src/game/quests/race';
import { gatesUp, pupGait } from '../../src/render/sky/street/games';
import { GATE, PUP, gateShape, pupParts } from '../../src/render/sky/street/props';
import { atStreetLevel } from '../../src/scenes/menuModel';

const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
describe('street race and runaway pup in 3D', () => {
  it('both are played at street level', () => { expect(atStreetLevel('race')).toBe(true); expect(atStreetLevel('pup')).toBe(true); });
  it('the next gate and the one after are up, each across the way you come; the last is the finish', () => {
    const gates = [{ x: 100, y: 0 }, { x: 100, y: 80 }, { x: 0, y: 80 }], a = gatesUp({ gates, next: 0 }, { x: 0, y: 0 }), b = gatesUp({ gates, next: 2 }, { x: 0, y: 0 });
    expect(a.map(g => [g.i, g.now, g.last])).toEqual([[0, true, false], [1, false, false]]); expect(a[0].dir).toBeCloseTo(0); expect(a[1].dir).toBeCloseTo(Math.PI / 2);
    expect(b).toHaveLength(1); expect(b[0]).toMatchObject({ i: 2, now: true, last: true }); expect(gatesUp({ gates, next: 3 }, { x: 0, y: 0 })).toEqual([]);
  });
  it('you fit through a gate, and going through it always counts', () => {
    const g = box(gateShape(0xff0000)); expect(g.min.y).toBeGreaterThan(-0.05); expect(g.max.z - g.min.z).toBeGreaterThan(GATE.w); expect(GATE.w / 2).toBeLessThan(GATE_M); expect(GATE.h).toBeGreaterThan(4);
  });
  it('the pup stands on its feet; it sniffs on the spot, trots and bounds', () => {
    const p = pupParts(); expect(box(p.leg).min.y + PUP.hipY).toBeCloseTo(0, 1); expect(box(p.body).min.y).toBeGreaterThan(0.1);
    const reach = (m: Parameters<typeof pupGait>[0]) => Math.max(...Array.from({ length: 40 }, (_, i) => Math.abs(pupGait(m, 1, i * 0.2).legs[0])));
    expect(reach('sniff')).toBeLessThan(reach('wander')); expect(reach('wander')).toBeLessThan(reach('flee')); expect(pupGait('sniff', 1, 5).hop).toBe(0);
  });
});
