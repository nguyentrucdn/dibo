import { describe, it, expect } from 'vitest';
import { GROUPS, groupOf, menuTiles, needsSkill, recordRows } from '../../src/scenes/menuModel';
import { defaultSave } from '../../src/game/save';

const name = (id: string) => ({ 'hanoi-old-quarter': 'Hanoi', 'da-lat': 'Da Lat' } as Record<string, string>)[id] ?? id;

describe('home menu tiles', () => {
  it('six tiles: Battle and Battle 2D side by side, two to a row', () => {
    const tiles = menuTiles(defaultSave(), name);
    expect(tiles.map(t => t.id)).toEqual(['deliveries', 'challenges', 'battle', 'battle2d', 'friends', 'records']);
    expect(tiles.filter(t => t.id.startsWith('battle')).map(t => t.title)).toEqual(['Battle', 'Battle 2D']);
  });

  it('each kind of game holds only its own games', () => {
    expect(GROUPS.deliveries).toEqual(['classic', 'batch', 'combo', 'taxi', 'surprise']);
    expect(GROUPS.battle).toEqual(['fight', 'survival', 'sky', 'breakthrough', 'raid']);
    expect(GROUPS.battle2d).toEqual(['fight', 'survival', 'breakthrough', 'raid']);   // (Flight Survival is only in 3D)
    expect(GROUPS.challenges).toEqual(['race', 'pup']);
    expect(groupOf('taxi')).toBe('deliveries');
    expect(groupOf('survival')).toBe('battle');
    expect(groupOf('pup')).toBe('challenges');
  });

  it('going back leads to the list you came from: Battle 2D when battles are flat', () => {
    for (const k of GROUPS.battle2d) { expect(groupOf(k, true)).toBe('battle2d'); expect(groupOf(k, false)).toBe('battle'); }
    expect(groupOf('sky', true)).toBe('battle');
    expect(groupOf('taxi', true)).toBe('deliveries');
  });

  it('subtitles show what is in progress', () => {
    const s = {
      ...defaultSave(),
      breakthrough: { vehicle: 'tank' as const, stage: 3, hearts: 4, weapon: 1, engine: 0, shield: 0, zaps: 2, visited: [], next: { city: 'hanoi-old-quarter' }, skill: 'deflect' as const },
    };
    const t = Object.fromEntries(menuTiles(s, name).map(x => [x.id, x.sub]));
    expect(t.battle).toContain('stage 3');
    expect(t.battle).toContain('Hanoi');
    const best = Object.fromEntries(menuTiles({ ...defaultSave(), breakthroughBest: { stages: 4, zaps: 30 } }, name).map(x => [x.id, x.sub]));
    expect(best.battle).toContain('4');
    // Playing battles in 2D: the news is on that tile instead.
    const flat = Object.fromEntries(menuTiles(s, name, true).map(x => [x.id, x.sub]));
    expect(flat.battle2d).toContain('stage 3');
    expect(flat.battle).not.toContain('stage 3');
  });
});

describe('records', () => {
  it('nothing yet: a friendly empty state', () => {
    expect(recordRows(defaultSave(), name)).toEqual([]);
  });

  it('the Breakthrough best, and each city’s bests', () => {
    const s = {
      ...defaultSave(),
      breakthroughBest: { stages: 5, zaps: 41 },
      explored: { 'hanoi-old-quarter': 15.4 },
      survivalBest: { 'hanoi-old-quarter': 125 }, survivalHigh: { 'hanoi-old-quarter': 4560 },
      bestChain: { 'da-lat': 7 },
      raceBest: { 'hanoi-old-quarter': { timeSec: 63.2, course: 'c' } },
    };
    const rows = recordRows(s, name);
    const text = rows.map(r => `${r.label}|${r.value}`).join('\n');
    expect(text).toContain('5 stages');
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
    const asking = [...new Set(Object.values(GROUPS).flat())].filter(needsSkill);
    expect(asking).toEqual(['fight']);
  });
});
