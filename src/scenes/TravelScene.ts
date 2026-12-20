import Phaser from 'phaser';
import { createRng } from '../game/rng';
import { loadSave, writeSave } from '../game/save';
import { skipPlace, startTrip, type TravelSave } from '../game/travel';
import { STRINGS } from '../strings';
import { statusBar } from '../ui/progressBar';
import { beginCity } from './beginCity';
import { safeStorage } from './context';
import { loadPlace } from './loadPlace';

/** How many places to try in a row before giving up (each failed one is swapped for another). */
const MAX_TRIES = 4;
const FONT = 'system-ui, -apple-system, sans-serif';

/**
 * Travel the world: "Flying to …" while the trip's current city downloads, then level play starts there.
 * A place that won't load or isn't playable is swapped for another one on its own.
 */
export class TravelScene extends Phaser.Scene {
  constructor() { super('travel'); }

  create() {
    const W = this.scale.width, H = this.scale.height;
    this.cameras.main.setBackgroundColor('#cfe8ff');
    const plane = this.add.text(W / 2, H / 2 - 70, '✈️', { fontFamily: FONT, fontSize: '64px' }).setOrigin(0.5);
    this.tweens.add({ targets: plane, y: plane.y - 12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const title = this.add.text(W / 2, H / 2 + 6, '', { fontFamily: FONT, fontSize: '24px', color: '#0d3b66', fontStyle: 'bold', align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5);
    const status = this.add.text(W / 2, H / 2 + 50, '', { fontFamily: FONT, fontSize: '14px', color: '#37474f', align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5);
    const back = this.add.text(W / 2, H - 40, `← ${STRINGS.menu}`, { fontFamily: FONT, fontSize: '15px', color: '#37474f' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    let gone = false;
    back.on('pointerdown', () => { gone = true; this.scene.start('menu'); });
    this.events.once('shutdown', () => { gone = true; });
    void this.fly(title, status, () => gone);
  }

  private async fly(title: Phaser.GameObjects.Text, status: Phaser.GameObjects.Text, gone: () => boolean) {
    const storage = safeStorage();
    let save = loadSave(storage);
    const rng = createRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    let trip: TravelSave = save.travel ?? startTrip(rng);
    for (let i = 0; i < MAX_TRIES; i++) {
      save = { ...loadSave(storage), travel: trip };
      writeSave(storage, save);
      title.setText(STRINGS.flyingTo(trip.place.name));
      const bar = statusBar(this, status);
      const loaded = await loadPlace(trip.place, (m, pct) => { if (!gone()) { status.setOrigin(0.5, 0).setY(title.getBounds().bottom + 12).setText(m); bar(pct); } });
      bar();
      if (gone()) return;
      if (!('fail' in loaded)) { beginCity(this, loaded.city, loaded.map, {}, loaded.index, { travel: true }); return; }
      // Couldn't download (offline, busy servers): keep the trip as it is and offer to try again.
      if (loaded.reason === 'download') { this.offerRetry(title, status); return; }
      status.setText(STRINGS.travelSkip(trip.place.name));
      trip = skipPlace(trip, rng);
    }
    this.offerRetry(title, status);
  }

  private offerRetry(title: Phaser.GameObjects.Text, status: Phaser.GameObjects.Text) {
    title.setText(STRINGS.travelStuck);
    status.setText(STRINGS.downloadFailed);
    const W = this.scale.width;
    const btn = this.add.text(W / 2, status.y + 56, STRINGS.tryAgain, { fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold', backgroundColor: '#1565c0', padding: { x: 22, y: 10 } })
      .setOrigin(0.5).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.scene.restart());
  }
}
