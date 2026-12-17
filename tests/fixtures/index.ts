import raw from './overpass-small.json';
import { parseOverpass } from '../../src/map/parseOverpass';

export const FIXTURE_BBOX = { south: 21.025, west: 105.846, north: 21.036, east: 105.857 };
export const fixtureJson: unknown = raw;
export const loadFixtureMap = () => parseOverpass(raw, FIXTURE_BBOX);
