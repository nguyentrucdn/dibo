import { describe, it, expect } from 'vitest';
import { FrameDiff } from '../../src/render/fight/frameDiff';

type S = { id: number; kind: string; pos: { x: number; y: number }; hp?: number };
const s = (id: number, x: number, hp = 3): S => ({ id, kind: 'slime', pos: { x, y: 0 }, hp });
const NOTHING = { arrived: [], hit: [], gone: [] };

describe('what changed since the last frame', () => {
  it('the first frame reports nothing, even if it is empty', () => {
    expect(new FrameDiff<string>().step([s(1, 0)])).toEqual(NOTHING);
    const d = new FrameDiff<string>(); d.step([]);
    expect(d.step([s(1, 0)]).arrived).toHaveLength(1);
  });
  it('arrivals, hits with their damage, and deaths where they last stood', () => {
    const d = new FrameDiff<string>(); d.step([s(1, 0, 3), s(2, 10, 2)]);
    const r = d.step([s(1, 1, 1), s(3, 50)]);
    expect(r.arrived.map(m => m.id)).toEqual([3]);
    expect(r.hit).toMatchObject([{ id: 1, dmg: 2, pos: { x: 1, y: 0 } }]);
    expect(r.gone).toMatchObject([{ id: 2, dmg: 2, pos: { x: 10, y: 0 } }]);
  });
  it('a jump of over 20 m is an arrival only (moved up ahead); a throw is nothing', () => {
    const d = new FrameDiff<string>(); d.step([s(1, 0, 3)]);
    expect(d.step([s(1, 90, 2)])).toMatchObject({ arrived: [{ id: 1 }], hit: [], gone: [] });
    expect(d.step([s(1, 100, 2)])).toEqual(NOTHING);
  });
  it('in a match nobody is moved ahead: a jumpy snapshot is no arrival, and a hit still counts', () => {
    const d = new FrameDiff<string>(false); d.step([s(1, 0, 3)]);
    expect(d.step([s(1, 25, 3)])).toEqual(NOTHING);
    expect(d.step([s(1, 60, 1), s(2, 0)])).toMatchObject({ arrived: [{ id: 2 }], hit: [{ id: 1, dmg: 2 }], gone: [] });
  });
  it('more hp, or none at all, is not a hit', () => {
    const d = new FrameDiff<string>(); d.step([s(1, 0, 1), { id: 2, kind: 'x', pos: { x: 0, y: 0 } }]);
    expect(d.step([s(1, 0, 3), { id: 2, kind: 'x', pos: { x: 0, y: 0 } }])).toEqual(NOTHING);
  });
  it('remembers copies: the game moves its monsters in place', () => {
    const d = new FrameDiff<string>(), m = s(1, 0, 3); d.step([m]);
    m.pos.x = 5; m.hp = 1;
    expect(d.step([m]).hit).toMatchObject([{ dmg: 2 }]);
    m.pos.x = 500;
    expect(d.step([]).gone[0].pos.x).toBe(5);
  });
});
