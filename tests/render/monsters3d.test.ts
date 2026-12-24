import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../../src/game/battle/battle';
import type { MonsterKind } from '../../src/game/quests/types';
import { MONSTER_LOOKS, Monster3D, partsOf } from '../../src/render/sky/monsters3d';

const still = { t: 1, wind: 0, shut: false, frozen: false, hurt: 9, busy: false };
describe('the monsters in 3D', () => {
  it('every kind has a body of its own, whole and about the size of what can be hit', () => {
    expect([...MONSTER_LOOKS].sort()).toEqual((Object.keys(MONSTERS) as MonsterKind[]).sort());
    const sizes = new Set<string>();
    for (const k of MONSTER_LOOKS) {
      const m = new Monster3D(k, 0); m.pose(still); m.root.updateMatrixWorld(true);
      for (const { g } of partsOf(k)) for (const a of ['position', 'normal', 'color']) expect([...g.getAttribute(a).array].every(Number.isFinite), `${k} ${a}`).toBe(true);
      const s = new THREE.Box3().setFromObject(m.root, true).getSize(new THREE.Vector3()); expect(s.x, k).toBeGreaterThan(1.2); expect(s.x, k).toBeLessThan(6); expect(s.y, k).toBeGreaterThan(0.9); expect(s.y, k).toBeLessThan(4.5);
      sizes.add([s.x, s.y, s.z].map(v => v.toFixed(2)).join()); m.dispose();
    }
    expect(sizes.size).toBe(MONSTER_LOOKS.length - 1);   // (a mini is a small slime)
  });
  it('colours change with the skin, but not eyes and fire', () => {
    const sum = (k: MonsterKind, skin: 0 | 1 | 'gold', m?: string) => partsOf(k, skin).filter(p => (p.m ?? 'skin') === (m ?? 'skin')).flatMap(p => [...p.g.getAttribute('color').array]).reduce((s, v, i) => s + v * ((i % 3) + 1), 0);
    for (const k of ['slime', 'dragon', 'serpent'] as const) { expect(sum(k, 1)).not.toBeCloseTo(sum(k, 0), 0); expect(sum(k, 'gold')).not.toBeCloseTo(sum(k, 0), 0); }
    expect(sum('dragon', 1, 'glow')).toBe(sum('dragon', 0, 'glow'));
  });
  it('a Phoenix’s egg hides the bird', () => {
    const m = new Monster3D('phoenix', 0), seen = () => m.root.children.filter(o => o.visible).length; m.pose(still); const bird = seen(); m.pose({ ...still, shut: true }); expect(seen()).toBeLessThan(bird - 5); expect(seen()).toBeGreaterThan(0); m.dispose();
  });
});
