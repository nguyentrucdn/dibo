import { describe, it, expect } from 'vitest';
import { startBtTrip, pickNextStop, afterStage, recordBreakthrough, cleanBtSave, nextName, cityInstead, MAX_STAGE, type BtSave } from '../../src/game/breakthroughTrip';
import { newCarry, ITEM_CAPS } from '../../src/game/breakthrough';
import { WORLD_PLACES } from '../../src/map/worldPlaces';
import { createRng } from '../../src/game/rng';
import { defaultSave } from '../../src/game/save';

const CITY_IDS = ['hanoi', 'hoian', 'dalat'];

describe('Breakthrough runs', () => {
  it('a new run starts at stage 1 with the chosen vehicle and somewhere to go', () => {
    const t = startBtTrip('tank', createRng(1), CITY_IDS);
    expect(t).toMatchObject({ vehicle: 'tank', stage: 1, hearts: 8, weapon: 1, engine: 0, shield: 0, zaps: 0, visited: [] });
    expect('city' in t.next || 'place' in t.next).toBe(true);
  });

  it('mixes built-in cities and world places, never repeating until all are used', () => {
    let kinds = { city: 0, place: 0 };
    const seen = new Set<string>();
    let visited: string[] = [];
    const rng = createRng(9);
    for (let i = 0; i < CITY_IDS.length + 10; i++) {
      const n = pickNextStop(visited, rng, CITY_IDS);
      const id = 'city' in n ? n.city : n.place.id;
      expect(seen.has(id)).toBe(false);
      seen.add(id); visited = [...visited, id];
      if ('city' in n) kinds.city++; else kinds.place++;
    }
    expect(kinds.city).toBe(CITY_IDS.length);          // all three built-ins came up within 13 stages
    expect(kinds.place).toBe(10);
    const all = [...CITY_IDS, ...WORLD_PLACES.map(p => p.id)];
    expect(() => pickNextStop(all, rng, CITY_IDS)).not.toThrow();    // everything visited: starts over
  });

  it('a cleared stage moves on to the next with everything carried over; a lost one ends the run', () => {
    const t = startBtTrip('taxi', createRng(1), CITY_IDS);
    const here = 'city' in t.next ? t.next.city : t.next.place.id;
    const won = afterStage(t, { ...newCarry('taxi'), hearts: 3, weapon: 2, zaps: 9 }, true, createRng(2), CITY_IDS);
    expect(won.over).toBe(false);
    expect(won.trip).toMatchObject({ stage: 2, hearts: 3, weapon: 2, zaps: 9 });
    expect(won.trip!.visited).toEqual([here]);
    const lost = afterStage(won.trip!, { ...newCarry('taxi'), stage: 2, hearts: 0, zaps: 12 }, false, createRng(3), CITY_IDS);
    expect(lost).toMatchObject({ over: true, trip: undefined, reached: 2, zaps: 12 });
  });

  it('keeps the best run: most stages, then most zaps', () => {
    let s = defaultSave();
    let r = recordBreakthrough(s, 3, 20); s = r.save;
    expect(r.isNewBest).toBe(true);
    expect(recordBreakthrough(s, 2, 99).isNewBest).toBe(false);
    expect(recordBreakthrough(s, 3, 21).isNewBest).toBe(true);
    expect(recordBreakthrough(s, 4, 0).save.breakthroughBest).toEqual({ stages: 4, zaps: 0 });
  });

  it('a broken saved run is dropped', () => {
    const t: BtSave = startBtTrip('scooter', createRng(1), CITY_IDS);
    expect(cleanBtSave(t, CITY_IDS)).toEqual(t);
    expect(cleanBtSave({ ...t, vehicle: 'rocket' }, CITY_IDS)).toBeUndefined();
    expect(cleanBtSave({ ...t, stage: 0 }, CITY_IDS)).toBeUndefined();
    expect(cleanBtSave({ ...t, next: {} }, CITY_IDS)).toBeUndefined();
    // Both a city and a place: which one? Dropped.
    expect(cleanBtSave({ ...t, next: { city: 'hanoi', place: { id: 'w-x', name: 'X', lat: 0, lon: 0 } } }, CITY_IDS)).toBeUndefined();
  });

  it('a saved run heading for a city the game no longer has flies to one it does', () => {
    const t: BtSave = { ...startBtTrip('taxi', createRng(1), CITY_IDS), visited: ['hanoi'], next: { city: 'atlantis' } };
    expect(cleanBtSave(t, CITY_IDS)!.next).toEqual({ city: 'hoian' });
  });

  it('a tampered saved run is held to what the game allows', () => {
    const t: BtSave = startBtTrip('scooter', createRng(1), CITY_IDS);
    const c = cleanBtSave({ ...t, hearts: 99, weapon: 9, engine: 50, shield: 70, stage: 1e9 }, CITY_IDS)!;
    expect(c).toMatchObject({ hearts: 3 + ITEM_CAPS.hearts, weapon: ITEM_CAPS.weapon, engine: ITEM_CAPS.engine, shield: ITEM_CAPS.shield, stage: MAX_STAGE });
  });

  it('names where you are going', () => {
    expect(nextName({ place: { id: 'w-x', name: 'Kyoto · Gion', lat: 0, lon: 0 } }, () => '')).toBe('Kyoto');
    expect(nextName({ city: 'hanoi' }, id => (id === 'hanoi' ? 'Hanoi' : ''))).toBe('Hanoi');
  });
});

describe('Breakthrough: when a world place will not download', () => {
  it('flies to a built-in city you have not had yet instead (no download needed)', () => {
    const rng = createRng(5);
    for (let i = 0; i < 10; i++) {
      const n = cityInstead(['a', 'b'], rng, ['a', 'b', 'c']);
      expect(n).toEqual({ city: 'c' });
    }
    // All had: any built-in will do.
    expect(['a', 'b']).toContain((cityInstead(['a', 'b'], rng, ['a', 'b']) as { city: string }).city);
  });
});

import { retryRun } from '../../src/game/breakthroughTrip';
describe('retrying a stage after a knock-out', () => {
  it('starts with at least the vehicle’s own hearts, and otherwise as the stage began', () => {
    const t: BtSave = { ...startBtTrip('taxi', createRng(1), CITY_IDS), stage: 7, hearts: 1, weapon: 3, engine: 2 };
    expect(retryRun(t)).toEqual({ ...t, hearts: 5 });
    expect(retryRun({ ...t, hearts: 6 }).hearts).toBe(6);
  });
});

describe('the skill you picked for the trip', () => {
  const trip = () => startBtTrip('taxi', createRng(1), CITY_IDS, 'decoy');
  it('stays from stage to stage and through a retry', () => {
    const t = trip(), won = afterStage(t, { ...newCarry('taxi'), stage: 1 }, true, createRng(2), CITY_IDS);
    expect(t.skill).toBe('decoy');
    expect(won.trip!.skill).toBe('decoy');
    expect(retryRun(t).skill).toBe('decoy');
    expect(cleanBtSave(t, CITY_IDS)!.skill).toBe('decoy');
  });
  it('a run saved before skills (or with an unknown one) goes on with Deflect', () => {
    const { skill: _s, ...old } = trip();
    expect(cleanBtSave(old, CITY_IDS)).toEqual({ ...old, skill: 'deflect' });
    expect(cleanBtSave({ ...old, skill: 'laser' }, CITY_IDS)!.skill).toBe('deflect');
  });
});
