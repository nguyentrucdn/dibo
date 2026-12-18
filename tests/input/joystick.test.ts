import { describe, it, expect } from 'vitest';
import { joystickToDrive, keysToDrive, carKeysToDrive, pedalStep, PEDAL_START, PEDAL_FULL_SEC } from '../../src/input/joystick';

describe('joystickToDrive', () => {
  it('dead zone gives no input', () => expect(joystickToDrive({ x: 5, y: 0 }, 60, 0)).toEqual({ throttle: 0, steer: 0 }));
  it('pushing the way you face = full throttle, no steer', () => {
    const d = joystickToDrive({ x: 60, y: 0 }, 60, 0);
    expect(d.throttle).toBeCloseTo(1); expect(d.steer).toBeCloseTo(0);
  });
  it('pushing 90° clockwise of heading steers fully right (+)', () => {
    expect(joystickToDrive({ x: 0, y: 60 }, 60, 0).steer).toBe(1);
  });
  it('pushing 90° anticlockwise steers fully left (−)', () => {
    expect(joystickToDrive({ x: 0, y: -60 }, 60, 0).steer).toBe(-1);
  });
  it('handles angle wrap-around', () => {
    // heading just under +π, push just over −π: a tiny turn, not a full spin
    const d = joystickToDrive({ x: -60, y: -1 }, 60, Math.PI - 0.01);
    expect(Math.abs(d.steer)).toBeLessThan(0.1);
  });
  it('pushing backwards turns around first instead of driving forward', () => {
    const d = joystickToDrive({ x: -60, y: 1 }, 60, 0);
    expect(d.throttle).toBe(0);
    expect(Math.abs(d.steer)).toBe(1);
  });
  it('throttle eases in as the scooter comes round (full by 45°)', () => {
    expect(joystickToDrive({ x: 60, y: 60 }, 60, 0).throttle).toBeCloseTo(1);
    const side = joystickToDrive({ x: 1, y: 60 }, 60, 0).throttle;
    expect(side).toBeGreaterThanOrEqual(0); expect(side).toBeLessThan(0.1);
  });
});

describe('keysToDrive (keys point where to go on screen)', () => {
  const none = { up: false, down: false, left: false, right: false };
  const UP = -Math.PI / 2, RIGHT = 0;
  it('no keys, no input', () => expect(keysToDrive(none, UP)).toEqual({ throttle: 0, steer: 0 }));
  it('Up while facing up drives straight on', () => {
    const d = keysToDrive({ ...none, up: true }, UP);
    expect(d.throttle).toBeCloseTo(1); expect(d.steer).toBeCloseTo(0);
  });
  it('Down while facing up turns around instead of going up', () => {
    let h = UP;
    for (let i = 0; i < 120; i++) h += keysToDrive({ ...none, down: true }, h).steer * 0.05;
    expect(Math.sin(h)).toBeGreaterThan(0.95);            // now facing down the screen
    expect(keysToDrive({ ...none, down: true }, UP).throttle).toBe(0);   // turn first, then go
  });
  it('Down while facing right steers clockwise (toward the bottom)', () => {
    expect(keysToDrive({ ...none, down: true }, RIGHT).steer).toBe(1);
  });
  it('Left while facing right steers toward the left side', () => {
    expect(Math.abs(keysToDrive({ ...none, left: true }, RIGHT).steer)).toBe(1);
  });
  it('Up + Right heads diagonally', () => {
    const d = keysToDrive({ ...none, up: true, right: true }, -Math.PI / 4);
    expect(d.throttle).toBeCloseTo(1); expect(d.steer).toBeCloseTo(0);
  });
  it('opposite keys cancel', () => {
    expect(keysToDrive({ up: true, down: true, left: false, right: false }, UP)).toEqual({ throttle: 0, steer: 0 });
  });
});

describe('carKeysToDrive (follow view)', () => {
  const none = { up: false, down: false, left: false, right: false };
  it('Up = go, Down = brake/reverse', () => {
    expect(carKeysToDrive({ ...none, up: true })).toEqual({ throttle: 1, steer: 0 });
    expect(carKeysToDrive({ ...none, down: true })).toEqual({ throttle: -1, steer: 0 });
  });
  it('Left/Right steer', () => {
    expect(carKeysToDrive({ ...none, left: true, up: true })).toEqual({ throttle: 1, steer: -1 });
    expect(carKeysToDrive({ ...none, right: true })).toEqual({ throttle: 0, steer: 1 });
  });
});

describe('pedalStep (holding the move key presses the pedal further)', () => {
  const hold = (secs: number) => { let p = 0; for (let t = 0; t < secs; t += 1 / 60) p = pedalStep(p, true, 1 / 60); return p; };
  it('a fresh press starts gently', () => {
    expect(pedalStep(0, true, 1 / 60)).toBeCloseTo(PEDAL_START, 1);
    expect(PEDAL_START).toBe(0.3);
  });
  it('keeps rising while held and is full after PEDAL_FULL_SEC', () => {
    expect(hold(1)).toBeGreaterThan(hold(0.3));
    expect(hold(PEDAL_FULL_SEC)).toBeCloseTo(1, 2);
    expect(hold(5)).toBe(1);
    expect(PEDAL_FULL_SEC).toBe(2);
  });
  it('letting go resets it', () => {
    expect(pedalStep(0.9, false, 1 / 60)).toBe(0);
  });
});
