import { describe, it, expect } from 'vitest';
import { scoreRun } from '../../src/game/score';

const r = (timeLeftSec: number, packageMood = 100, delivered = true) => ({ delivered, timeLeftSec, timeLimitSec: 100, packageMood });

describe('scoreRun', () => {
  it('undelivered scores nothing', () => expect(scoreRun(r(50, 100, false))).toEqual({ stars: 0, coins: 0 }));
  it('3 stars at exactly 50% time and mood 70', () => expect(scoreRun(r(50, 70)).stars).toBe(3));
  it('2 stars just under 50%', () => expect(scoreRun(r(49, 100)).stars).toBe(2));
  it('2 stars at 50% time but grumpy package', () => expect(scoreRun(r(60, 69)).stars).toBe(2));
  it('2 stars at exactly 20%', () => expect(scoreRun(r(20)).stars).toBe(2));
  it('1 star under 20%', () => expect(scoreRun(r(19)).stars).toBe(1));
  it('coins = stars*10 + ceil(timeLeft)', () => expect(scoreRun(r(19.2)).coins).toBe(10 + 20));
});
