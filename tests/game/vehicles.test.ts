import { describe, it, expect } from 'vitest';
import { VEHICLES, VEHICLE_IDS, crushes } from '../../src/game/vehicles';

describe('vehicles', () => {
  it('seven vehicles, each with its strengths and weaknesses', () => {
    expect(VEHICLE_IDS).toEqual(['scooter', 'sports', 'taxi', 'ambulance', 'icecream', 'truck', 'tank']);
    expect(VEHICLES.scooter).toMatchObject({ speed: 1.25, grip: 1.15, hearts: 3, power: 1, fireMul: 0.8 });
    expect(VEHICLES.sports).toMatchObject({ speed: 1.45, grip: 1.2, hearts: 2 });
    expect(VEHICLES.taxi).toMatchObject({ speed: 1, grip: 1, hearts: 5, power: 1, fireMul: 1 });
    expect(VEHICLES.ambulance).toMatchObject({ speed: 0.95, hearts: 4, healEverySec: 25 });
    expect(VEHICLES.icecream).toMatchObject({ speed: 0.9, hearts: 5, freeze: true });
    expect(VEHICLES.truck).toMatchObject({ speed: 0.95, hearts: 6, crushTier: 2 });
    expect(VEHICLES.tank).toMatchObject({ speed: 0.7, hearts: 8, power: 2, fireMul: 1.6, crushTier: 1 });
    // The fastest is the most fragile; the toughest is the slowest.
    const ids = [...VEHICLE_IDS];
    expect(ids.sort((a, b) => VEHICLES[b].speed - VEHICLES[a].speed)[0]).toBe('sports');
    expect(ids.sort((a, b) => VEHICLES[b].hearts - VEHICLES[a].hearts)[0]).toBe('tank');
  });

  it('only the truck and tank drive over monsters, and only small enough ones at speed', () => {
    expect(crushes('tank', 1, 6)).toBe(true);
    expect(crushes('tank', 2, 6)).toBe(false);
    expect(crushes('truck', 2, 6)).toBe(true);
    expect(crushes('truck', 3, 6)).toBe(false);
    expect(crushes('truck', 1, 2)).toBe(false);      // creeping along: no crush
    expect(crushes('taxi', 1, 10)).toBe(false);
  });
});
