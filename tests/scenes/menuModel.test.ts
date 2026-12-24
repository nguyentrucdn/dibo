import { describe, it, expect } from 'vitest';
import { GROUPS, groupOf, menuTiles, needsSkill, recordRows } from '../../src/scenes/menuModel';
import { defaultSave } from '../../src/game/save';

const name = (id: string) => ({ 'hanoi-old-quarter': 'Hanoi', 'da-lat': 'Da Lat' } as Record<string, string>)[id] ?? id;

describe('home menu tiles', () => {
  it('six tiles: the three kinds of game, then Travel, friends and records', () => {
    expect(menuTiles(defaultSave(), name).map(t => t.id)).toEqual(['deliveries', 'battle', 'challenges', 'travel', 'friends', 'records']);
  });

  it('each kind of game holds only its own games', () => {
    expect(GROUPS.deliveries).toEqual(['classic', 'batch', 'combo', 'taxi', 'surprise']);
    expect(GROUPS.battle).toEqual(['fight', 'survival', 'sky', 'breakthrough', 'raid']);
    expect(GROUPS.challenges).toEqual(['race', 'pup']);
    expect(groupOf('taxi')).toBe('deliveries');
    expect(groupOf('survival')).toBe('battle');
    expect(groupOf('pup')).toBe('challenges');
  });

  it('subtitles show what is in progress', () => {
    const s = {
      ...defaultSave(),
      breakthrough: { vehicle: 'tank' as const, stage: 3, hearts: 4, weapon: 1, engine: 0, shield: 0, zaps: 2, visited: [], next: { city: 'hanoi-old-quarter' }, skill: 'deflect' as const },
      travel: { place: { id: 'w-x', name: 'Kyoto · Gion', lat: 0, lon: 0 }, level: 2, cities: 1, visited: [] },
    };
    const t = Object.fromEntries(menuTiles(s, name).map(x => [x.id, x.sub]));
    expect(t.battle).toContain('stage 3');
    expect(t.battle).toContain('Hanoi');
    expect(t.travel).toContain('Kyoto');
    const best = Object.fromEntries(menuTiles({ ...defaultSave(), breakthroughBest: { stages: 4, zaps: 30 } }, name).map(x => [x.id, x.sub]));
    expect(best.battle).toContain('4');
  });
});

describe('records', () => {
  it('nothing yet: a friendly empty state', () => {
    expect(recordRows(defaultSave(), name)).toEqual([]);
  });

  it('the Breakthrough best, Travel, and each city’s bests', () => {
    const s = {
      ...defaultSave(),
      breakthroughBest: { stages: 5, zaps: 41 },
      travel: { place: { id: 'w-x', name: 'Kyoto · Gion', lat: 0, lon: 0 }, level: 1, cities: 3, visited: [] },
      explored: { 'hanoi-old-quarter': 15.4 },
      survivalBest: { 'hanoi-old-quarter': 125 }, survivalHigh: { 'hanoi-old-quarter': 4560 },
      bestChain: { 'da-lat': 7 },
      raceBest: { 'hanoi-old-quarter': { timeSec: 63.2, path: [], course: 'c' } },
    };
    const rows = recordRows(s, name);
    const text = rows.map(r => `${r.label}|${r.value}`).join('\n');
    expect(text).toContain('5 stages');
    expect(text).toContain('3');
    expect(rows.some(r => r.header && r.label === 'Hanoi')).toBe(true);
    expect(text).toContain('4,560');     // Survival high score
    expect(text).toContain('2:05');      // Survival best
    expect(text).toContain('1:03');      // fastest race
    expect(text).toContain('15%');
    expect(rows.some(r => r.header && r.label === 'Da Lat')).toBe(true);
    expect(text).toContain('7');
  });
});

describe('which games ask for a skill first', () => {
  it('only Defend the castle (Breakthrough asks after the vehicle, and in Survival you collect one)', () => {
    const asking = Object.values(GROUPS).flat().filter(needsSkill);
    expect(asking).toEqual(['fight']);
  });
});
