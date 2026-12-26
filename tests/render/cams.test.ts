import { describe, it, expect } from 'vitest';
import { loadSettings, writeSettings, SETTINGS_KEY } from '../../src/game/save';
import { AIR_CAMS, BATTLE_CAMS, CAM_IDS, type CamId, DRIVE_CAMS, SKY_CAMS, camOf, nextCam, withCam } from '../../src/render/cams';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage; };
describe('view angles in 3D', () => {
  it('V goes through them all and round again', () => {
    let c: CamId = CAM_IDS[0]; const seen: CamId[] = [c]; for (let i = 1; i < CAM_IDS.length; i++) seen.push(c = nextCam(c));
    expect(new Set(seen)).toEqual(new Set(['low', 'behind', 'high', 'above', 'driver'])); expect(nextCam(c)).toBe(CAM_IDS[0]);
  });
  it('you start behind yourself, as before', () => {
    expect(camOf({}, 'drive')).toBe('behind'); expect(DRIVE_CAMS.behind).toEqual({ back: 8.6, up: 4.5, ahead: 15, look: 0.9 });
    expect(BATTLE_CAMS.behind).toEqual({ back: 16, up: 10.5, ahead: 17, look: 0.4 }); expect(SKY_CAMS.behind).toEqual({ back: 24, up: 12.5, ahead: 60, look: -4 });
  });
  it.each([['drive', DRIVE_CAMS], ['battle', BATTLE_CAMS], ['air', AIR_CAMS], ['sky', SKY_CAMS]] as const)('%s: each is higher than the last, above looks nearly straight down, the driver sees no vehicle', (_, C) => {
    expect(C.driver.up).toBeLessThan(C.low.up); expect(C.low.up).toBeLessThan(C.behind.up); expect(C.behind.up).toBeLessThan(C.high.up); expect(C.high.up).toBeLessThan(C.above.up);
    const down = (c: { back: number; up: number; ahead: number; look: number }) => Math.atan2(c.up - c.look, c.back + c.ahead) * 180 / Math.PI;
    expect(down(C.above)).toBeGreaterThan(65); expect(down(C.above)).toBeLessThan(88); expect(down(C.driver)).toBeLessThan(10);
    expect(C.driver.back).toBeLessThan(0); for (const id of ['low', 'behind', 'high', 'above'] as const) expect(C[id].back).toBeGreaterThan(0);
  });
  it('is remembered, apart for driving, battles and flying', () => {
    const st = store(); writeSettings(st, withCam(withCam(loadSettings(st), 'battle', 'above'), 'sky', 'driver')); const s = loadSettings(st);
    expect(camOf(s, 'battle')).toBe('above'); expect(camOf(s, 'sky')).toBe('driver'); expect(camOf(s, 'drive')).toBe('behind');
  });
  it('nonsense in the settings is left out', () => {
    const st = store(); st.setItem(SETTINGS_KEY, JSON.stringify({ quest: 'taxi', cams: { drive: 'sideways', battle: 'high', moon: 'low' } })); expect(loadSettings(st).cams).toEqual({ battle: 'high' });
    st.setItem(SETTINGS_KEY, JSON.stringify({ quest: 'taxi', cams: 7 })); expect(loadSettings(st)).toEqual({ view: 'map', quest: 'taxi' });
  });
});
