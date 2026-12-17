import type { MapData, Vec2 } from '../../map/types';
import type { Rng } from '../rng';
import type { Vehicle } from '../vehicle';

export type ChaosKind = 'rushHour' | 'ducks' | 'giantCat';
export type ChaosLayer = 'street' | 'absurd';
export type Obstacle = { id: string; pos: Vec2; radiusM: number; vel?: Vec2; sprite: 'car' | 'duck' | 'cat' };
export type ChaosEffect = { timePenaltySec: number; moodDelta: number; bumped: boolean };

export interface ChaosEvent {
  readonly kind: ChaosKind;
  readonly layer: ChaosLayer;
  readonly startAtSec: number;
  active: boolean;
  obstacles: Obstacle[];
  update(dtSec: number, player: Vehicle): ChaosEffect;
  onHonk?(player: Vehicle): { timePenaltySec: number };
}

export type ChaosDef = {
  kind: ChaosKind;
  layer: ChaosLayer;
  findSpawn(map: MapData, rng: Rng): Vec2 | null;
  create(spawn: Vec2, startAtSec: number, map: MapData, rng: Rng): ChaosEvent;
};
