import Phaser from 'phaser';
import { CITIES, type CityDef } from '../map/cities';
import type { MapData } from '../map/types';
import { STRINGS } from '../strings';
import type { Fact } from './context';
import { beginCity } from './beginCity';

/** Loads one city's map + facts, builds the game context, then starts a run. */
export class BootScene extends Phaser.Scene {
  private city!: CityDef;
  private failed = false;

  constructor() { super('boot'); }

  init(data: { cityId?: string }) {
    this.city = CITIES.find(c => c.id === data?.cityId) ?? CITIES[0];
    this.failed = false;
  }

  preload() {
    const id = this.city.id;
    const msg = this.add.text(this.scale.width / 2, this.scale.height / 2, STRINGS.loading, { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#333', align: 'center', wordWrap: { width: this.scale.width - 40 } }).setOrigin(0.5);
    // Facts are optional; only a missing map is fatal.
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      if (file.key === `city:${id}`) { this.failed = true; msg.setText(STRINGS.loadFailed); }
    });
    if (!this.cache.json.exists(`city:${id}`)) this.load.json(`city:${id}`, this.city.dataUrl);
    if (!this.cache.json.exists(`facts:${id}`)) this.load.json(`facts:${id}`, this.city.factsUrl);
  }

  create() {
    const city = this.city;
    const map = this.cache.json.get(`city:${city.id}`) as MapData | undefined;
    if (this.failed || !map) return;
    beginCity(this, city, map, (this.cache.json.get(`facts:${city.id}`) as Record<string, Fact> | undefined) ?? {});
  }
}
