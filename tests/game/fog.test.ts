import { describe, it, expect } from 'vitest';
import { createFog, revealAround, revealedKeys, percentRevealed, fogSamples } from '../../src/game/fog';
import { loadFixtureMap } from '../fixtures';

const map = loadFixtureMap();

describe('fog', () => {
  it('starts at 0%', () => expect(percentRevealed(createFog(map))).toBe(0));
  it('samples roads every ≤ 10 m', () => {
    const main = map.roads.find(r => r.id === 'w100')!;
    const len = Math.hypot(main.pts[2].x - main.pts[0].x, main.pts[2].y - main.pts[0].y);
    const n = fogSamples(createFog(map)).filter(s => s.key.startsWith('w100:')).length;
    expect(n).toBeGreaterThanOrEqual(Math.floor(len / 10));
  });
  it('reveals only samples within the radius', () => {
    const fog = createFog(map);
    const p = map.roads[0].pts[1];
    const n = revealAround(fog, p, 40);
    expect(n).toBeGreaterThan(0);
    for (const s of fogSamples(fog)) {
      const d = Math.hypot(s.p.x - p.x, s.p.y - p.y);
      expect(s.revealed).toBe(d <= 40);
    }
    expect(revealAround(fog, p, 40)).toBe(0); // second time: nothing new
  });
  it('reaches 100% when everything is revealed', () => {
    const fog = createFog(map);
    for (const s of fogSamples(fog)) revealAround(fog, s.p, 1);
    expect(percentRevealed(fog)).toBe(100);
  });
  it('restores from saved keys and ignores unknown ones', () => {
    const a = createFog(map);
    revealAround(a, map.roads[0].pts[0], 60);
    const b = createFog(map, [...revealedKeys(a), 'nope:1']);
    expect(percentRevealed(b)).toBe(percentRevealed(a));
    expect(revealedKeys(b)).not.toContain('nope:1');
  });
});
