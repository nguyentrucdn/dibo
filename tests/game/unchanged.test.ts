import { describe, it, expect } from 'vitest';
import { deliveryField, playMatch, playStage, print } from '../fixtures/unchanged';

/** Fingerprints recorded before the new enemies existed: deliveries and matches must play exactly as they did.
 *  Recorded again when shots began to hit a monster anywhere on its drawing (hitSize.test.ts). */
describe('deliveries and matches never meet the new enemies', () => {
  it('a delivery’s shooters: same kinds, same places', () => {
    expect([1, 5, 12, 20].map(l => print(deliveryField(l)))).toEqual(['bc7dff2c', '2fa5dea7', '8764c91f', '3a3bf2dd']);
    for (let l = 1; l <= 30; l++) for (const [kind] of deliveryField(l)) expect(['turret', 'catapult', 'spinner', 'sniper', 'zapper']).toContain(kind);
  });
  it.each([
    ['coop', 0, 'a1ee0c5a'], ['coop', 1, 'ed94f656'], ['coop', 2, '7ed30ffd'], ['coop', 3, '515c91ed'],
    ['versus', 0, 'b991915'], ['versus', 1, '73775cd0'], ['versus', 2, '908d6c0b'], ['versus', 3, '404a5ab1'],
  ] as const)('%s from wave index %i plays out the same', (mode, wave, end) => {
    const r = playMatch(mode, 1 + wave, 120, wave);
    expect(r.end).toBe(end);
    for (const k of ['splitter', 'mini', 'boomBug', 'beetle']) expect(r.kinds).not.toContain(k);
  });
});

/** Recorded before the street monsters moved into a module of their own. Stage 1 has none of the new kinds. */
describe('Breakthrough’s first stage', () => {
  it('plays out as it did', () => {
    expect([playStage(1, 3, 'deflect'), playStage(1, 9, 'decoy')]).toEqual(['df3d250c', 'f533fd81']);
  }, 30_000);
});
