import type Phaser from 'phaser';
import { createFog } from '../game/fog';
import { loadSave, loadSettings } from '../game/save';
import type { CityDef } from '../map/cities';
import { solidHouses } from '../map/fitHouses';
import { createSpatialIndex } from '../map/spatial';
import type { MapData } from '../map/types';
import { playScene } from './menuModel';
import { safeStorage, setCtx, type Fact } from './context';

/** Build the game context for a loaded map (built-in city or picked place) and start a run. */
/** `breakthrough`: a Breakthrough stage. */
export function beginCity(scene: Phaser.Scene, city: CityDef, from: MapData, facts: Record<string, Fact>, opts: { breakthrough?: boolean } = {}): void {
  const storage = safeStorage();
  const save = loadSave(storage), map = solidHouses(from);
  setCtx({ city, map, storage, save, index: createSpatialIndex(map), facts, fog: createFog(map, save.fog[city.id] ?? []), ...(opts.breakthrough ? { breakthrough: true } : {}) });
  scene.scene.start(opts.breakthrough ? 'run' : playScene(loadSettings(storage).quest));
}
