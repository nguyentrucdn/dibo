import { describe, it, expect } from 'vitest';
import { specialPress, SWAP_HOLD_SEC, type PressState } from '../../src/input/specialPress';

const DT = 1 / 60;
/** Feeds `downs` (one per frame) and totals what came out. */
function feed(downs: boolean[]) {
  let state: PressState = { downSec: null, swapped: false }, special = 0, swap = 0;
  for (const d of downs) { const r = specialPress(state, d, DT); state = r.state; special += +r.special; swap += +r.swap; }
  return { special, swap, state };
}
const frames = (secs: number) => Math.round(secs / DT);

describe('specialPress', () => {
  it('holds 0.4 s to swap', () => expect(SWAP_HOLD_SEC).toBe(0.4));
  it('a tap gives special', () => {
    const r = feed([true, true, false]);
    expect(r).toMatchObject({ special: 1, swap: 0, state: { downSec: null, swapped: false } });
  });
  it('a one-frame tap gives special', () => expect(feed([true, false]).special).toBe(1));
  it('a 0.5 s hold gives one swap and no special', () => {
    const r = feed([...Array(frames(0.5)).fill(true), false]);
    expect(r.swap).toBe(1); expect(r.special).toBe(0);
  });
  it('a hold held 2 s still gives only one swap', () => {
    const r = feed([...Array(frames(2)).fill(true), false]);
    expect(r.swap).toBe(1); expect(r.special).toBe(0);
  });
  it('nothing pressed, nothing out', () => expect(feed([false, false])).toMatchObject({ special: 0, swap: 0 }));
});
