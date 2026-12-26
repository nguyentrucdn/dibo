import { describe, it, expect } from 'vitest';
import { deliveryField, playMatch, playStage, print } from '../fixtures/unchanged';

/** Fingerprints recorded before the new enemies existed: deliveries and matches must play exactly as they did.
 *  Recorded again when shots began to hit a monster anywhere on its drawing (hitSize.test.ts);
 *  the shooters' places again when none stood inside a house any more. */
describe('deliveries and matches never meet the new enemies', () => {
  it('a delivery’s shooters: same kinds, same places', () => {
    expect([1, 5, 12, 20].map(l => print(deliveryField(l)))).toEqual(['530b7522', 'd4889c7d', 'bb3eedea', 'dbc4e3ee']);
    for (let l = 1; l <= 30; l++) for (const [kind] of deliveryField(l)) expect(['turret', 'catapult', 'spinner', 'sniper', 'zapper']).toContain(kind);
  });
  it.each([
    ['coop', 0, 'dcd05305'], ['coop', 1, 'b21dc480'], ['coop', 2, 'f2c64f09'], ['coop', 3, 'b788db02'],
    ['versus', 0, '34f2fc56'], ['versus', 1, '8c7af648'], ['versus', 2, '1505d0ab'], ['versus', 3, 'abe1b6f9'],
  ] as const)('%s from wave index %i plays out the same', (mode, wave, end) => {
    const r = playMatch(mode, 1 + wave, 120, wave);
    expect(r.end).toBe(end);
    for (const k of ['splitter', 'mini', 'boomBug', 'beetle']) expect(r.kinds).not.toContain(k);
  });
});

/** Recorded before the street monsters moved into a module of their own. Stage 1 has none of the new kinds. */
describe('Breakthrough’s first stage', () => {
  it('plays out as it did', () => {
    expect([playStage(1, 3, 'deflect'), playStage(1, 9, 'decoy')]).toEqual(['30646362', '18264b94']);
  }, 30_000);
});
