import type Phaser from 'phaser';
import { createFog } from '../game/fog';
import { loadSave, loadSettings } from '../game/save';
import type { CityDef } from '../map/cities';
import { createSpatialIndex, type SpatialIndex } from '../map/spatial';
import type { MapData } from '../map/types';
import { playScene } from './menuModel';
import { safeStorage, setCtx, type Fact } from './context';

/** Build the game context for a loaded map (built-in city or picked place) and start a run. */
/** `travel`: this city is a stop on Travel the world (levels instead of the quest picker); `breakthrough`: a Breakthrough stage. */
export function beginCity(scene: Phaser.Scene, city: CityDef, map: MapData, facts: Record<string, Fact>, index?: SpatialIndex, opts: { travel?: boolean; breakthrough?: boolean } = {}): void {
  const storage = safeStorage();
  const save = loadSave(storage);
  setCtx({ city, map, storage, save, index: index ?? createSpatialIndex(map), facts, fog: createFog(map, save.fog[city.id] ?? []), ...(opts.travel ? { travel: true } : {}), ...(opts.breakthrough ? { breakthrough: true } : {}) });
  scene.scene.start(opts.travel || opts.breakthrough ? 'run' : playScene(loadSettings(storage).quest));
}
