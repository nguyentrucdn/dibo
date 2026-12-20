import { describe, it, expect } from 'vitest';
import { WEATHER, WEATHER_KINDS, pickWeather, weatherCoins, type WeatherKind } from '../../src/game/weather';
import { startRun, stepRun, type RunState } from '../../src/game/run';
import { createFog } from '../../src/game/fog';
import { createRng } from '../../src/game/rng';
import { MAX_SPEED } from '../../src/game/vehicle';
import { createSpatialIndex } from '../../src/map/spatial';
import type { MapData } from '../../src/map/types';
import type { QuestEnv } from '../../src/game/quests/types';
import { loadFixtureMap } from '../fixtures';

const map: MapData = loadFixtureMap();
const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const run = (w: WeatherKind) => startRun(env, createFog(map), 7, 'classic', w);
const drive = (s: RunState, secs: number, steer = 0) => {
  for (let t = 0; t < secs; t += 1 / 60) s = stepRun(s, { throttle: 1, steer, honk: false }, 1 / 60, env);
  return s;
};

describe('weather', () => {
  it('has the six kinds with their numbers', () => {
    expect(WEATHER_KINDS).toEqual(['sunny', 'rain', 'storm', 'fog', 'snow', 'heat']);
    expect(WEATHER.sunny).toMatchObject({ grip: 1, speedMul: 1, coinMul: 1, moodPerSec: 0 });
    expect(WEATHER.rain).toMatchObject({ grip: 0.7, speedMul: 1, coinMul: 1.2 });
    expect(WEATHER.storm).toMatchObject({ grip: 0.65, coinMul: 1.4, gusts: true });
    expect(WEATHER.fog).toMatchObject({ coinMul: 1.2, seeM: 80 });
    expect(WEATHER.snow).toMatchObject({ grip: 0.55, speedMul: 0.8, coinMul: 1.3 });
    expect(WEATHER.heat).toMatchObject({ moodPerSec: -0.5, coinMul: 1.2 });
  });

  it('calm play is never stormy or snowy; harder play can be', () => {
    const seen = (sev: number) => {
      const rng = createRng(3), out = new Set<WeatherKind>();
      for (let i = 0; i < 400; i++) out.add(pickWeather(rng, sev));
      return out;
    };
    const calm = seen(0);
    expect(calm.has('storm')).toBe(false); expect(calm.has('snow')).toBe(false);
    expect(calm.has('sunny')).toBe(true);
    const hard = seen(6);
    expect(hard.has('storm')).toBe(true); expect(hard.has('snow')).toBe(true);
  });

  it('pays the weather bonus, rounded', () => {
    expect(weatherCoins(10, 'sunny')).toBe(10);
    expect(weatherCoins(10, 'storm')).toBe(14);
    expect(weatherCoins(7, 'rain')).toBe(8);
  });

  it('a run remembers its weather (sunny by default)', () => {
    expect(startRun(env, createFog(map), 7, 'classic').weather.kind).toBe('sunny');
    expect(run('fog').weather.kind).toBe('fog');
  });

  it('snow slows you down', () => {
    const sunny = drive(run('sunny'), 6), snow = drive(run('snow'), 6);
    expect(Math.abs(snow.vehicle.speed)).toBeLessThanOrEqual(MAX_SPEED * 0.8 + 0.01);
    expect(Math.abs(sunny.vehicle.speed)).toBeGreaterThan(MAX_SPEED * 0.8 + 0.5);
  });

  it('rain makes steering looser: the same turn turns less', () => {
    const turn = (w: WeatherKind) => { const s = drive(run(w), 2); const h0 = s.vehicle.heading; return Math.abs(drive(s, 0.5, 1).vehicle.heading - h0); };
    expect(turn('rain')).toBeLessThan(turn('sunny') * 0.85);
  });

  it('a heatwave spoils the food: mood drops 0.5 a second', () => {
    const s = run('heat');
    s.quest.enemies = undefined;   // weather only: no shooters
    for (let t = 0; t < 10; t += 1 / 60) stepRun(s, { throttle: 0, steer: 0, honk: false }, 1 / 60, env);
    expect(s.packageMood).toBeCloseTo(95, 0);
  });

  it('a storm shoves you with gusts every few seconds', () => {
    let s = run('storm'), gusts = 0, prev = 0;
    for (let t = 0; t < 20; t += 1 / 60) {
      s = stepRun(s, { throttle: 0.5, steer: 0, honk: false }, 1 / 60, env);
      if (s.vehicle.wobbleSec > prev + 0.1) gusts++;
      prev = s.vehicle.wobbleSec;
    }
    expect(gusts).toBeGreaterThanOrEqual(2);
    expect(gusts).toBeLessThanOrEqual(4);
  });

  it('a sunny run draws nothing extra from the quest\'s random numbers', () => {
    const a = startRun(env, createFog(map), 7, 'classic');
    const b = startRun(env, createFog(map), 7, 'classic', 'sunny');
    expect(a.quest.seed).toBe(b.quest.seed);
    const c = startRun(env, createFog(map), 7, 'classic', 'storm');
    expect(c.quest.seed).not.toBe(a.quest.seed);
  });
});
