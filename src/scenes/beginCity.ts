import type Phaser from 'phaser';
import { createFog } from '../game/fog';
import { loadSave } from '../game/save';
import type { CityDef } from '../map/cities';
import { createSpatialIndex, type SpatialIndex } from '../map/spatial';
import type { MapData } from '../map/types';
import { safeStorage, setCtx, type Fact } from './context';

/** Build the game context for a loaded map (built-in city or picked place) and start a run. */
export function beginCity(scene: Phaser.Scene, city: CityDef, map: MapData, facts: Record<string, Fact>, index?: SpatialIndex): void {
  const storage = safeStorage();
  const save = loadSave(storage);
  setCtx({ city, map, storage, save, index: index ?? createSpatialIndex(map), facts, fog: createFog(map, save.fog[city.id] ?? []) });
  scene.scene.start('run');
}
