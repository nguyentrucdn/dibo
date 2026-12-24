import type { LatLon } from '../../map/types';

/**
 * What houses typically look like in each place, for the 3D city. The map only has their outlines, so roofs, colours,
 * windows and floors come from here: the game's own cities each have a style, everywhere else gets its country's or region's.
 */
export type RoofKind = 'flat' | 'hip' | 'gable' | 'stepped' | 'mansard';
/** One kind of front. Window: [left, top, width, height] in a 64 px cell, one floor high. */
export type Face = {
  win: [number, number, number, number]; frame?: string; shutter?: string; balcony?: string; arch?: true;
  /** What the wall is made of (plaster if not given), and a strip of concrete between floors. */
  wall?: 'brick' | 'tiles' | 'wood' | 'stone'; band?: string; glass?: string;
};
export type CityStyle = {
  walls: string[]; roofs: string[]; /** How often each kind of roof comes (flat ones where a house is big or crooked). */ kinds: [RoofKind, number][];
  /** Metres up for each metre in, for sloping roofs. */ pitch: number;
  floors: [number, number]; /** Three kinds of front, mixed. */ faces: [Face, Face, Face]; awnings: [string, string, string, string];
  /** On flat roofs; and chimneys on the others. */ top?: 'tank' | 'solar' | 'barrel' | 'shed'; chimney?: string;
  /** The ground between houses, where it isn't bare. */
  ground?: string; tree: 'round' | 'palm' | 'pine'; /** Share of the traffic that is on two wheels. */ bikes: number; lanterns?: true;
};

const SHOP: CityStyle['awnings'] = ['#d84343', '#2e8b57', '#e0912f', '#3f6fb5'];
const f = (win: Face['win'], more: Omit<Face, 'win'> = {}): Face => ({ win, ...more });
const TALL: Face['win'] = [22, 10, 20, 40], WIDE: Face['win'] = [10, 18, 44, 26], MID: Face['win'] = [19, 14, 26, 30], SMALL: Face['win'] = [23, 20, 18, 20], BAND: Face['win'] = [0, 14, 64, 36];
const IRON = '#2f3237', WHITE = '#fbf8f0';

export const STYLE = {
  // ── Vietnam ──
  /** Narrow tube houses: ochre and pastel, green French shutters, balconies; terraces with water tanks, tin and tile roofs. */
  hanoi: { walls: ['#e8c37a', '#f0d9a0', '#e6b566', '#dfe3d0', '#c9dcd6', '#f2e6d0', '#e7c9b0', '#d9a85c'], roofs: ['#b5482f', '#9c4a36', '#5f7f94', '#a33f33', '#7c8a90'], kinds: [['flat', 5], ['gable', 3], ['hip', 2]], pitch: 0.55, floors: [2, 4], faces: [f(TALL, { shutter: '#3f7d5b', balcony: IRON }), f(MID, { shutter: '#4a8a68' }), f(WIDE, { balcony: '#6d7a80', band: '#ffffff' })], awnings: ['#c0392b', '#2e7d4f', '#d98e2b', '#2f5f9e'], top: 'tank', tree: 'round', bikes: 0.8 },
  /** One or two floors of deep yellow plaster under dark tiles, brown wooden shutters, silk lanterns over the streets. */
  hoian: { walls: ['#f0b63c', '#e9a92f', '#f3c454', '#eeb548', '#e3a03a', '#f5d07a'], roofs: ['#9c6248', '#8a5540', '#a86c50', '#7f5240'], kinds: [['gable', 8], ['hip', 2]], pitch: 0.7, floors: [0, 1], faces: [f(MID, { shutter: '#6b4326', frame: '#6b4326' }), f([14, 12, 36, 40], { frame: '#5a3a22', wall: 'wood', glass: '#4a3524' }), f(TALL, { shutter: '#4d6b52', balcony: '#6b4326' })], awnings: ['#8c2f22', '#6b4326', '#b5482f', '#3f6b52'], tree: 'round', bikes: 0.85, lanterns: true },
  /** Concrete and glass: tall blocks with bands, pale tube houses, flat roofs with tanks. */
  saigon: { walls: ['#e9ecee', '#cfd8dc', '#f2ead8', '#dfe8ec', '#f0dcc4', '#c5d3da', '#eadfd0'], roofs: ['#8d9aa0', '#a9553f', '#76858c'], kinds: [['flat', 8], ['gable', 1], ['hip', 1]], pitch: 0.4, floors: [3, 5], faces: [f(BAND, { band: '#f4f6f7', glass: '#4f87a6' }), f(WIDE, { balcony: '#9aa6ab', band: '#ffffff' }), f([6, 8, 52, 46], { glass: '#5fa0bd', frame: '#dfe8ec' })], awnings: ['#e53935', '#00897b', '#fb8c00', '#1e63c4'], top: 'tank', tree: 'round', bikes: 0.75 },
  /** Hill villas: cream and pastel walls under steep red and slate roofs, among pines. */
  dalat: { walls: ['#f5ead0', '#f3dcc0', '#e6e3d3', '#f0cfa8', '#dfe6e0', '#efc9b4'], roofs: ['#a8382c', '#8f3a30', '#5b6670', '#b94a35'], kinds: [['gable', 6], ['hip', 4]], pitch: 1, floors: [1, 2], faces: [f(TALL, { shutter: '#7a4a30' }), f(MID, { shutter: '#4f7a5e', frame: WHITE }), f(MID, { arch: true, wall: 'stone' })], awnings: ['#b0413a', '#4f7a5e', '#c98a3a', '#56708f'], chimney: '#9b6a55', ground: '#c6d29a', tree: 'pine', bikes: 0.7 },
  /** Mekong delta: low bright shophouses, tin roofs in red and blue, palms. */
  cantho: { walls: ['#f3d9a4', '#bfe0dc', '#f2c6b4', '#e9ecd9', '#a9d3dd', '#f6e7bf'], roofs: ['#b8483a', '#4d86a8', '#8c9ba3', '#c35c44'], kinds: [['gable', 5], ['flat', 4], ['hip', 1]], pitch: 0.42, floors: [1, 3], faces: [f(WIDE, { balcony: '#8fa3a8' }), f(MID, { shutter: '#4c8f9a' }), f(WIDE, { band: '#ffffff' })], awnings: ['#d84343', '#1f8f8a', '#efaa2e', '#2f6fb5'], top: 'tank', ground: '#d5dba6', tree: 'palm', bikes: 0.85 },
  /** Mountain town: plain low houses, grey fibre-cement and rusty tin, some stone and earth walls. */
  hagiang: { walls: ['#e8dfc8', '#d6b98a', '#cfd3c6', '#c9a877', '#e6d3b0', '#bcc7c4'], roofs: ['#8b9196', '#7a7f82', '#9a5040', '#6f7d86'], kinds: [['gable', 7], ['flat', 3]], pitch: 0.5, floors: [1, 2], faces: [f(MID, { shutter: '#6b4a30' }), f(SMALL, { wall: 'stone', frame: '#6b4a30' }), f(WIDE, { band: '#eef0ea' })], awnings: ['#a83e34', '#3f7a58', '#c78a35', '#47709a'], ground: '#bccb94', tree: 'pine', bikes: 0.8 },
  vietnam: { walls: ['#f0d9a0', '#e8c37a', '#cfe0da', '#f2e6d0', '#f0cdb4', '#e9ecee'], roofs: ['#b5482f', '#5f7f94', '#8c9ba3', '#a8553c'], kinds: [['flat', 5], ['gable', 4], ['hip', 1]], pitch: 0.5, floors: [1, 4], faces: [f(TALL, { balcony: IRON }), f(MID, { shutter: '#4a8a68' }), f(WIDE, { balcony: '#8fa3a8', band: '#ffffff' })], awnings: SHOP, top: 'tank', tree: 'palm', bikes: 0.8 },
  // ── Europe ──
  /** Canal houses: dark brick, tall white-framed windows, stepped and pointed gables. */
  amsterdam: { walls: ['#b5705a', '#96594a', '#c98a70', '#8a6458', '#e6dac6', '#a86a52', '#7d7672', '#d9b79a', '#efe8da'], roofs: ['#c96a42', '#77696a', '#8b7d78', '#b5563a', '#6f7478'], kinds: [['stepped', 5], ['gable', 5]], pitch: 1.35, floors: [2, 4], faces: [f(TALL, { frame: WHITE, wall: 'brick' }), f([17, 10, 30, 40], { frame: WHITE, wall: 'brick' }), f(TALL, { frame: WHITE, shutter: '#2f5d46', wall: 'brick' })], awnings: ['#1f3d2f', '#7a1f1f', '#22314f', '#c98a2e'], chimney: '#7b4b3a', tree: 'round', bikes: 0.7 },
  /** Fronts of painted tiles in blue, green and yellow, or pink and white plaster; iron balconies, orange roofs. */
  lisbon: { walls: ['#f4f1e8', '#f3d98a', '#f0b9a6', '#a9c8e0', '#f7f3ea', '#b9d8c2', '#eec27a', '#8fb4d6'], roofs: ['#cf6236', '#c4582f', '#d97a4a', '#b9502f'], kinds: [['hip', 7], ['gable', 3]], pitch: 0.45, floors: [2, 4], faces: [f(TALL, { frame: WHITE, balcony: IRON, wall: 'tiles' }), f(TALL, { frame: WHITE, balcony: IRON }), f(MID, { frame: '#e9e2d2', wall: 'tiles' })], awnings: ['#1f5a8c', '#a8352c', '#2c6b4a', '#d49a2f'], chimney: '#efe6d6', tree: 'round', bikes: 0.1 },
  /** Cream limestone, tall shutters and iron balconies under grey zinc mansards. */
  france: { walls: ['#efe3c8', '#e9dbbd', '#f3e9d4', '#e4d5b7', '#f0e6d2'], roofs: ['#6f7d8a', '#7d8a96', '#5f6c79'], kinds: [['mansard', 8], ['hip', 2]], pitch: 0.7, floors: [3, 4], faces: [f(TALL, { shutter: '#e8e6df', balcony: IRON }), f(TALL, { balcony: IRON, band: '#fffaf0' }), f(TALL, { shutter: '#b9c4c9', wall: 'stone' })], awnings: ['#8c1f28', '#1f4a3a', '#22345c', '#b58a2e'], chimney: '#b5654a', tree: 'round', bikes: 0.25 },
  mediterranean: { walls: ['#e8a867', '#dd8a5a', '#f0c98a', '#e9b98f', '#f3e0bd', '#d9785a', '#ecd3a0'], roofs: ['#c0613c', '#b8583a', '#cb7450', '#a9543a'], kinds: [['hip', 6], ['gable', 3], ['flat', 1]], pitch: 0.38, floors: [2, 4], faces: [f(TALL, { shutter: '#4f7355' }), f(MID, { shutter: '#7a5638', wall: 'stone' }), f(TALL, { balcony: IRON, arch: true })], awnings: ['#a8352c', '#e6dcc4', '#3f6b4a', '#c98a2e'], chimney: '#c98a6a', tree: 'pine', bikes: 0.45 },
  greece: { walls: ['#fbfaf5', '#f3efe4', '#f5e6c8', '#fbfaf5', '#ecdcc0'], roofs: ['#c0613c', '#b8583a'], kinds: [['flat', 9], ['hip', 1]], pitch: 0.35, floors: [1, 4], faces: [f(MID, { shutter: '#2f6fae' }), f(WIDE, { balcony: '#c9cfd2', band: '#ffffff' }), f(TALL, { shutter: '#3f7fb5', arch: true })], awnings: ['#2f6fae', '#ffffff', '#3b82b8', '#d49a2f'], top: 'solar', tree: 'pine', bikes: 0.4 },
  centralEurope: { walls: ['#f0dca6', '#e8c9b0', '#d5dfc8', '#f2e8d2', '#e3b79c', '#cfd9de', '#ecd07f'], roofs: ['#b04a30', '#a8432e', '#c25b3a', '#7d4438'], kinds: [['gable', 6], ['hip', 4]], pitch: 1.05, floors: [2, 4], faces: [f(TALL, { frame: WHITE, band: '#fffaf0' }), f(MID, { frame: WHITE }), f(TALL, { frame: WHITE, arch: true })], awnings: ['#8c1f28', '#2c5a40', '#c98a2e', '#2f4a7a'], chimney: '#a8654a', tree: 'round', bikes: 0.3 },
  /** Brick and pale stone terraces, sash windows, slate roofs and rows of chimneys. */
  britain: { walls: ['#a8604a', '#94523f', '#b9785c', '#d9ceb8', '#7f4a3c', '#e8dfcc', '#a99a86'], roofs: ['#4f565e', '#5b636b', '#474d54', '#6a5a52'], kinds: [['gable', 7], ['flat', 2], ['hip', 1]], pitch: 0.95, floors: [2, 3], faces: [f([20, 11, 24, 36], { frame: WHITE, wall: 'brick' }), f(TALL, { frame: WHITE, wall: 'stone' }), f(MID, { frame: WHITE, wall: 'brick', band: '#efe6d6' })], awnings: ['#1b2f4f', '#7a1f1f', '#1f4a33', '#222222'], chimney: '#8a4f3c', tree: 'round', bikes: 0.15 },
  nordic: { walls: ['#c8553d', '#e0a43a', '#d98a4a', '#e9d9b0', '#b5473a', '#7f9fb0', '#e6c06a'], roofs: ['#b5502f', '#4a4f55', '#a8432e', '#5a6067'], kinds: [['gable', 6], ['mansard', 2], ['hip', 2]], pitch: 1.1, floors: [2, 4], faces: [f(MID, { frame: WHITE }), f([15, 12, 34, 32], { frame: WHITE }), f(TALL, { frame: WHITE })], awnings: ['#a8352c', '#24415f', '#3f6b4a', '#e0a43a'], chimney: '#8a4f3c', tree: 'pine', bikes: 0.6 },
  turkey: { walls: ['#e9cfa6', '#c98f6a', '#f0e2c4', '#d9b48a', '#b9776a', '#e6d9c0'], roofs: ['#b5583a', '#a84f36', '#c26a48'], kinds: [['hip', 6], ['flat', 3], ['gable', 1]], pitch: 0.42, floors: [2, 4], faces: [f(TALL, { frame: '#6b4a34', wall: 'wood' }), f(TALL, { frame: WHITE, balcony: IRON }), f(MID, { arch: true })], awnings: ['#a8352c', '#1f6f78', '#d49a2f', '#7a2f4a'], top: 'solar', tree: 'round', bikes: 0.2 },
  // ── Asia ──
  /** Low houses of dark wood and pale plaster under grey tiles; small modern blocks between. */
  japan: { walls: ['#6b5040', '#8a6b52', '#ece7db', '#d8d2c4', '#54443a', '#e6e2d8', '#b9b2a4'], roofs: ['#4d555c', '#5a626a', '#434a52', '#687078'], kinds: [['gable', 5], ['hip', 3], ['flat', 2]], pitch: 0.6, floors: [1, 2], faces: [f([8, 14, 48, 32], { frame: '#4a382c', wall: 'wood', glass: '#e8dcc0' }), f(WIDE, { balcony: '#c9ced1' }), f(MID, { band: '#f2f0ea' })], awnings: ['#28406b', '#8c2f2a', '#4a382c', '#e6e2d8'], tree: 'pine', bikes: 0.35 },
  eastAsia: { walls: ['#d9dcdc', '#c9b9a4', '#e6e0d4', '#b9c4c8', '#d6c3b0', '#cfd6d2', '#c2a592'], roofs: ['#5b7f73', '#7d8a90', '#8c5a48'], kinds: [['flat', 8], ['gable', 1], ['hip', 1]], pitch: 0.5, floors: [3, 5], faces: [f(WIDE, { balcony: '#a3adb1', band: '#e9ecec' }), f(BAND, { glass: '#5d8ba3', band: '#eef1f2' }), f(MID, { wall: 'tiles' })], awnings: ['#d32f2f', '#f2b705', '#00796b', '#1e63c4'], top: 'shed', tree: 'round', bikes: 0.35 },
  /** Pastel shophouses with arcades of shutters; orange tiles, palms. */
  southeastAsia: { walls: ['#f6d9a8', '#bfe3d4', '#f4c3b4', '#c4d9ee', '#f7efd8', '#e8d2ea', '#f3cf7a'], roofs: ['#c9602f', '#b5502f', '#4f7f5f', '#d07a3a'], kinds: [['gable', 5], ['flat', 4], ['hip', 1]], pitch: 0.55, floors: [1, 3], faces: [f(TALL, { shutter: '#3f7f8a', arch: true }), f(TALL, { shutter: '#5a8f5f', frame: WHITE }), f(WIDE, { balcony: '#a3adb1' })], awnings: ['#e0662f', '#00897b', '#d6336c', '#2f6fb5'], top: 'tank', tree: 'palm', bikes: 0.55 },
  india: { walls: ['#e08f6a', '#d97b5c', '#f0c48a', '#e9d3a8', '#a9cfd6', '#e6a98a', '#f2e2c2'], roofs: ['#b5654a', '#9c5a44'], kinds: [['flat', 9], ['gable', 1]], pitch: 0.4, floors: [1, 3], faces: [f(TALL, { arch: true, frame: '#fff1de' }), f(MID, { arch: true, balcony: '#f2dcc0' }), f(WIDE, { balcony: '#c7a58a', band: '#fff1de' })], awnings: ['#e0662f', '#1f8f6a', '#d6336c', '#f0b429'], top: 'tank', tree: 'palm', bikes: 0.65 },
  nepal: { walls: ['#a5543c', '#b5654a', '#94483a', '#e6d3b0', '#c27a5a', '#d9a07a'], roofs: ['#8f4433', '#7a3d30', '#9aa3a6'], kinds: [['flat', 6], ['hip', 2], ['gable', 2]], pitch: 0.6, floors: [2, 4], faces: [f(MID, { frame: '#4a2f22', wall: 'brick' }), f(TALL, { frame: '#4a2f22', wall: 'brick', balcony: '#4a2f22' }), f(WIDE, { band: '#efe0c8' })], awnings: ['#c0392b', '#2f6fb5', '#e0a42f', '#2e8b57'], top: 'tank', tree: 'pine', bikes: 0.6 },
  /** North Africa and the Middle East: flat-roofed, sand and rose, small arched windows. */
  desert: { walls: ['#dba673', '#cf8f66', '#e6c497', '#d99a78', '#ecd6b0', '#c98264'], roofs: ['#b98a62'], kinds: [['flat', 1]], pitch: 0.3, floors: [1, 3], faces: [f(SMALL, { arch: true, frame: '#7a5638' }), f(SMALL, { frame: '#3f7f7a' }), f([22, 14, 20, 30], { arch: true, balcony: '#7a5638' })], awnings: ['#a8452c', '#2f7f78', '#d49a2f', '#e6d3a8'], top: 'shed', tree: 'palm', bikes: 0.3 },
  africa: { walls: ['#ecd9b4', '#f3efe2', '#d9b98a', '#a9cbb8', '#f0c98a', '#d8dcd6'], roofs: ['#a8553c', '#8f9a9e', '#4f8a6a', '#b5654a'], kinds: [['flat', 6], ['gable', 3], ['hip', 1]], pitch: 0.4, floors: [1, 4], faces: [f(WIDE, { band: '#ffffff' }), f(MID, { frame: WHITE }), f(WIDE, { balcony: '#c9ced1' })], awnings: ['#e0662f', '#2e8b57', '#f0b429', '#2f6fb5'], top: 'tank', tree: 'palm', bikes: 0.25 },
  // ── The Americas and Oceania ──
  /** Brick walk-ups with iron fire escapes, flat roofs with wooden water towers. */
  northAmerica: { walls: ['#9c4f3a', '#8a4634', '#b5654a', '#c9b69a', '#74443a', '#d9cbb0', '#a86a50'], roofs: ['#6a6f73', '#5a5f63'], kinds: [['flat', 9], ['gable', 1]], pitch: 0.7, floors: [2, 5], faces: [f(MID, { frame: '#f0e8d8', wall: 'brick', balcony: '#23262a' }), f([18, 12, 28, 34], { frame: '#efe6d6', wall: 'brick' }), f(WIDE, { wall: 'stone', band: '#e6dcc8' })], awnings: ['#1f4a33', '#8c1f28', '#22345c', '#222222'], top: 'barrel', tree: 'round', bikes: 0.12 },
  /** Colonial towns: strong colours, wooden balconies, low tiled roofs. */
  latin: { walls: ['#e86f4a', '#f2b632', '#3f9ab5', '#e9546b', '#6fb58a', '#f5e6c8', '#d97fb0', '#f08a3c'], roofs: ['#b5583a', '#a84f36', '#c26a48'], kinds: [['flat', 5], ['gable', 3], ['hip', 2]], pitch: 0.4, floors: [1, 2], faces: [f(TALL, { frame: WHITE, balcony: '#6b4326' }), f(TALL, { frame: WHITE, shutter: '#4a6b52' }), f(MID, { frame: WHITE, arch: true })], awnings: ['#d6336c', '#00897b', '#f0a42f', '#2f6fb5'], top: 'tank', tree: 'palm', bikes: 0.25 },
  australia: { walls: ['#a8604a', '#e9dfc8', '#cfd8d6', '#c98a6a', '#f0e6d2', '#94a8ad'], roofs: ['#8f9aa0', '#a8503c', '#6f7b82', '#4f6a5a'], kinds: [['gable', 5], ['hip', 3], ['flat', 2]], pitch: 0.6, floors: [1, 2], faces: [f(TALL, { frame: WHITE, wall: 'brick', balcony: '#f4f2ea' }), f(MID, { frame: WHITE, wall: 'brick' }), f(WIDE, { band: '#ffffff' })], awnings: ['#1f4a33', '#8c1f28', '#22345c', '#c98a2e'], chimney: '#94523f', tree: 'round', bikes: 0.12 },
  /** Anywhere not listed. */
  plain: { walls: ['#e7b48f', '#d9926f', '#f0d9b5', '#c98466', '#e9cf9c', '#b8c2c8', '#f2e4cc'], roofs: ['#c4593a', '#b5482f', '#cf6b45', '#8d5b4c'], kinds: [['hip', 4], ['gable', 2], ['flat', 4]], pitch: 0.5, floors: [1, 4], faces: [f(MID, { shutter: '#3f7d6b' }), f(WIDE), f(TALL, { balcony: IRON })], awnings: SHOP, top: 'shed', tree: 'round', bikes: 0.2 },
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
  ['nepal', 26.4, 80, 30.4, 92.2], ['japan', 30, 129, 46, 146], ['southeastAsia', -11, 92, 21.5, 141], ['eastAsia', 18, 97.8, 54, 135], ['india', 5, 61, 36, 92],
  ['britain', 49.9, -11, 61, 1.8], ['greece', 34.7, 19.6, 41.1, 26.4], ['lisbon', 36.9, -9.6, 42.2, -6.9], ['mediterranean', 36, -7.6, 42.6, 3.4], ['mediterranean', 36.4, 6.6, 45.9, 13.8], ['mediterranean', 36.4, 13.8, 45.5, 19.6],
  ['france', 42.3, -5, 51, 8], ['nordic', 54.6, 4.5, 71.5, 31.6], ['amsterdam', 50.7, 2.5, 53.6, 7.1], ['centralEurope', 43, 5.8, 60, 60], ['turkey', 35.8, 26, 43, 45],
  ['desert', 14, -17.5, 37.4, 61], ['africa', -36, -18, 14, 52],
  ['northAmerica', 32.6, -125, 72, -52], ['northAmerica', 25.8, -106, 32.6, -79], ['latin', -56, -118, 32.7, -34], ['australia', -48, 110, -10, 180],
];
export function styleAt(p: LatLon): StyleId {
  const km = (lat: number, lon: number) => Math.hypot((p.lat - lat) * 110.5, (p.lon - lon) * 111.3 * Math.cos((p.lat * Math.PI) / 180));
  return CITY.find(([, lat, lon, r]) => km(lat, lon) <= r)?.[0] ?? REGION.find(([, s, w, n, e]) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e)?.[0] ?? 'plain';
}
