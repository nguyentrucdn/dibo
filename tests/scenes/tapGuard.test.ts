import { describe, expect, it } from 'vitest';
import { tapGuard } from '../../src/scenes/tapGuard';

/** A tiny stand-in for Phaser's event emitters (scene input and game objects). */
function emitter() {
  const fns: Record<string, (() => void)[]> = {};
  return {
    on(ev: string, fn: () => void) { (fns[ev] ??= []).push(fn); return this; },
    emit(ev: string) { (fns[ev] ?? []).forEach(f => f()); },
  };
}

describe('tapGuard', () => {
  it('ignores a release when the press began on the previous screen', () => {
    const input = emitter(), card = emitter();
    let taps = 0;
    tapGuard(input).tap(card, () => taps++);
    card.emit('pointerup');               // finger lifted from the tap that opened this screen
    expect(taps).toBe(0);
  });

  it('counts a press and release on this screen', () => {
    const input = emitter(), card = emitter();
    let taps = 0;
    tapGuard(input).tap(card, () => taps++);
    input.emit('pointerdown');
    card.emit('pointerup');
    expect(taps).toBe(1);
  });

  it('ignores a press that turned into a scroll', () => {
    const input = emitter(), card = emitter();
    let taps = 0;
    const g = tapGuard(input);
    g.tap(card, () => taps++);
    input.emit('pointerdown');
    g.setDragged(true);
    card.emit('pointerup');
    expect(taps).toBe(0);
    input.emit('pointerdown');            // a new press clears the drag
    card.emit('pointerup');
    expect(taps).toBe(1);
  });
});
