import { describe, it, expect } from 'vitest';
import { defaultSave, type SavedPlace, type Settings } from '../../src/game/save';
import { CITIES } from '../../src/map/cities';
import { forFriends, placeChoices } from '../../src/scenes/friendsPlaces';
import { STRINGS } from '../../src/strings';

const home: SavedPlace = { id: 'place:22.6660,106.2580', name: STRINGS.myLocation, lat: 22.666, lon: 106.258 }, hue: SavedPlace = { id: 'place:16.4600,107.5900', name: 'Huế', lat: 16.46, lon: 107.59 };
const settings: Settings = { view: 'map', quest: 'classic' };
describe('where to play with friends', () => {
  it('your town, then places you played, then every city', () => {
    const c = placeChoices({ ...defaultSave(), places: [home, hue] }, { ...settings, home });
    expect(c.home).toEqual(home); expect(c.recent).toEqual([hue]); expect(c.cities.map(x => x.id)).toEqual(CITIES.map(x => x.id));
  });
  it('without a town of your own, what you played near you is among the others', () => {
    expect(placeChoices({ ...defaultSave(), places: [home, hue] }, settings)).toMatchObject({ home: undefined, recent: [home, hue] });
    expect(placeChoices(defaultSave(), settings).recent).toEqual([]);
  });
  it('friends see whose town it is, not “My location”; any other place keeps its name', () => {
    expect(forFriends(home, 'Lan')).toEqual({ ...home, name: 'Lan’s town' }); expect(forFriends(hue, 'Lan')).toBe(hue);
  });
});
