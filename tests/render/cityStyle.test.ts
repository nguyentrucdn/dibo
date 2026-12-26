import { describe, it, expect } from 'vitest';
import { CITIES } from '../../src/map/cities';
import { WORLD_PLACES } from '../../src/map/worldPlaces';
import { STYLE, oldTown, styleAt, type CityStyle, type StyleId } from '../../src/render/sky/cityStyle';
import { FLY_M, TALLEST_M, buildingMeshes, heightOf, houseOf } from '../../src/render/sky/houses';
import { FAMOUS, famousAt, lookOf } from '../../src/render/sky/famous';
import { LANDMARKS, Sights, landmarkShape } from '../../src/render/sky/landmarks';
import { LIGHT } from '../../src/render/sky/look';
import type { Area, Vec2 } from '../../src/map/types';

const mid = (id: string) => { const b = CITIES.find(c => c.id === id)!.bbox; return { lat: (b.south + b.north) / 2, lon: (b.west + b.east) / 2 }; };
const box = (id: string, w: number, h: number, at = 0): Area => ({ id, kind: 'building', ring: [{ x: at, y: 0 }, { x: at + w, y: 0 }, { x: at + w, y: h }, { x: at, y: h }] });
const fan = (r: Vec2[]) => r.slice(2).map((_, i) => [0, i + 1, i + 2]);

describe('what each place’s houses look like', () => {
  it('each of the game’s own cities has its own style', () => {
    const got = CITIES.map(c => styleAt(mid(c.id)));
    expect(got).toEqual(['hanoi', 'amsterdam', 'lisbon', 'hoian', 'saigon', 'hagiang', 'dalat', 'cantho']);
  });
  it('anywhere else gets its country’s or region’s', () => {
    const want: Record<string, StyleId> = {
      'paris-marais': 'france', 'rome-trastevere': 'mediterranean', 'barcelona-gotic': 'mediterranean', 'prague-old-town': 'centralEurope', 'istanbul-sultanahmet': 'turkey', 'kyoto-gion': 'japan', 'tokyo-asakusa': 'japan', 'seoul-insadong': 'eastAsia',
      'bangkok-old-town': 'southeastAsia', 'singapore-chinatown': 'southeastAsia', 'hong-kong-central': 'eastAsia', 'saigon-district-1': 'saigon', 'mexico-city-centro': 'latin', 'new-york-greenwich': 'northAmerica', 'rio-lapa': 'latin', 'cusco': 'latin', 'havana-vieja': 'latin',
      'cairo-downtown': 'desert', 'fez-medina': 'desert', 'marrakesh-medina': 'desert', 'mumbai-fort': 'india', 'jaipur-old-city': 'india', 'kathmandu-thamel': 'nepal', 'sydney-surry-hills': 'australia', 'wellington': 'australia',
      'edinburgh-old-town': 'britain', 'london-soho': 'britain', 'dublin-temple-bar': 'britain', 'copenhagen-indre-by': 'nordic', 'stockholm-gamla-stan': 'nordic', 'berlin-kreuzberg': 'centralEurope', 'porto-ribeira': 'lisbon', 'athens-plaka': 'greece', 'nairobi-cbd': 'africa', 'cape-town-city-bowl': 'africa',
    };
    for (const [id, style] of Object.entries(want)) { const p = WORLD_PLACES.find(x => x.id === `w-${id}`)!; expect(styleAt(p), id).toBe(style); }
    // Across Vietnam, but not over the border.
    for (const [lat, lon] of [[16.46, 107.59], [20.86, 106.68], [12.24, 109.19], [10.35, 107.08], [22.33, 103.84]]) expect(['vietnam', 'hagiang', 'hoian']).toContain(styleAt({ lat, lon }));
    for (const [lat, lon] of [[17.97, 102.6], [11.56, 104.92], [19.89, 102.13]]) expect(styleAt({ lat, lon })).toBe('southeastAsia');
    expect(styleAt({ lat: -75, lon: 0 })).toBe('plain');
  });
  it('heights are right for the place: Hội An low, Hanoi’s tube houses tall, Amsterdam in between', () => {
    const avg = (id: StyleId) => Array.from({ length: 200 }, (_, i) => heightOf(box(`b${i}`, 5, 14), STYLE[id])).reduce((a, b) => a + b) / 200;
    expect(avg('hoian')).toBeLessThan(7.5); expect(avg('hanoi')).toBeGreaterThan(11); expect(avg('amsterdam')).toBeGreaterThan(avg('hoian') + 4); expect(avg('japan')).toBeLessThan(avg('eastAsia'));
  });
  it('every style: walls out, roofs up, nothing near your flying height, and most small houses with the roof it is known for', () => {
    for (const [id, st] of [...Object.entries(STYLE), ...Object.entries(FAMOUS).map(([k, v]) => [k, v.style] as const)]) {
      let sloped = 0; const wrong = new Set<string>();
      for (let i = 0; i < 60; i++) {
        const w = 5 + (i % 4) * 3, h = 9 + (i % 5) * 3, m = buildingMeshes([box(`${id}${i}`, w, h)], fan, st);
        const tri = (x: (typeof m.roofs)[number]) => Array.from({ length: x.index.length / 3 }, (_, t) => { const p = [0, 1, 2].map(k => x.pos.slice(x.index[t * 3 + k] * 3, x.index[t * 3 + k] * 3 + 3)), u = p[1].map((v, j) => v - p[0][j]), v = p[2].map((q, j) => q - p[0][j]), k = x.index[t * 3] * 3; return { n: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], normal: x.normal.slice(k, k + 3) }; });
        for (const mesh of [...m.walls, ...m.shops, ...m.roofs]) {
          // (Faults are gathered, and looked at once for each style: there are far too many numbers to expect one by one.)
          if (!mesh.pos.every(Number.isFinite)) wrong.add('not a number'); if (mesh.uv.length / 2 !== mesh.pos.length / 3 || mesh.color.length !== mesh.pos.length) wrong.add('uneven lists');
          for (let k = 1; k < mesh.pos.length; k += 3) if (!(mesh.pos[k] <= FLY_M - 5)) wrong.add(`too high: ${mesh.pos[k]}`);
          for (const f of tri(mesh)) if (!(f.n[0] * f.normal[0] + f.n[1] * f.normal[1] + f.n[2] * f.normal[2] > -1e-6)) wrong.add('faces the wrong way');
        }
        if (m.roofs.flatMap(tri).some(f => f.normal[1] > 0.1 && f.normal[1] < 0.99 && Math.hypot(...f.n) > 3)) sloped++;
      }
      expect([...wrong], id).toEqual([]);
      if (['hoian', 'amsterdam', 'japan', 'centralEurope', 'lisbon', 'france', 'dalat'].includes(id)) expect(sloped, id).toBeGreaterThan(40);
      if (['desert', 'greece', 'india'].includes(id)) expect(sloped, id).toBeLessThan(15);
    }
    expect(TALLEST_M).toBeLessThanOrEqual(FLY_M - 10);
  });
  it('Hội An: old yellow houses under dark tiles in the old town, today’s houses round it', () => {
    const c = mid('hoi-an-ancient-town'), old = oldTown('hoian', c)!; expect(old({ x: 0, y: 0 })).toBe(true); expect(old({ x: 1500, y: 0 })).toBe(false); expect(oldTown('hanoi', c)).toBeUndefined();
    const list = Array.from({ length: 60 }, (_, i) => box(`o${i}`, 5, 14)), a = buildingMeshes(list, fan, STYLE.hoian), b = buildingMeshes(list, fan, STYLE.hoian, { old: () => false });
    expect(a.roofs[1].index.length).toBeGreaterThan(600); expect(b.roofs[1].index.length).toBe(0); expect(b.roofs[2].index.length).toBeGreaterThan(0);
  });
  it('Đà Lạt: small pale houses close together under grey, slate and faded tile roofs; no half-timbered chalets', () => {
    const st: CityStyle = STYLE.dalat, avg = (s: CityStyle) => Array.from({ length: 200 }, (_, i) => heightOf(box(`b${i}`, 6, 12), s)).reduce((a, b) => a + b) / 200;
    expect(st.faces.filter(f => f.wall === 'timber')).toEqual([]); expect(avg(st)).toBeLessThan(avg(STYLE.hanoi) - 1.5);
    const light = (hex: string) => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0) / 3, walls = [st.walls, ...(st.houses ?? []).map(h => h.walls ?? [])].flat();
    expect(walls.filter(w => light(w) < 195)).toEqual([]);
    // Bright red roofs are the exception.
    const roofs = [st.roofs, ...(st.houses ?? []).map(h => h.roofs ?? [])].flat(), bright = roofs.filter(r => parseInt(r.slice(1, 3), 16) - parseInt(r.slice(3, 5), 16) > 95);
    expect(bright.length).toBeLessThan(roofs.length / 5);
  });
  it('Hồ Chí Minh City: mostly narrow pale houses with flat roofs, low tin-roofed ones in the alleys, few big yellow blocks', () => {
    const st: CityStyle = STYLE.saigon, ids = Array.from({ length: 300 }, (_, i) => i), small = ids.map(i => houseOf(box(`b${i}`, 5, 13), st)), big = ids.map(i => houseOf(box(`b${i}`, 40, 30), st));
    expect(st.ground).toBeDefined();
    const low = small.filter(h => h.floors[1] <= 1).length; expect(low).toBeGreaterThan(45); expect(low).toBeLessThan(140);
    expect(big.filter(h => h.cover === 'tiles').length).toBeLessThan(60);
  });
  it('Japan in general: its big buildings are pale blocks, not of wood', () => {
    const st: CityStyle = STYLE.japan, big = Array.from({ length: 100 }, (_, i) => houseOf(box(`b${i}`, 30, 30), st));
    expect(big.filter(h => (h.face ?? st.faces.map((_, i) => i)).some(i => st.faces[i].wall === 'wood'))).toEqual([]);
    const small = Array.from({ length: 200 }, (_, i) => houseOf(box(`s${i}`, 8, 10), st)).filter(h => h.face?.includes(0)).length; expect(small).toBeGreaterThan(20); expect(small).toBeLessThan(110);
  });
  it('Latin America in general: mostly cream, ochre and brick, bright walls the exception', () => {
    const vivid = (hex: string) => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c) > 125; };
    expect(STYLE.latin.walls.filter(vivid).length).toBeLessThanOrEqual(STYLE.latin.walls.length / 5);
  });
  it('cities near a border, by the sea or on an island get their own country’s look, not the neighbour’s', () => {
    const want: Partial<Record<StyleId, string>> = {
      japan: 'Osaka 34.69 135.5|Sapporo 43.06 141.35|Fukuoka 33.59 130.4|Nagasaki 32.75 129.88|Hiroshima 34.39 132.46',
      eastAsia: 'Busan 35.1 129.03|Ulsan 35.54 129.31|Daegu 35.87 128.6|Pyongyang 39.03 125.75|Naha 26.21 127.68|Guangzhou 23.13 113.26|Haikou 20.04 110.3|Kaohsiung 22.63 120.3|Kunming 25.04 102.71|Urumqi 43.8 87.6|Ulaanbaatar 47.92 106.9|Lhasa 29.65 91.1',
      france: 'Lille 50.63 3.06|Brest 48.39 -4.49|Dijon 47.32 5.04|Nantes 47.22 -1.55|Reims 49.26 4.03',
      southFrance: 'Marseille 43.3 5.37|Toulouse 43.6 1.44|Montpellier 43.61 3.88|Lyon 45.76 4.84|Bordeaux 44.84 -0.57|Avignon 43.95 4.81',
      mediterranean: 'Nice 43.7 7.27|Ajaccio 41.93 8.74|Milan 45.46 9.19|Turin 45.07 7.69|Naples 40.85 14.25|Palermo 38.12 13.36|Bari 41.12 16.87|Bologna 44.49 11.34|Trieste 45.65 13.77|Cagliari 39.22 9.12|Split 43.51 16.44|Dubrovnik 42.65 18.09|Valletta 35.9 14.51|Granada 37.18 -3.6|Bilbao 43.26 -2.93|Vigo 42.24 -8.72|Las-Palmas 28.12 -15.43',
      lisbon: 'Coimbra 40.21 -8.43|Faro 37.02 -7.93|Funchal 32.65 -16.91|Ponta-Delgada 37.74 -25.67',
      centralEurope: 'Strasbourg 48.58 7.75|Zurich 47.37 8.54|Geneva 46.2 6.14|Munich 48.14 11.58|Cologne 50.94 6.96|Hamburg 53.55 9.99|Gdansk 54.35 18.65|Vilnius 54.69 25.28|Kyiv 50.45 30.52|Moscow 55.76 37.62|Kazan 55.79 49.12|Novosibirsk 55.03 82.92|Vladivostok 43.12 131.9|Belgrade 44.79 20.45|Bucharest 44.43 26.1|Ljubljana 46.05 14.51|Riga 56.95 24.1|Petersburg 59.94 30.3|Tbilisi 41.7 44.8',
      amsterdam: 'Brussels 50.85 4.35|Bruges 51.21 3.22|Utrecht 52.09 5.12', britain: 'Dublin 53.35 -6.26|Cardiff 51.48 -3.18|Aberdeen 57.15 -2.09|Norwich 52.63 1.3',
      nordic: 'Oslo 59.91 10.75|Bergen 60.39 5.32|Helsinki 60.17 24.94|Tallinn 59.44 24.75|Reykjavik 64.15 -21.94|Aarhus 56.16 10.2', greece: 'Thessaloniki 40.64 22.94|Heraklion 35.34 25.13|Nicosia 35.17 33.36', turkey: 'Ankara 39.93 32.86|Izmir 38.42 27.14|Antalya 36.9 30.7',
      desert: 'Tunis 36.8 10.18|Algiers 36.75 3.06|Tangier 35.77 -5.8|Beirut 33.89 35.5|Baghdad 33.31 44.36|Tehran 35.69 51.39|Isfahan 32.65 51.67|Riyadh 24.7 46.7|Tashkent 41.31 69.28|Samarkand 39.65 66.96|Kabul 34.53 69.17|Khartoum 15.5 32.56|Timbuktu 16.77 -3',
      india: 'Karachi 24.86 67|Lahore 31.55 74.34|Delhi 28.61 77.21|Varanasi 25.32 82.99|Lucknow 26.85 80.95|Kolkata 22.57 88.36|Dhaka 23.8 90.4|Chittagong 22.36 91.78|Colombo 6.93 79.85', nepal: 'Pokhara 28.21 83.99|Thimphu 27.47 89.64',
      southeastAsia: 'Yangon 16.8 96.15|Mandalay 21.97 96.08|Chiang-Mai 18.79 98.98|Vientiane 17.97 102.6|Phnom-Penh 11.56 104.92|Kuala-Lumpur 3.14 101.69|Jakarta -6.2 106.8|Bali -8.67 115.2|Manila 14.6 120.98',
      africa: 'Lagos 6.45 3.39|Dakar 14.7 -17.45|Addis-Ababa 9.03 38.75|Zanzibar -6.16 39.19|Antananarivo -18.88 47.5|Port-Louis -20.16 57.5|Johannesburg -26.2 28.05',
      northAmerica: 'Chicago 41.88 -87.63|Toronto 43.65 -79.38|Boston 42.36 -71.06|Seattle 47.61 -122.33|Atlanta 33.75 -84.39|Anchorage 61.22 -149.9',
      sunbelt: 'Miami 25.76 -80.19|Key-West 24.55 -81.8|Houston 29.76 -95.37|Los-Angeles 34.05 -118.24|San-Diego 32.72 -117.16|Phoenix 33.45 -112.07|Honolulu 21.31 -157.86',
      latin: 'Monterrey 25.67 -100.31|Tijuana 32.5 -117.04|Merida 20.97 -89.62|San-Juan 18.47 -66.11|Bogota 4.6 -74.08|Salvador -12.97 -38.5|Ushuaia -54.8 -68.3', australia: 'Perth -31.95 115.86|Darwin -12.46 130.84|Cairns -16.92 145.77|Brisbane -27.47 153.03|Hobart -42.88 147.33|Auckland -36.85 174.76',
    };
    const wrong: string[] = [];
    for (const [style, list] of Object.entries(want)) for (const l of list!.split('|')) { const [name, lat, lon] = l.split(' '), got = styleAt({ lat: +lat, lon: +lon }); if (got !== style) wrong.push(`${name}: ${got}, not ${style}`); }
    expect(wrong).toEqual([]);
  });
  it('every world city has a look of its own, and something to see on the horizon where it has a sight', () => {
    const got = WORLD_PLACES.map(p => famousAt(p) ?? styleAt(p));
    expect(new Set(got).size).toBe(WORLD_PLACES.length); expect(got.filter(g => !(g in FAMOUS))).toEqual(['saigon']);
    // The game's own cities keep theirs.
    expect(CITIES.map(c => famousAt(mid(c.id)))).toEqual(CITIES.map(() => undefined));
    expect(lookOf({ lat: 48.86, lon: 2.35 }).sights[0][0]).toBe('eiffel'); expect(lookOf({ lat: 48.1, lon: -1.68 }).sights).toEqual([]);
  });
  it('what the map knows of a building counts: its floors (up to where you fly) and its roof', () => {
    const b = box('x', 10, 14), at = (floors: number) => heightOf({ ...b, floors }, STYLE.hoian);
    expect(at(1)).toBeLessThan(4.1); expect(at(4)).toBeGreaterThan(at(2) + 6); expect(at(60)).toBeLessThanOrEqual(TALLEST_M); expect(at(60)).toBeGreaterThan(15);
    // Where nothing flies, towers are as tall as they are; a pitched roof is part of the height the map gives.
    const real: CityStyle = { ...STYLE.plain, tallest: 300 }, of = (more: Partial<Area>, st = real, w = 40) => heightOf({ ...box('t', w, w), ...more }, st);
    expect(of({ floors: 40 })).toBeGreaterThan(120); expect(of({ tallM: 68, floors: 30 })).toBeCloseTo(68, 0); expect(of({ tallM: 900 })).toBeLessThanOrEqual(300); expect(of({ tallM: 68 }, STYLE.plain)).toBeLessThanOrEqual(TALLEST_M);
    const gabled: CityStyle = { ...real, kinds: [['gable', 1]], houses: undefined }, top = (st: CityStyle) => Math.max(...[...buildingMeshes([{ ...b, tallM: 14 }], fan, st).walls, ...buildingMeshes([{ ...b, tallM: 14 }], fan, st).roofs].flatMap(m => m.pos.filter((_, i) => i % 3 === 1)));
    expect(top(gabled)).toBeGreaterThan(12); expect(top(gabled)).toBeLessThan(16.5);
    const tower = buildingMeshes([{ ...box('t', 12, 14), floors: 30, roof: 'gable' }], fan, real); for (const m of [...tower.walls, ...tower.roofs]) for (let i = 1; i < m.pos.length; i += 3) expect(m.pos[i]).toBeGreaterThan(-0.5);
    const slopes = (roof: Area['roof']) => buildingMeshes([{ ...b, roof }], fan, FAMOUS.paris.style).roofs.some(m => m.normal.some((v, i) => i % 3 === 1 && v > 0.1 && v < 0.99));
    expect(slopes('flat')).toBe(false); expect(slopes('hip')).toBe(true);
  });
  it('a crooked block has a sloping roof all round where that is the custom', () => {
    const L: Area = { id: 'L', kind: 'building', ring: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 12 }, { x: 12, y: 12 }, { x: 12, y: 30 }, { x: 0, y: 30 }] };
    const n = buildingMeshes([L], fan, FAMOUS.prague.style).roofs.flatMap(m => m.normal.filter((v, i) => i % 3 === 1 && v > 0.1 && v < 0.99)); expect(n.length).toBe(24);
  });
  it('landmarks are whole, stand on the ground, and stay out of reach at their true bearing', () => {
    for (const k of LANDMARKS) { const p = [...landmarkShape(k).getAttribute('position').array]; expect(p.every(Number.isFinite), k).toBe(true); expect(Math.max(...p.filter((_, i) => i % 3 === 1)), k).toBeGreaterThan(30); }
    const s = new Sights([['obelisk', 0.001, 0], ['dome', 0, 0.1]], { lat: 0, lon: 0 }, LIGHT.day); s.follow({ x: 0, y: 0 });
    const [a, b] = s.root.children.map(o => o.position); expect(a.z).toBeLessThan(-400); expect(Math.abs(a.x)).toBeLessThan(1); expect(b.x).toBeGreaterThan(700); expect(b.x).toBeLessThan(800);
    s.dispose();
  });
});
