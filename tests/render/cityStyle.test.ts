import { describe, it, expect } from 'vitest';
import { CITIES } from '../../src/map/cities';
import { WORLD_PLACES } from '../../src/game/travel';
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
    expect(st.faces.filter(f => f.wall === 'timber')).toEqual([]); expect(st.packed).toBeGreaterThan(1); expect(avg(st)).toBeLessThan(avg(STYLE.hanoi) - 1.5);
    const light = (hex: string) => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0) / 3, walls = [st.walls, ...(st.houses ?? []).map(h => h.walls ?? [])].flat();
    expect(walls.filter(w => light(w) < 195)).toEqual([]);
    // Bright red roofs are the exception.
    const roofs = [st.roofs, ...(st.houses ?? []).map(h => h.roofs ?? [])].flat(), bright = roofs.filter(r => parseInt(r.slice(1, 3), 16) - parseInt(r.slice(3, 5), 16) > 95);
    expect(bright.length).toBeLessThan(roofs.length / 5);
  });
  it('Hồ Chí Minh City: mostly narrow pale houses with flat roofs, low tin-roofed ones in the alleys, few big yellow blocks', () => {
    const st: CityStyle = STYLE.saigon, ids = Array.from({ length: 300 }, (_, i) => i), small = ids.map(i => houseOf(box(`b${i}`, 5, 13), st)), big = ids.map(i => houseOf(box(`b${i}`, 40, 30), st));
    expect(st.packed).toBeGreaterThan(1); expect(st.ground).toBeDefined();
    const low = small.filter(h => h.floors[1] <= 1).length; expect(low).toBeGreaterThan(45); expect(low).toBeLessThan(140);
    expect(big.filter(h => h.cover === 'tiles').length).toBeLessThan(60);
  });
  it('every city on Travel the world has a look of its own, and something to see on the horizon where it has a sight', () => {
    const got = WORLD_PLACES.map(p => famousAt(p) ?? styleAt(p));
    expect(new Set(got).size).toBe(WORLD_PLACES.length); expect(got.filter(g => !(g in FAMOUS))).toEqual(['saigon']);
    // The game's own cities keep theirs.
    expect(CITIES.map(c => famousAt(mid(c.id)))).toEqual(CITIES.map(() => undefined));
    expect(lookOf({ lat: 48.86, lon: 2.35 }).sights[0][0]).toBe('eiffel'); expect(lookOf({ lat: 48.1, lon: -1.68 }).sights).toEqual([]);
  });
  it('what the map knows of a building counts: its floors (up to where you fly) and its roof', () => {
    const b = box('x', 10, 14), at = (floors: number) => heightOf({ ...b, floors }, STYLE.hoian);
    expect(at(1)).toBeLessThan(4.1); expect(at(4)).toBeGreaterThan(at(2) + 6); expect(at(60)).toBeLessThanOrEqual(TALLEST_M); expect(at(60)).toBeGreaterThan(15);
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
