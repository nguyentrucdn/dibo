import type { Rng } from './rng';

/**
 * Weather for a solo run: it changes how the vehicle drives (grip, top speed, storm gusts) and the game
 * (fog hides the map beyond `seeM`, a heatwave spoils the food), and pays a coin bonus for braving it.
 */
export type WeatherKind = 'sunny' | 'rain' | 'storm' | 'fog' | 'snow' | 'heat';
export const WEATHER_KINDS: WeatherKind[] = ['sunny', 'rain', 'storm', 'fog', 'snow', 'heat'];

export type WeatherDef = {
  grip: number; speedMul: number; coinMul: number;
  /** Package mood change per second (a heatwave spoils the food). */
  moodPerSec: number;
  /** Side gusts that shove the vehicle every GUST_MIN–MAX seconds. */
  gusts: boolean;
  /** Fog: how far you can see around you, metres (0 = clear). */
  seeM: number;
};
export const WEATHER: Record<WeatherKind, WeatherDef> = {
  sunny: { grip: 1, speedMul: 1, coinMul: 1, moodPerSec: 0, gusts: false, seeM: 0 },
  rain: { grip: 0.7, speedMul: 1, coinMul: 1.2, moodPerSec: 0, gusts: false, seeM: 0 },
  storm: { grip: 0.65, speedMul: 1, coinMul: 1.4, moodPerSec: 0, gusts: true, seeM: 0 },
  fog: { grip: 1, speedMul: 1, coinMul: 1.2, moodPerSec: 0, gusts: false, seeM: 45 },
  snow: { grip: 0.55, speedMul: 0.8, coinMul: 1.3, moodPerSec: 0, gusts: false, seeM: 0 },
  heat: { grip: 1, speedMul: 1, coinMul: 1.2, moodPerSec: -0.5, gusts: false, seeM: 0 },
};
export const GUST_MIN_SEC = 5, GUST_MAX_SEC = 9, GUST_TURN = 0.35, GUST_WOBBLE_SEC = 0.5;

/** A run's weather and, in a storm, the time to the next gust. */
export type Weather = { kind: WeatherKind; gustInSec: number };
export const weatherState = (kind: WeatherKind, rng?: Rng): Weather =>
  ({ kind, gustInSec: WEATHER[kind].gusts && rng ? GUST_MIN_SEC + rng() * (GUST_MAX_SEC - GUST_MIN_SEC) : GUST_MAX_SEC });

/**
 * The weather for a run at difficulty `severity` (0 = calm): mostly sunny when calm; rain, fog and heat any time;
 * storms and snow only as play gets harder.
 */
export function pickWeather(rng: Rng, severity: number): WeatherKind {
  const s = Math.max(0, severity);
  const w: [WeatherKind, number][] = [
    ['sunny', Math.max(1, 4 - s)], ['rain', 1], ['fog', 1], ['heat', 1], ['storm', Math.min(2, s * 0.5)], ['snow', Math.min(2, s * 0.5)],
  ];
  let r = rng() * w.reduce((a, [, x]) => a + x, 0);
  for (const [k, x] of w) { if ((r -= x) < 0) return k; }
  return 'sunny';
}

/** Coins with the weather bonus. */
export const weatherCoins = (coins: number, kind: WeatherKind) => Math.round(coins * WEATHER[kind].coinMul);
