import { describe, it, expect } from 'vitest';
import { joystickToDrive } from '../../src/input/joystick';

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
  it('pushing backwards slows down while turning around', () => {
    const d = joystickToDrive({ x: -60, y: 1 }, 60, 0);
    expect(d.throttle).toBeLessThan(0.5); expect(d.throttle).toBeGreaterThan(0);
    expect(Math.abs(d.steer)).toBe(1);
  });
});
