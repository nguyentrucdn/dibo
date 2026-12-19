import { describe, it, expect } from 'vitest';
import {
  TRAVEL_LEVELS, WORLD_PLACES, startTrip, afterLevel, skipPlace, travelQuest, travelEnvLevel, travelSeverity, type TravelSave,
} from '../../src/game/travel';
import { createRng } from '../../src/game/rng';
import { defaultSave, loadSave, writeSave, SAVE_KEY } from '../../src/game/save';

const memory = (): Storage => {
  const m = new Map<string, string>();
  return { get length() { return m.size; }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, removeItem: k => { m.delete(k); }, setItem: (k, v) => { m.set(k, v); } };
};

describe('travel the world', () => {
  it('5 levels per city, each a different quest', () => {
    expect(TRAVEL_LEVELS).toEqual(['classic', 'batch', 'taxi', 'pup', 'fight']);
  });

  it('a world list of real places with unique ids and sane coordinates', () => {
    expect(WORLD_PLACES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(WORLD_PLACES.map(p => p.id)).size).toBe(WORLD_PLACES.length);
    for (const p of WORLD_PLACES) {
      expect(p.id).toMatch(/^w-[a-z0-9-]+$/);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(70); expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
    }
    // Every continent with towns: the list spans the globe.
    expect(WORLD_PLACES.some(p => p.lat < -10)).toBe(true);
    expect(WORLD_PLACES.some(p => p.lon < -40)).toBe(true);
    expect(WORLD_PLACES.some(p => p.lon > 100)).toBe(true);
  });

  it('a new trip starts at level 1 of a world place', () => {
    const t = startTrip(createRng(1));
    expect(t.level).toBe(1); expect(t.cities).toBe(0); expect(t.visited).toEqual([]);
    expect(WORLD_PLACES).toContainEqual(t.place);
    expect(travelQuest(t)).toBe('classic');
  });

  it('winning moves to the next level; losing replays it', () => {
    const t = startTrip(createRng(1));
    const won = afterLevel(t, true, createRng(2));
    expect(won.outcome).toBe('next'); expect(won.travel.level).toBe(2); expect(won.travel.place).toEqual(t.place);
    expect(travelQuest(won.travel)).toBe('batch');
    const lost = afterLevel(won.travel, false, createRng(2));
    expect(lost.outcome).toBe('retry'); expect(lost.travel).toEqual(won.travel);
  });

  it('beating level 5 completes the city and flies to a new, unvisited one', () => {
    const t: TravelSave = { ...startTrip(createRng(1)), level: 5 };
    const r = afterLevel(t, true, createRng(3));
    expect(r.outcome).toBe('city');
    expect(r.travel.level).toBe(1); expect(r.travel.cities).toBe(1);
    expect(r.travel.visited).toEqual([t.place.id]);
    expect(r.travel.place.id).not.toBe(t.place.id);
    expect(r.next).toEqual(r.travel.place);
  });

  it('never revisits a place until every place has been seen, then starts the list over', () => {
    let t = startTrip(createRng(1));
    const seen = new Set([t.place.id]);
    for (let i = 0; i < WORLD_PLACES.length - 1; i++) {
      t = afterLevel({ ...t, level: 5 }, true, createRng(10 + i)).travel;
      expect(seen.has(t.place.id)).toBe(false);
      seen.add(t.place.id);
    }
    const again = afterLevel({ ...t, level: 5 }, true, createRng(99)).travel;
    expect(again.place.id).not.toBe(t.place.id);
    expect(again.visited).toEqual([t.place.id]);
  });

  it('a place that will not load is skipped for another, without counting as done', () => {
    const t = { ...startTrip(createRng(1)), level: 3, cities: 2 };
    const s = skipPlace(t, createRng(4));
    expect(s.place.id).not.toBe(t.place.id);
    expect(s.cities).toBe(2); expect(s.level).toBe(1); expect(s.visited).toContain(t.place.id);
  });

  it('later levels and later cities are harder, with wilder weather', () => {
    const t = startTrip(createRng(1));
    expect(travelEnvLevel(t)).toBe(1);
    expect(travelEnvLevel({ ...t, level: 5 })).toBe(3);
    expect(travelEnvLevel({ ...t, level: 1, cities: 3 })).toBe(4);
    expect(travelSeverity({ ...t, level: 4, cities: 2 })).toBe(5);
  });

  it('the trip is kept in the save; a broken trip is dropped on its own', () => {
    const st = memory();
    const t = startTrip(createRng(1));
    writeSave(st, { ...defaultSave(), coins: 5, travel: t });
    expect(loadSave(st).travel).toEqual(t);
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), coins: 5, travel: { place: 'nope', level: 9 } }));
    const back = loadSave(st);
    expect(back.coins).toBe(5); expect(back.travel).toBeUndefined();
  });

  it('a trip with a level that is not a whole number is dropped', () => {
    const st = memory();
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), travel: { ...startTrip(createRng(1)), level: 2.5 } }));
    expect(loadSave(st).travel).toBeUndefined();
  });
});
