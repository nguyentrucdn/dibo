import Phaser from 'phaser';
import { createFog } from '../game/fog';
import { loadSave } from '../game/save';
import { CITIES } from '../map/cities';
import { createSpatialIndex } from '../map/spatial';
import type { MapData } from '../map/types';
import { STRINGS } from '../strings';
import { safeStorage, setCtx, type Fact } from './context';

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    const city = CITIES[0];
    const msg = this.add.text(this.scale.width / 2, this.scale.height / 2, STRINGS.loading, { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#333' }).setOrigin(0.5);
    this.load.on('loaderror', () => msg.setText(STRINGS.loadFailed));
    this.load.json('city', city.dataUrl);
    this.load.json('facts', city.factsUrl);
  }

  create() {
    const city = CITIES[0];
    const map = this.cache.json.get('city') as MapData | undefined;
    if (!map) return;
    const storage = safeStorage();
    const save = loadSave(storage);
    setCtx({
      city, map, storage, save,
      index: createSpatialIndex(map),
      facts: (this.cache.json.get('facts') as Record<string, Fact> | undefined) ?? {},
      fog: createFog(map, save.fog[city.id] ?? []),
    });
    this.scene.start('run');
  }
}
