import type { LatLon } from '../../map/types';
import type { Cover, Ground } from './houses';

/**
 * What houses typically look like in each place, for the 3D city. The map only has their outlines, so roofs, colours,
 * windows and floors come from here: the game's own cities each have a style, everywhere else gets its country's or region's.
 */
export type RoofKind = 'flat' | 'hip' | 'gable' | 'stepped' | 'mansard' | /** Several low roofs one behind the other, their eaves to the street. */ 'rows';
/** One kind of front. Window: [left, top, width, height] in a 64 px cell, one floor high. */
export type Face = {
  win: [number, number, number, number]; frame?: string; shutter?: string; balcony?: string; arch?: true;
  /** What the wall is made of (plaster if not given), and a strip of concrete between floors. */
  wall?: 'brick' | 'tiles' | 'wood' | 'stone' | 'timber' | 'earth'; band?: string; glass?: string;
};
export type TreeKind = 'round' | 'plane' | 'palm' | 'areca' | 'banana' | 'pine' | 'fir' | 'stonePine' | 'cypress' | 'blossom' | 'flame' | 'jacaranda' | 'olive';
/** How a house is built; each kind of house can differ from its city in any of these. */
type Build = {
  walls: string[]; roofs: string[]; /** How often each kind of roof comes (flat ones where a house is big or crooked). */ kinds: [RoofKind, number][];
  /** Metres up for each metre in, for sloping roofs. */ pitch: number; floors: [number, number];
  /** What covers the roof (red tiles if not given), how far it sticks out (m), and the colour of its ridge. */ cover?: Cover; eave?: number; ridge?: string;
  /** What the ground floor facing the street is, and how often it is that rather than somebody's home. */ shop?: Ground; shops?: number;
  /** On flat roofs; how often a tin roof covers half of it; and chimneys on the others. */ /** The colour of flat roofs; and how a sloping roof goes round a big or crooked block: a steep one with windows, or a slope of tiles. */ deck?: string; attic?: 'steep' | 'slope'; top?: 'tank' | 'solar' | 'barrel' | 'shed'; canopy?: number; chimney?: string;
  /** Built wall to wall, so its sides have no windows. */ row?: true;
  /** A tiled roof over the ground floor; a stone foot; tiles round the edge of a flat roof; how often it has real balconies, and flowers climbing over the front. */ porch?: true; stone?: true; skirt?: true; balconies?: number; vines?: number;
};
/** One of a city's kinds of house. `face`: which of the city's fronts it has; `min`, `max`: its size on the ground (m²); `where`: only in the old town, or only outside it. */
export type HouseType = Partial<Build> & { share: number; face?: number[]; min?: number; max?: number; where?: 'old' | 'new' };
export type CityStyle = Build & {
  /** Kinds of front, mixed. */ faces: Face[]; awnings: [string, string, string, string]; houses?: HouseType[];
  /** The ground between houses, where it isn't bare. */
  ground?: string; trees: [TreeKind, number][]; /** Share of the traffic that is on two wheels. */ bikes: number; lanterns?: true;
  /** Power poles with bundles of wires, street stalls under parasols, and what floats on the water. */ poles?: true; stalls?: true; boats?: 'sampan' | 'swan' | 'rowboat';
  /** Where the map lacks houses: how many rows more to stand behind those along the streets. */ packed?: number; /** An old town of footpaths, to be filled with houses all over: [lat, lon, reach in km]. */ medina?: [number, number, number]; /** Its maps know the big buildings but not the houses. */ patchy?: true;
  /** Hills on the horizon: how high (m), and how steep (0 rolling, 1 rocky peaks). */ hills?: [number, number];
};

const SHOP: CityStyle['awnings'] = ['#d84343', '#2e8b57', '#e0912f', '#3f6fb5'];
const f = (win: Face['win'], more: Omit<Face, 'win'> = {}): Face => ({ win, ...more });
const TALL: Face['win'] = [22, 10, 20, 40], WIDE: Face['win'] = [10, 18, 44, 26], MID: Face['win'] = [19, 14, 26, 30], SMALL: Face['win'] = [23, 20, 18, 20], BAND: Face['win'] = [0, 14, 64, 36];
const IRON = '#2f3237', WHITE = '#fbf8f0';

/** For the famous cities' own styles. */
export const FACES = { f, TALL, WIDE, MID, SMALL, BAND, IRON, WHITE };
export const km = (p: LatLon, lat: number, lon: number) => Math.hypot((p.lat - lat) * 110.5, (p.lon - lon) * 111.3 * Math.cos((p.lat * Math.PI) / 180));

export const STYLE = {
  // ── Vietnam ──
  /** Narrow tube houses: ochre and pastel, green French shutters, balconies; terraces with water tanks, tin and tile roofs. */
  hanoi: {
    walls: ['#e8c37a', '#f0d9a0', '#e6b566', '#dfe3d0', '#c9dcd6', '#f2e6d0', '#e7c9b0', '#d9a85c'], roofs: ['#a8432f', '#8f4a3a', '#4f7d9c', '#a33f33', '#7c8a90'], kinds: [['flat', 6], ['gable', 3]], pitch: 0.35, floors: [2, 4], shop: 'sign', shops: 0.75, row: true, cover: 'tin', balconies: 0.75, canopy: 0.5, eave: 0.35,
    faces: [f(TALL, { shutter: '#3f7d5b', balcony: IRON }), f(MID, { shutter: '#4a8a68' }), f(WIDE, { balcony: '#6d7a80', band: '#ffffff' })],
    houses: [
      { share: 6, face: [0, 1, 2] },
      // The old merchants' houses: low, with brown tiles.
      { share: 3, max: 240, floors: [0, 1], kinds: [['rows', 1]], pitch: 0.6, cover: 'yinyang', roofs: ['#b5806a', '#a5796a', '#bd8a70'], walls: ['#e6b95f', '#e9cf94', '#d9a85c', '#e8dcc0'], face: [1], balconies: 0, eave: 0.7 },
      // French villas: yellow, green shutters, a hipped roof.
      { share: 2, min: 130, max: 420, floors: [1, 2], kinds: [['hip', 1]], pitch: 0.7, cover: 'tiles', roofs: ['#a8472f', '#96432f'], walls: ['#eec25e', '#f0cd7a'], face: [0], shops: 0.2, balconies: 0.2, eave: 0.7, row: undefined },
    ],
    awnings: ['#c0392b', '#2e7d4f', '#d98e2b', '#2f5f9e'], top: 'tank', trees: [['plane', 6], ['round', 2], ['flame', 2]], bikes: 0.8, poles: true, stalls: true, boats: 'swan', packed: 3, patchy: true,
  },
  /** One or two floors of deep yellow plaster under dark tiles, brown wooden shutters, silk lanterns over the streets. */
  hoian: {
    walls: ['#f7bd2f', '#f3b02a', '#f9c84a', '#f5b93c', '#efa62c', '#fad267'], roofs: ['#b98a72', '#a88470', '#c4927a', '#a08a74', '#a89c78'], kinds: [['rows', 1]], pitch: 0.58, floors: [0, 1], cover: 'yinyang', ridge: '#cbbfa8', eave: 0.85, row: true, shop: 'wood', shops: 0.92, porch: true, vines: 0.45,
    faces: [f(MID, { shutter: '#5e3a22', frame: '#5e3a22' }), f(TALL, { shutter: '#3f7468', frame: '#7a5434' }), f([6, 10, 52, 42], { frame: '#5a3a22', wall: 'wood', glass: '#3a281c' }), f(TALL, { shutter: '#3f7d5b', balcony: IRON, frame: WHITE, arch: true }), f(WIDE, { balcony: '#8fa3a8', band: '#ffffff' })],
    houses: [
      { share: 6, where: 'old', face: [0, 1] },
      // All of dark wood upstairs, with a gallery over the street.
      { share: 3, where: 'old', floors: [1, 1], walls: ['#a8744a', '#96653f', '#b5804f'], face: [2], balconies: 0.7, vines: 0.2 },
      // French shophouses: two floors, arched windows, iron balconies.
      { share: 2, where: 'old', floors: [1, 1], face: [3], porch: undefined, balconies: 0.8, kinds: [['hip', 1], ['rows', 2]], pitch: 0.5 },
      // Assembly halls and temples: broad, low, bright tiles.
      { share: 3, where: 'old', min: 260, floors: [0, 0], walls: ['#e9a48c', '#f5c04a', '#f2d9b0'], roofs: ['#b5653f', '#a85c3c'], ridge: '#4f9a86', pitch: 0.8, kinds: [['hip', 1], ['rows', 3]], face: [0], skirt: true, porch: undefined, eave: 1.3, vines: 0 },
      // Round the old town: today's town houses, many of them yellow too.
      { share: 5, where: 'new', walls: ['#f8cd5c', '#f5dfa8', '#f3e8cf', '#f7c24a', '#dfe6dc'], roofs: ['#a8553c', '#9c4a36', '#7c8a90'], kinds: [['flat', 4], ['gable', 3]], pitch: 0.4, floors: [1, 3], cover: 'tin', ridge: undefined, eave: 0.4, shop: 'sign', shops: 0.6, porch: undefined, face: [3, 4], balconies: 0.8, top: 'tank', canopy: 0.5, vines: 0.25 },
      { share: 4, where: 'new', max: 260, floors: [0, 1], roofs: ['#b5613f', '#a8563a', '#9c5a40'], cover: 'tiles', ridge: undefined, kinds: [['gable', 2], ['hip', 2]], pitch: 0.55, shops: 0.3, porch: undefined, face: [0, 1], row: undefined },
    ],
    awnings: ['#8c2f22', '#6b4326', '#b5482f', '#3f6b52'], ground: '#d9cfa4', trees: [['areca', 4], ['round', 3], ['palm', 2], ['banana', 2], ['flame', 1]], bikes: 0.95, lanterns: true, stalls: true, boats: 'sampan',
  },
  /** After photos of the city: narrow white, grey and pastel houses wall to wall, flat roofs with tanks and tin; low homes under grey and rusty tin down the alleys; offices and hotels between. */
  saigon: {
    walls: ['#fbfaf5', '#f4f4ef', '#fbf0d4', '#fdfbf5', '#e8eef0', '#fbe09a', '#b4e2ea', '#f9c6b2', '#cdeacb', '#f4d8b6', '#9ed3ea'], roofs: ['#9aa1a2', '#878f93', '#a3563f', '#6b93ab', '#8f5444', '#7fa08e'], kinds: [['flat', 8], ['gable', 2]], pitch: 0.28, floors: [1, 4], shop: 'sign', shops: 0.75, row: true, cover: 'tin', balconies: 0.75, canopy: 0.6, eave: 0.35, deck: '#d8d5cb',
    faces: [f(BAND, { band: '#f4f6f7', glass: '#4f87a6' }), f(WIDE, { balcony: '#9aa6ab', band: '#ffffff', frame: WHITE }), f([6, 8, 52, 46], { glass: '#5fa0bd', frame: '#dfe8ec' }), f(TALL, { shutter: '#5a8f7a', frame: WHITE, arch: true }), f(MID, { frame: WHITE, band: '#fffaf0' }), f(MID, { frame: '#7d8a90', glass: '#4f6f80' })],
    houses: [
      // The tube houses.
      { share: 7, max: 330, face: [1, 1, 4, 5] },
      // Down the alleys: one or two low floors under tin, grey or gone rusty.
      { share: 3, max: 180, floors: [0, 1], kinds: [['gable', 1]], roofs: ['#9aa1a2', '#8c8f8c', '#a3563f', '#8a4a3a', '#b0683f', '#7a8488'], face: [4, 5], balconies: 0.15, canopy: 0 },
      // Offices and hotels: white and cream with rows of windows, some all glass.
      { share: 6, min: 220, floors: [3, 5], kinds: [['flat', 1]], walls: ['#f4f3ee', '#ece4d2', '#e3e7e8', '#f0e6cc', '#d5dcdf'], face: [1, 4, 5, 0], row: undefined, balconies: 0.1, canopy: 0 },
      { share: 2, min: 400, floors: [4, 5], kinds: [['flat', 1]], walls: ['#dfe8ec', '#cfd8dc', '#b9cdd6'], face: [0, 2], row: undefined, balconies: 0, canopy: 0 },
      // French buildings: cream and yellow, tiled.
      { share: 1, min: 150, floors: [1, 2], kinds: [['hip', 1]], pitch: 0.55, cover: 'tiles', roofs: ['#b5563a', '#a84c34'], walls: ['#f3d488', '#f5e6c0'], face: [3], row: undefined, balconies: 0.3 },
    ],
    awnings: ['#e53935', '#00897b', '#fb8c00', '#1e63c4'], top: 'tank', ground: '#c4c0b2', trees: [['plane', 6], ['palm', 2], ['flame', 2]], bikes: 0.85, poles: true, stalls: true, boats: 'sampan', packed: 4, patchy: true,
  },
  /** After photos of the town: small white, cream and pastel houses close together all over the hills; flat roofs, grey tin, dark slate and faded orange tiles; pines between. */
  dalat: {
    walls: ['#f5f4ef', '#f4ecd8', '#f7f6f2', '#bfdcec', '#f6dd90', '#c4e3cd', '#f3c4b8', '#e4e6e5', '#f0d9b4'], roofs: ['#9aa1a2', '#878f93', '#aeb3b2', '#a3685a', '#55606b', '#6d8fa6', '#6f9080'], kinds: [['gable', 4], ['hip', 2], ['flat', 2]], pitch: 0.32, floors: [0, 3], shop: 'sign', shops: 0.65, row: true, cover: 'tin', balconies: 0.6, canopy: 0.5, eave: 0.35, deck: '#b9b6ae',
    faces: [f(WIDE, { balcony: '#9aa6ab', band: '#ffffff', frame: WHITE }), f(MID, { frame: WHITE, band: '#fffaf0' }), f(MID, { frame: '#7a4a30' }), f(TALL, { shutter: '#7a4a30', frame: WHITE }), f(TALL, { frame: WHITE, arch: true })],
    houses: [
      // The town: narrow, white and pastel, under tin or a flat roof with a tank.
      { share: 7, max: 330, face: [0, 1, 1, 2] },
      // Older homes: low and broad, a gentle roof of weathered orange-brown tiles with deep eaves.
      { share: 4, max: 420, walls: ['#f3e6c4', '#f5efdf', '#efe0b8', '#f4f1e8'], roofs: ['#a9714f', '#9c654a', '#b27a55', '#946352'], kinds: [['hip', 5], ['gable', 3]], pitch: 0.52, floors: [0, 1], cover: 'tiles', eave: 0.9, shops: 0.15, row: undefined, stone: true, face: [2, 3], balconies: 0.35, vines: 0.3, canopy: 0 },
      // Newer villas and guest houses: white, with a steep roof of dark slate.
      { share: 2, max: 420, walls: ['#fbfaf6', '#f6f3ea', '#f3efe0'], roofs: ['#4b5058', '#565b62', '#5f5552'], kinds: [['gable', 5], ['hip', 2]], pitch: 0.85, floors: [1, 2], cover: 'slate', eave: 0.6, shops: 0.2, row: undefined, face: [1, 4], balconies: 0.5, canopy: 0 },
      // The French villas: yellow plaster, brown shutters, steep tiles, a chimney.
      { share: 1, min: 90, max: 420, walls: ['#f2d58c', '#f3dfa8'], roofs: ['#9c5642', '#8f5040'], kinds: [['hip', 1], ['gable', 1]], pitch: 0.95, floors: [1, 1], cover: 'tiles', eave: 0.8, shops: 0, row: undefined, stone: true, chimney: '#a08672', face: [3], balconies: 0.1, vines: 0.5, canopy: 0 },
      // Hotels and schools: big, white and cream, rows of windows, some with tiles round the roof.
      { share: 9, min: 300, walls: ['#f7f6f1', '#f5edd6', '#f3e7c6'], floors: [2, 4], kinds: [['hip', 2], ['flat', 1]], pitch: 0.5, cover: 'tiles', roofs: ['#a5604a', '#8a5a4c', '#5a5c62'], skirt: true, row: undefined, shops: 0.3, face: [1, 1, 4], balconies: 0.3, eave: 0.8 },
    ],
    awnings: ['#b0413a', '#2f7d5e', '#d98e2b', '#2f5f9e'], top: 'tank', ground: '#8fa468', trees: [['pine', 9], ['fir', 1], ['round', 2], ['blossom', 1]], bikes: 0.7, poles: true, stalls: true, boats: 'swan', hills: [130, 0], packed: 3, patchy: true,
  },
  /** Mekong delta: low bright shophouses, tin roofs in red and blue, palms. */
  cantho: {
    walls: ['#f3d9a4', '#bfe0dc', '#f2c6b4', '#e9ecd9', '#a9d3dd', '#f6e7bf'], roofs: ['#a5503f', '#5f8aa3', '#9aa1a2', '#8c9396', '#a8604a'], kinds: [['gable', 5], ['flat', 5]], pitch: 0.32, floors: [1, 2], shop: 'sign', shops: 0.75, row: true, cover: 'tin', balconies: 0.75, canopy: 0.5, eave: 0.35,
    faces: [f(WIDE, { balcony: '#8fa3a8' }), f(MID, { shutter: '#4c8f9a' }), f(WIDE, { band: '#ffffff' })],
    houses: [{ share: 6 }, { share: 3, max: 220, floors: [0, 0], kinds: [['gable', 3], ['hip', 1]], pitch: 0.5, row: undefined, shops: 0.4, eave: 0.8 },
      // Hotels, schools and offices.
      { share: 8, min: 300, walls: ['#f7f6f1', '#f5edd6', '#f0e4c6', '#e6ebec'], floors: [2, 4], kinds: [['flat', 2], ['hip', 1]], cover: 'tiles', roofs: ['#b5613f', '#a8563a'], pitch: 0.45, row: undefined, shops: 0.3, balconies: 0.2, canopy: 0 }],
    awnings: ['#d84343', '#1f8f8a', '#efaa2e', '#2f6fb5'], top: 'tank', ground: '#a9b886', trees: [['palm', 5], ['banana', 3], ['areca', 2], ['round', 2]], bikes: 0.85, poles: true, stalls: true, boats: 'sampan', deck: '#cbc7bc', packed: 3, patchy: true,
  },
  /** Mountain town: plain low houses, grey fibre-cement and rusty tin, some stone and earth walls. */
  hagiang: {
    walls: ['#e8dfc8', '#f0d9a0', '#cfdccf', '#e3c79a', '#e6d3b0', '#cddad8'], roofs: ['#8b9196', '#4f7a94', '#a04c3c', '#6f7d86'], kinds: [['gable', 5], ['flat', 4]], pitch: 0.35, floors: [0, 2], shop: 'sign', shops: 0.75, row: true, cover: 'tin', balconies: 0.75, canopy: 0.5, eave: 0.35,
    faces: [f(MID, { shutter: '#6b4a30' }), f(WIDE, { band: '#eef0ea', balcony: '#8fa3a8' }), f(SMALL, { wall: 'earth', frame: '#5a3a24' })],
    houses: [
      { share: 6, face: [0, 1] },
      // The hill people's houses: thick walls of rammed earth on a stone foot, under grey tiles.
      { share: 3, max: 260, floors: [0, 1], walls: ['#cf9f63', '#c49358', '#d6ab70'], roofs: ['#a39a92', '#958c86', '#aca096'], cover: 'yinyang', kinds: [['gable', 1]], pitch: 0.7, eave: 1, face: [2], shops: 0.05, row: undefined, stone: true, balconies: 0 },
    ],
    awnings: ['#a83e34', '#3f7a58', '#c78a35', '#47709a'], top: 'tank', ground: '#9db873', trees: [['fir', 3], ['blossom', 3], ['banana', 2], ['round', 3]], bikes: 0.8, poles: true, stalls: true, hills: [230, 1], packed: 1, patchy: true,
  },
  vietnam: {
    walls: ['#f0d9a0', '#e8c37a', '#cfe0da', '#f2e6d0', '#f0cdb4', '#e9ecee'], roofs: ['#b5482f', '#4f7d9c', '#8c9ba3', '#a8553c'], kinds: [['flat', 5], ['gable', 4]], pitch: 0.35, floors: [1, 3], shop: 'sign', shops: 0.75, row: true, cover: 'tin', balconies: 0.75, canopy: 0.5, eave: 0.35,
    faces: [f(TALL, { balcony: IRON }), f(MID, { shutter: '#4a8a68' }), f(WIDE, { balcony: '#8fa3a8', band: '#ffffff' })],
    houses: [{ share: 6 }, { share: 3, max: 260, floors: [0, 1], cover: 'tiles', roofs: ['#b5613f', '#a8563a'], kinds: [['gable', 2], ['hip', 1]], pitch: 0.55, face: [1], shops: 0.4, eave: 0.7, row: undefined },
      { share: 8, min: 300, walls: ['#f7f6f1', '#f5edd6', '#f0e4c6', '#e6ebec'], floors: [2, 4], kinds: [['flat', 2], ['hip', 1]], cover: 'tiles', roofs: ['#b5613f', '#a8563a'], pitch: 0.45, row: undefined, shops: 0.3, balconies: 0.2, canopy: 0 }],
    awnings: SHOP, top: 'tank', ground: '#c9cc94', trees: [['round', 4], ['areca', 3], ['palm', 3], ['flame', 2]], bikes: 0.8, poles: true, stalls: true, boats: 'sampan', deck: '#cbc7bc', packed: 2, patchy: true,
  },
  // ── Europe ──
  /** Canal houses: dark brick, tall white-framed windows, stepped and pointed gables. */
  amsterdam: { walls: ['#b5705a', '#96594a', '#c98a70', '#8a6458', '#e6dac6', '#a86a52', '#7d7672', '#d9b79a', '#efe8da'], roofs: ['#c96a42', '#77696a', '#8b7d78', '#b5563a', '#6f7478'], kinds: [['stepped', 5], ['gable', 5]], pitch: 1.35, floors: [2, 4], faces: [f(TALL, { frame: WHITE, wall: 'brick' }), f([17, 10, 30, 40], { frame: WHITE, wall: 'brick' }), f(TALL, { frame: WHITE, shutter: '#2f5d46', wall: 'brick' })], awnings: ['#1f3d2f', '#7a1f1f', '#22314f', '#c98a2e'], chimney: '#7b4b3a', attic: 'slope', trees: [['plane', 1]], row: true, shops: 0.35, boats: 'rowboat', bikes: 0.7 },
  /** Fronts of painted tiles in blue, green and yellow, or pink and white plaster; iron balconies, orange roofs. */
  lisbon: { walls: ['#f4f1e8', '#f3d98a', '#f0b9a6', '#a9c8e0', '#f7f3ea', '#b9d8c2', '#eec27a', '#8fb4d6'], roofs: ['#cf6236', '#c4582f', '#d97a4a', '#b9502f'], kinds: [['hip', 7], ['gable', 3]], pitch: 0.45, floors: [2, 4], faces: [f(TALL, { frame: WHITE, balcony: IRON, wall: 'tiles' }), f(TALL, { frame: WHITE, balcony: IRON }), f(MID, { frame: '#e9e2d2', wall: 'tiles' })], awnings: ['#1f5a8c', '#a8352c', '#2c6b4a', '#d49a2f'], chimney: '#efe6d6', attic: 'slope', trees: [['plane', 3], ['round', 2], ['blossom', 2], ['olive', 1]], row: true, shops: 0.5, eave: 0.35, bikes: 0.1 },
  /** Cream limestone, tall shutters and iron balconies under grey zinc mansards. */
  france: { walls: ['#efe3c8', '#e9dbbd', '#f3e9d4', '#e4d5b7', '#f0e6d2'], roofs: ['#6f7d8a', '#7d8a96', '#5f6c79'], kinds: [['mansard', 8], ['hip', 2]], pitch: 0.7, floors: [3, 4], faces: [f(TALL, { shutter: '#e8e6df', balcony: IRON }), f(TALL, { balcony: IRON, band: '#fffaf0' }), f(TALL, { shutter: '#b9c4c9', wall: 'stone' })], awnings: ['#8c1f28', '#1f4a3a', '#22345c', '#b58a2e'], chimney: '#b5654a', attic: 'steep', trees: [['plane', 1]], row: true, cover: 'slate', shops: 0.6, balconies: 0.25, bikes: 0.25 },
  /** Pale limestone and faded ochre, soft blue-grey and green shutters, low roofs of terracotta; plane trees and cypresses. */
  southFrance: { walls: ['#efe2c6', '#f3e8d0', '#e9d5b0', '#f0d8b8', '#e8cdb0', '#f5eddc', '#e6c4a0'], roofs: ['#c47a56', '#b86c4a', '#cc8a66', '#ae6446'], kinds: [['hip', 6], ['gable', 4]], pitch: 0.36, floors: [2, 4], cover: 'yinyang', faces: [f(TALL, { shutter: '#8fa6b0', frame: '#f7f0e0' }), f(TALL, { shutter: '#8a9f86', frame: '#f7f0e0', balcony: IRON }), f(TALL, { shutter: '#b8b2a4', wall: 'stone' })], awnings: ['#8c3a2f', '#e6dcc4', '#4a6b78', '#c98a2e'], chimney: '#c98a6a', attic: 'slope', trees: [['plane', 6], ['cypress', 2], ['stonePine', 2], ['olive', 1]], row: true, shops: 0.55, eave: 0.4, balconies: 0.2, vines: 0.08, bikes: 0.3 },
  mediterranean: { walls: ['#e8a867', '#dd8a5a', '#f0c98a', '#e9b98f', '#f3e0bd', '#d9785a', '#ecd3a0'], roofs: ['#c0613c', '#b8583a', '#cb7450', '#a9543a'], kinds: [['hip', 6], ['gable', 3], ['flat', 1]], pitch: 0.38, floors: [2, 4], faces: [f(TALL, { shutter: '#4f7355' }), f(MID, { shutter: '#7a5638', wall: 'stone' }), f(TALL, { balcony: IRON, arch: true })], awnings: ['#a8352c', '#e6dcc4', '#3f6b4a', '#c98a2e'], chimney: '#c98a6a', attic: 'slope', trees: [['stonePine', 4], ['cypress', 3], ['olive', 3], ['plane', 2]], row: true, shops: 0.5, eave: 0.5, vines: 0.12, bikes: 0.45 },
  greece: { walls: ['#fbfaf5', '#f3efe4', '#f5e6c8', '#fbfaf5', '#ecdcc0'], roofs: ['#c0613c', '#b8583a'], kinds: [['flat', 9], ['hip', 1]], pitch: 0.35, floors: [1, 4], faces: [f(MID, { shutter: '#2f6fae' }), f(WIDE, { balcony: '#c9cfd2', band: '#ffffff' }), f(TALL, { shutter: '#3f7fb5', arch: true })], awnings: ['#2f6fae', '#ffffff', '#3b82b8', '#d49a2f'], top: 'solar', trees: [['olive', 4], ['cypress', 3], ['stonePine', 2]], balconies: 0.6, shops: 0.4, vines: 0.3, canopy: 0, bikes: 0.4 },
  centralEurope: { walls: ['#f0dca6', '#e8c9b0', '#d5dfc8', '#f2e8d2', '#e3b79c', '#cfd9de', '#ecd07f'], roofs: ['#b04a30', '#a8432e', '#c25b3a', '#7d4438'], kinds: [['gable', 6], ['hip', 4]], pitch: 1.05, floors: [2, 4], faces: [f(TALL, { frame: WHITE, band: '#fffaf0' }), f(MID, { frame: WHITE }), f(TALL, { frame: WHITE, arch: true })], awnings: ['#8c1f28', '#2c5a40', '#c98a2e', '#2f4a7a'], chimney: '#a8654a', attic: 'slope', trees: [['plane', 3], ['round', 3], ['fir', 1]], row: true, shops: 0.45, bikes: 0.3 },
  /** Brick and pale stone terraces, sash windows, slate roofs and rows of chimneys. */
  britain: { walls: ['#a8604a', '#94523f', '#b9785c', '#d9ceb8', '#7f4a3c', '#e8dfcc', '#a99a86'], roofs: ['#4f565e', '#5b636b', '#474d54', '#6a5a52'], kinds: [['gable', 7], ['flat', 2], ['hip', 1]], pitch: 0.95, floors: [2, 3], faces: [f([20, 11, 24, 36], { frame: WHITE, wall: 'brick' }), f(TALL, { frame: WHITE, wall: 'stone' }), f(MID, { frame: WHITE, wall: 'brick', band: '#efe6d6' })], awnings: ['#1b2f4f', '#7a1f1f', '#1f4a33', '#222222'], chimney: '#8a4f3c', attic: 'slope', trees: [['plane', 3], ['round', 3]], row: true, cover: 'slate', shops: 0.4, eave: 0.15, bikes: 0.15 },
  nordic: { walls: ['#c8553d', '#e0a43a', '#d98a4a', '#e9d9b0', '#b5473a', '#7f9fb0', '#e6c06a'], roofs: ['#b5502f', '#4a4f55', '#a8432e', '#5a6067'], kinds: [['gable', 6], ['mansard', 2], ['hip', 2]], pitch: 1.1, floors: [2, 4], faces: [f(MID, { frame: WHITE }), f([15, 12, 34, 32], { frame: WHITE }), f(TALL, { frame: WHITE })], awnings: ['#a8352c', '#24415f', '#3f6b4a', '#e0a43a'], chimney: '#8a4f3c', attic: 'slope', trees: [['round', 3], ['fir', 3], ['plane', 1]], row: true, shops: 0.35, boats: 'rowboat', bikes: 0.6 },
  turkey: { walls: ['#e9cfa6', '#c98f6a', '#f0e2c4', '#d9b48a', '#b9776a', '#e6d9c0'], roofs: ['#b5583a', '#a84f36', '#c26a48'], kinds: [['hip', 6], ['flat', 3], ['gable', 1]], pitch: 0.42, floors: [2, 4], faces: [f(TALL, { frame: '#6b4a34', wall: 'wood' }), f(TALL, { frame: WHITE, balcony: IRON }), f(MID, { arch: true })], awnings: ['#a8352c', '#1f6f78', '#d49a2f', '#7a2f4a'], top: 'solar', attic: 'slope', trees: [['plane', 4], ['cypress', 3], ['stonePine', 1]], row: true, shops: 0.6, eave: 0.7, bikes: 0.2 },
  // ── Asia ──
  /** Low houses of dark wood and pale plaster under grey tiles; small modern blocks between. */
  japan: { walls: ['#6b5040', '#8a6b52', '#ece7db', '#d8d2c4', '#54443a', '#e6e2d8', '#b9b2a4'], roofs: ['#4d555c', '#5a626a', '#434a52', '#687078'], kinds: [['gable', 5], ['hip', 3], ['flat', 2]], pitch: 0.6, floors: [1, 2], faces: [f([8, 14, 48, 32], { frame: '#4a382c', wall: 'wood', glass: '#e8dcc0' }), f(WIDE, { balcony: '#c9ced1' }), f(MID, { band: '#f2f0ea' }), f(MID, { wall: 'tiles', frame: '#e6e2d8' })], houses: [
    // Small houses: pale plaster and siding, some still of dark wood; bigger ones are blocks of flats and offices.
    { share: 6, max: 260, face: [1, 2, 3], walls: ['#efeae0', '#ded7c9', '#d2cfc6', '#c9b79f', '#e8e4da', '#b7b3aa'] },
    { share: 3, max: 260, face: [0], walls: ['#6b5040', '#8a6b52', '#7a5a44', '#ece7db'] },
    { share: 8, min: 220, floors: [3, 5], kinds: [['flat', 1]], face: [1, 2, 3], attic: undefined, walls: ['#e9e4d8', '#d6d3ca', '#c9c5ba', '#cbb79f', '#dfe2e0'], row: undefined, porch: undefined, shops: 0.5, balconies: 0.2 },
  ], deck: '#b9bcba', awnings: ['#28406b', '#8c2f2a', '#4a382c', '#e6e2d8'], attic: 'slope', trees: [['blossom', 4], ['round', 3], ['stonePine', 3]], cover: 'slate', shop: 'sign', shops: 0.35, porch: true, eave: 0.8, poles: true, bikes: 0.35 },
  eastAsia: { walls: ['#d9dcdc', '#c9b9a4', '#e6e0d4', '#b9c4c8', '#d6c3b0', '#cfd6d2', '#c2a592'], roofs: ['#5b7f73', '#7d8a90', '#8c5a48'], kinds: [['flat', 8], ['gable', 1], ['hip', 1]], pitch: 0.5, floors: [3, 5], faces: [f(WIDE, { balcony: '#a3adb1', band: '#e9ecec' }), f(BAND, { glass: '#5d8ba3', band: '#eef1f2' }), f(MID, { wall: 'tiles' })], awnings: ['#d32f2f', '#f2b705', '#00796b', '#1e63c4'], top: 'shed', trees: [['plane', 5], ['round', 3], ['blossom', 2]], row: true, cover: 'yinyang', shop: 'sign', shops: 0.8, balconies: 0.3, eave: 0.7, bikes: 0.35, ground: '#c8c6bc', packed: 2 },
  /** Pastel shophouses with arcades of shutters; orange tiles, palms. */
  southeastAsia: { walls: ['#f6d9a8', '#bfe3d4', '#f4c3b4', '#c4d9ee', '#f7efd8', '#e8d2ea', '#f3cf7a'], roofs: ['#c9602f', '#b5502f', '#4f7f5f', '#d07a3a'], kinds: [['gable', 5], ['flat', 4], ['hip', 1]], pitch: 0.55, floors: [1, 3], faces: [f(TALL, { shutter: '#3f7f8a', arch: true }), f(TALL, { shutter: '#5a8f5f', frame: WHITE }), f(WIDE, { balcony: '#a3adb1' })], awnings: ['#e0662f', '#00897b', '#d6336c', '#2f6fb5'], top: 'tank', trees: [['palm', 4], ['round', 3], ['banana', 2], ['flame', 2]], row: true, shop: 'sign', shops: 0.7, balconies: 0.4, canopy: 0.4, eave: 0.6, poles: true, stalls: true, boats: 'sampan', bikes: 0.55, ground: '#c9c5aa', packed: 2 },
  india: { walls: ['#e08f6a', '#d97b5c', '#f0c48a', '#e9d3a8', '#a9cfd6', '#e6a98a', '#f2e2c2'], roofs: ['#b5654a', '#9c5a44'], kinds: [['flat', 9], ['gable', 1]], pitch: 0.4, floors: [1, 3], faces: [f(TALL, { arch: true, frame: '#fff1de' }), f(MID, { arch: true, balcony: '#f2dcc0' }), f(WIDE, { balcony: '#c7a58a', band: '#fff1de' })], awnings: ['#e0662f', '#1f8f6a', '#d6336c', '#f0b429'], top: 'tank', trees: [['round', 4], ['palm', 3], ['flame', 3]], row: true, shop: 'sign', shops: 0.7, balconies: 0.6, poles: true, stalls: true, bikes: 0.65, ground: '#cdbfa2', packed: 4 },
  nepal: { walls: ['#a5543c', '#b5654a', '#94483a', '#e6d3b0', '#c27a5a', '#d9a07a'], roofs: ['#8f4433', '#7a3d30', '#9aa3a6'], kinds: [['flat', 6], ['hip', 2], ['gable', 2]], pitch: 0.6, floors: [2, 4], faces: [f(MID, { frame: '#4a2f22', wall: 'brick' }), f(TALL, { frame: '#4a2f22', wall: 'brick', balcony: '#4a2f22' }), f(WIDE, { band: '#efe0c8' })], awnings: ['#c0392b', '#2f6fb5', '#e0a42f', '#2e8b57'], top: 'tank', trees: [['round', 4], ['fir', 3], ['blossom', 1]], row: true, shop: 'sign', shops: 0.65, eave: 0.8, poles: true, stalls: true, hills: [240, 0.7], bikes: 0.6, ground: '#c4bca6', packed: 3 },
  /** North Africa and the Middle East: flat-roofed, sand and rose, small arched windows. */
  desert: { walls: ['#dba673', '#cf8f66', '#e6c497', '#d99a78', '#ecd6b0', '#c98264'], roofs: ['#b98a62'], kinds: [['flat', 1]], pitch: 0.3, floors: [1, 3], faces: [f(SMALL, { arch: true, frame: '#7a5638' }), f(SMALL, { frame: '#3f7f7a' }), f([22, 14, 20, 30], { arch: true, balcony: '#7a5638' })], awnings: ['#a8452c', '#2f7f78', '#d49a2f', '#e6d3a8'], top: 'shed', trees: [['palm', 5], ['olive', 2], ['cypress', 1]], row: true, shops: 0.4, stalls: true, bikes: 0.3, packed: 2 },
  africa: { walls: ['#ecd9b4', '#f3efe2', '#d9b98a', '#a9cbb8', '#f0c98a', '#d8dcd6'], roofs: ['#a8553c', '#8f9a9e', '#4f8a6a', '#b5654a'], kinds: [['flat', 6], ['gable', 3], ['hip', 1]], pitch: 0.4, floors: [1, 4], faces: [f(WIDE, { band: '#ffffff' }), f(MID, { frame: WHITE }), f(WIDE, { balcony: '#c9ced1' })], awnings: ['#e0662f', '#2e8b57', '#f0b429', '#2f6fb5'], top: 'tank', trees: [['flame', 3], ['palm', 3], ['round', 3]], shop: 'sign', shops: 0.6, cover: 'tin', eave: 0.5, stalls: true, bikes: 0.25, ground: '#d2b896', packed: 3 },
  // ── The Americas and Oceania ──
  /** Brick walk-ups with iron fire escapes, flat roofs with wooden water towers. */
  northAmerica: { walls: ['#9c4f3a', '#8a4634', '#b5654a', '#c9b69a', '#74443a', '#d9cbb0', '#a86a50'], roofs: ['#6a6f73', '#5a5f63'], kinds: [['flat', 9], ['gable', 1]], pitch: 0.7, floors: [2, 5], faces: [f(MID, { frame: '#f0e8d8', wall: 'brick', balcony: '#23262a' }), f([18, 12, 28, 34], { frame: '#efe6d6', wall: 'brick' }), f(WIDE, { wall: 'stone', band: '#e6dcc8' })], awnings: ['#1f4a33', '#8c1f28', '#22345c', '#222222'], top: 'barrel', trees: [['plane', 4], ['round', 3]], row: true, shops: 0.4, bikes: 0.12 },
  /** Florida, California, Texas, Hawaii: low, white and pastel stucco, flat roofs or red tiles, palms. */
  sunbelt: { walls: ['#f8f4e8', '#f3e6cc', '#f6dcc8', '#e8efe6', '#d8e8ea', '#efe0c0', '#fbf8f0', '#e6d2b4'], roofs: ['#b8694a', '#a89c8c', '#8f8a82', '#c47a58'], kinds: [['flat', 6], ['hip', 4]], pitch: 0.36, floors: [0, 2], cover: 'tiles', faces: [f(WIDE, { band: '#ffffff', frame: WHITE }), f(MID, { frame: WHITE }), f(BAND, { band: '#fbf8f0', glass: '#6fa3b5' })], houses: [{ share: 7, max: 450, face: [0, 1] }, { share: 5, min: 300, floors: [2, 5], kinds: [['flat', 1]], face: [0, 2], shops: 0.4 }], awnings: ['#e07a5f', '#3f8f8a', '#f2b84a', '#4a7ba6'], deck: '#d9d4c8', trees: [['palm', 7], ['round', 3]], shops: 0.4, eave: 0.6, balconies: 0.25, bikes: 0.05 },
  /** Colonial towns: strong colours, wooden balconies, low tiled roofs. */
  latin: { walls: ['#f3e7cf', '#e9d3a6', '#c98a68', '#f0c878', '#b5735a', '#dfe0d2', '#e0a184', '#9fc0c6', '#f7f0e0', '#d96f4e'], roofs: ['#b5583a', '#a84f36', '#c26a48'], kinds: [['flat', 5], ['gable', 3], ['hip', 2]], pitch: 0.4, floors: [1, 2], faces: [f(TALL, { frame: WHITE, balcony: '#6b4326' }), f(TALL, { frame: WHITE, shutter: '#4a6b52' }), f(MID, { frame: WHITE, arch: true })], awnings: ['#d6336c', '#00897b', '#f0a42f', '#2f6fb5'], top: 'tank', trees: [['palm', 4], ['flame', 3], ['round', 3]], row: true, shops: 0.4, balconies: 0.3, eave: 0.7, vines: 0.15, poles: true, bikes: 0.25, ground: '#cfc3a8', packed: 3 },
  australia: { walls: ['#a8604a', '#e9dfc8', '#cfd8d6', '#c98a6a', '#f0e6d2', '#94a8ad'], roofs: ['#8f9aa0', '#a8503c', '#6f7b82', '#4f6a5a'], kinds: [['gable', 5], ['hip', 3], ['flat', 2]], pitch: 0.6, floors: [1, 2], faces: [f(TALL, { frame: WHITE, wall: 'brick', balcony: '#f4f2ea' }), f(MID, { frame: WHITE, wall: 'brick' }), f(WIDE, { band: '#ffffff' })], awnings: ['#1f4a33', '#8c1f28', '#22345c', '#c98a2e'], chimney: '#94523f', attic: 'slope', trees: [['round', 5], ['palm', 1], ['blossom', 1]], cover: 'tin', shops: 0.35, porch: true, eave: 0.6, bikes: 0.12 },
  /** Anywhere not listed. */
  plain: { walls: ['#e7b48f', '#d9926f', '#f0d9b5', '#c98466', '#e9cf9c', '#b8c2c8', '#f2e4cc'], roofs: ['#c4593a', '#b5482f', '#cf6b45', '#8d5b4c'], kinds: [['hip', 4], ['gable', 2], ['flat', 4]], pitch: 0.5, floors: [1, 4], faces: [f(MID, { shutter: '#3f7d6b' }), f(WIDE), f(TALL, { balcony: IRON })], awnings: SHOP, top: 'shed', trees: [['round', 5], ['plane', 2]], shops: 0.45, bikes: 0.2 },
} satisfies Record<string, CityStyle>;
export type StyleId = keyof typeof STYLE;

/** Cities with a look of their own: where, and how far it reaches (km). */
const CITY: [StyleId, number, number, number][] = [
  ['hanoi', 21.03, 105.85, 25], ['hoian', 15.878, 108.328, 8], ['saigon', 10.78, 106.7, 25], ['dalat', 11.94, 108.44, 20], ['cantho', 10.03, 105.78, 60], ['hagiang', 22.82, 104.98, 70], ['hagiang', 22.33, 103.84, 40],
  ['amsterdam', 52.37, 4.89, 120], ['lisbon', 38.71, -9.14, 60], ['lisbon', 41.15, -8.61, 40],
];
/** Regions as boxes [style, south, west, north, east]; the first that fits counts, so small ones stand before the big ones round them. */
const REGION: [StyleId, number, number, number, number][] = [
  ['vietnam', 20.4, 103, 23.4, 108.1], ['vietnam', 18, 104.6, 20.4, 107], ['vietnam', 16, 106.5, 18, 108.6], ['vietnam', 12, 107.5, 16, 109.6], ['vietnam', 11, 105.9, 12, 109.4], ['vietnam', 8.3, 104.4, 11, 107.8],
  // Where the big boxes below reach over a border. Asia: Korea, Hainan, Xinjiang and Tibet; Siberia and the steppe; Afghanistan and its north; upper Burma; Nepal, step by step, and Bhutan.
  ['eastAsia', 34, 124, 39, 129.6], ['eastAsia', 18, 108.5, 20.6, 111.3], ['eastAsia', 36, 80.5, 49, 97.8], ['eastAsia', 28.5, 86, 36, 97.8], ['centralEurope', 42.3, 130.6, 56, 139], ['centralEurope', 51.3, 60, 75, 180], ['centralEurope', 42.6, 73, 51.3, 80.5], ['centralEurope', 46, 60, 51.3, 73],
  ['desert', 36.5, 52, 46, 74.5], ['desert', 31.5, 61, 37.4, 70.4], ['southeastAsia', 21, 94, 26, 98], ['nepal', 28.4, 80.4, 30.4, 84], ['nepal', 27.9, 81.3, 28.6, 83], ['nepal', 27.4, 83, 28.6, 86], ['nepal', 26.4, 85.3, 28.2, 88.2], ['nepal', 26.7, 88.8, 28.3, 92.1],
  // Europe: Nice, the south of France, Lyon and Bordeaux; northern Spain; Malta; the islands in the Atlantic; Belgium; Switzerland, the Rhine and western Germany; the Baltic and Saint Petersburg; the Caucasus; Iceland and the Faroes; Cyprus.
  ['mediterranean', 43.4, 6.9, 44.4, 7.7], ['southFrance', 42.3, 0.6, 44.7, 7.7], ['southFrance', 44.7, 4.2, 46, 6.7], ['southFrance', 43.3, -1.8, 46.3, 0.6], ['mediterranean', 42.2, -9.4, 43.9, -1.8], ['mediterranean', 42.2, -9.4, 43, 0.7], ['mediterranean', 35.7, 14, 36.2, 14.7], ['mediterranean', 27.5, -18.3, 29.5, -13.3], ['lisbon', 32.3, -17.4, 33.2, -16.2], ['lisbon', 36.8, -31.4, 39.9, -24.9],
  ['amsterdam', 50.68, 3.2, 51.6, 6], ['amsterdam', 51.08, 2.55, 51.5, 3.2], ['centralEurope', 46.1, 6, 46.35, 6.35], ['centralEurope', 46.35, 6.4, 47.7, 10.5], ['centralEurope', 47.45, 7.15, 49.1, 8.3], ['centralEurope', 49.1, 6.35, 51.85, 15], ['centralEurope', 50.6, 6.02, 51.2, 7], ['centralEurope', 51.85, 7.1, 54.7, 15],
  ['centralEurope', 53.8, 20.9, 59.2, 45], ['centralEurope', 59.6, 28.3, 61, 45], ['centralEurope', 41.1, 41.5, 43.6, 47], ['centralEurope', 39.7, 43.9, 41.2, 47], ['nordic', 63, -25, 67, -13], ['nordic', 61.3, -7.8, 62.5, -6.2], ['greece', 34.5, 32.2, 35.8, 34.7],
  // Africa: Algeria and Tunisia; Senegal; Mauritius, Réunion and the Seychelles. America: Florida, Hawaii, southern California to Texas; Alaska.
  ['desert', 30, -1.9, 37.2, 8.7], ['desert', 30, 7.5, 37.4, 11.4], ['africa', 12, -17.6, 16.3, -14], ['africa', -22, 54, -19, 58], ['africa', -5, 55, -4, 56], ['sunbelt', 24.4, -83, 31, -79.9], ['sunbelt', 18.8, -160.5, 22.5, -154.5], ['sunbelt', 32.6, -121, 35.6, -103], ['sunbelt', 25.8, -106, 33.5, -93.5], ['northAmerica', 51, -180, 72, -125],
  // And the countries and regions themselves.
  ['japan', 30, 129, 46, 146], ['southeastAsia', -11, 92, 21.5, 141], ['eastAsia', 18, 97.8, 54, 135], ['india', 5, 61, 36, 92],
  ['britain', 49.9, -11, 61, 1.8], ['greece', 34.7, 19.6, 41.1, 26.4], ['lisbon', 36.9, -9.6, 42.2, -6.9], ['mediterranean', 36, -7.6, 42.6, 3.4], ['mediterranean', 36.4, 6.6, 45.9, 13.8], ['mediterranean', 36.4, 13.8, 45.5, 19.6],
  ['france', 42.3, -5, 51, 8], ['nordic', 54.6, 4.5, 71.5, 31.6], ['amsterdam', 50.7, 2.5, 53.6, 7.1], ['centralEurope', 43, 5.8, 60, 60], ['turkey', 35.8, 26, 43, 45],
  ['desert', 14, -17.5, 37.4, 61], ['africa', -36, -18, 14, 52],
  ['northAmerica', 32.6, -125, 72, -52], ['northAmerica', 25.8, -106, 32.6, -79], ['latin', -56, -118, 32.7, -34], ['australia', -48, 110, -10, 180],
];
export function styleAt(p: LatLon): StyleId {
  return CITY.find(([, lat, lon, r]) => km(p, lat, lon) <= r)?.[0] ?? REGION.find(([, s, w, n, e]) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e)?.[0] ?? 'plain';
}

/** Old towns inside a city: only here do its old houses stand. [middle, reach in km] */
const OLD: Partial<Record<StyleId, [number, number, number]>> = { hoian: [15.8775, 108.328, 0.55] };
/** Whether a spot, in metres from `center`, is within reach of a place. */
export function around([lat, lon, reach]: [number, number, number], center: LatLon): (p: { x: number; y: number }) => boolean {
  const x = (lon - center.lon) * 111320 * Math.cos((center.lat * Math.PI) / 180), y = (center.lat - lat) * 110540;
  return p => Math.hypot(p.x - x, p.y - y) < reach * 1000;
}
/** Whether a spot is in the old town. */
export const oldTown = (id: StyleId, center: LatLon) => { const o = OLD[id]; return o && around(o, center); };
