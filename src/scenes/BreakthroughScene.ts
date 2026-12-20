import { music } from '../audio/music';
import Phaser from 'phaser';
import { cityInstead, pickNextStop, nextName, startBtTrip, type BtSave } from '../game/breakthroughTrip';
import { createRng, type Rng } from '../game/rng';
import { loadSave, writeSave } from '../game/save';
import { stageFits } from '../game/breakthrough';
import { VEHICLES, VEHICLE_IDS, type VehicleId } from '../game/vehicles';
import { CITIES } from '../map/cities';
import type { MapData } from '../map/types';
import { STRINGS } from '../strings';
import { statusBar } from '../ui/progressBar';
import { beginCity } from './beginCity';
import { safeStorage, type Fact } from './context';
import { loadPlace } from './loadPlace';
import { VEHICLE_TEXTURE, loadVehicleArt } from './vehicleTextures';

const FONT = 'system-ui, -apple-system, sans-serif';
/** How many stops to try in a row before giving up (an unplayable place is swapped for another). */
const MAX_TRIES = 4;
const CITY_IDS = CITIES.map(c => c.id);
const cityName = (id: string) => CITIES.find(c => c.id === id)?.name ?? id;
/** 1–5 dots for a vehicle's top speed. */
export const speedDots = (speed: number) => Math.max(1, Math.min(5, Math.round((speed - 0.55) / 0.18)));

/**
 * Breakthrough: pick a vehicle (a new run), then "Flying to …" while the stage's city loads.
 * `pick`: show the vehicle picker even if a run is saved (after a game over).
 */
export class BreakthroughScene extends Phaser.Scene {
  constructor() { super('breakthrough'); }

  preload() { loadVehicleArt(this); }

  create(data: { pick?: boolean } = {}) {
    this.cameras.main.setBackgroundColor('#fff3e0');
    music.play('battle');
    const save = loadSave(safeStorage());
    if (save.breakthrough && !data.pick) this.fly(save.breakthrough);
    else this.picker();
  }

  private picker() {
    const W = this.scale.width, H = this.scale.height, cx = W / 2;
    const panelW = Math.min(440, W - 24);
    const best = loadSave(safeStorage()).breakthroughBest;
    const headH = best ? 78 : 58;
    const cardH = Phaser.Math.Clamp((H - headH - 60) / VEHICLE_IDS.length - 6, 56, 84), gap = 6;
    const compact = cardH < 66;
    const contentH = headH + VEHICLE_IDS.length * (cardH + gap) + 40;
    let y = Math.max(10, (H - contentH) / 2);
    // Short screens (a phone on its side): drag or scroll the list. A press that turned into a drag isn't a tap.
    let dragged = false;
    const tap = (obj: Phaser.GameObjects.GameObject, fn: () => void) => obj.on('pointerup', () => { if (!dragged) fn(); });
    this.add.text(cx, y, `🚩 ${STRINGS.btPick}`, { fontFamily: FONT, fontSize: '26px', color: '#ff7a1a', fontStyle: 'bold' }).setOrigin(0.5, 0).setStroke('#7a3200', 5);
    if (best) this.add.text(cx, y + 38, STRINGS.btBest(best.stages, best.zaps), { fontFamily: FONT, fontSize: '14px', color: '#5d4037' }).setOrigin(0.5, 0);
    y += headH;
    const rng = createRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    const go = (v: VehicleId) => {
      const storage = safeStorage(), trip = startBtTrip(v, rng, CITY_IDS);
      writeSave(storage, { ...loadSave(storage), breakthrough: trip });
      this.scene.restart({});
    };
    for (const id of VEHICLE_IDS) {
      const v = VEHICLES[id], left = cx - panelW / 2;
      const card = this.add.rectangle(cx, y + cardH / 2, panelW, cardH, 0xffffff, 0.97).setStrokeStyle(2, 0xd7c4a3).setInteractive({ useHandCursor: true });
      const art = cardH - 10;
      // Pointing up the card, like driving away from you.
      this.add.image(left + 8 + art / 2, y + cardH / 2, VEHICLE_TEXTURE[id]).setDisplaySize(art, art).setRotation(-Math.PI / 2);
      if (id === 'tank') this.add.image(left + 8 + art / 2, y + cardH / 2, 'tank-turret').setDisplaySize(art / 2, art / 2).setRotation(-Math.PI / 2);
      const tx = left + art + 18, wrap = { wordWrap: { width: panelW - art - 28 } };
      this.add.text(tx, y + (compact ? 4 : 8), STRINGS.vehicleName[id], { fontFamily: FONT, fontSize: compact ? '15px' : '17px', color: '#222', fontStyle: 'bold' });
      this.add.text(tx + (compact ? 120 : 140), y + (compact ? 6 : 10), `${'♥'.repeat(v.hearts)}`, { fontFamily: FONT, fontSize: compact ? '11px' : '13px', color: '#e53935' });
      this.add.text(tx, y + (compact ? 22 : 30), `${STRINGS.btSpeed} ${'●'.repeat(speedDots(v.speed))}${'○'.repeat(5 - speedDots(v.speed))}`, { fontFamily: FONT, fontSize: '11px', color: '#1565c0' });
      this.add.text(tx, y + (compact ? 35 : 47), STRINGS.vehicleBlurb[id], { fontFamily: FONT, fontSize: compact ? '11px' : '12.5px', color: '#6d6d6d', ...wrap, maxLines: compact ? 1 : 2 });
      card.on('pointerover', () => card.setFillStyle(0xfff8e1, 1));
      card.on('pointerout', () => card.setFillStyle(0xffffff, 0.97));
      tap(card, () => go(id));
      y += cardH + gap;
    }
    const back = this.add.text(cx, y + 8, STRINGS.back, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    tap(back, () => this.scene.start('menu'));
    this.input.keyboard?.once('keydown-ESC', () => this.scene.start('menu'));
    const cam = this.cameras.main.setScroll(0, 0), maxScroll = Math.max(0, contentH + 20 - H);
    if (maxScroll > 0) {
      const clamp = (v: number) => Math.max(0, Math.min(maxScroll, v));
      this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { cam.scrollY = clamp(cam.scrollY + dy); });
      let startY = 0, startScroll = 0;
      this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { dragged = false; startY = p.y; startScroll = cam.scrollY; });
      this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
        if (!p.isDown) return;
        if (Math.abs(p.y - startY) > 8) dragged = true;
        if (dragged) cam.scrollY = clamp(startScroll - (p.y - startY));
      });
    }
    const relayout = () => this.scene.restart({ pick: true });
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }

  private fly(trip: BtSave) {
    const W = this.scale.width, H = this.scale.height;
    const flag = this.add.text(W / 2, H / 2 - 80, '🚩', { fontFamily: FONT, fontSize: '60px' }).setOrigin(0.5);
    this.tweens.add({ targets: flag, y: flag.y - 10, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.add.text(W / 2, H / 2 - 18, STRINGS.btStage(trip.stage), { fontFamily: FONT, fontSize: '18px', color: '#7a3200', fontStyle: 'bold' }).setOrigin(0.5);
    const title = this.add.text(W / 2, H / 2 + 14, '', { fontFamily: FONT, fontSize: '24px', color: '#0d3b66', fontStyle: 'bold', align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5);
    const status = this.add.text(W / 2, H / 2 + 56, '', { fontFamily: FONT, fontSize: '14px', color: '#37474f', align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5);
    const back = this.add.text(W / 2, H - 40, `← ${STRINGS.menu}`, { fontFamily: FONT, fontSize: '15px', color: '#37474f' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    let gone = false;
    const toMenu = () => { gone = true; this.scene.start('menu'); };
    back.on('pointerdown', toMenu);
    this.input.keyboard?.once('keydown-ESC', toMenu);
    // Changed your mind about the vehicle? Give up this run (two taps, so it isn't lost by accident).
    const abandon = this.add.text(W / 2, H - 72, STRINGS.btAbandon, { fontFamily: FONT, fontSize: '13px', color: '#c62828' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    let sure = false;
    abandon.on('pointerdown', () => {
      if (!sure) { sure = true; abandon.setText(STRINGS.btAbandonSure).setFontStyle('bold'); return; }
      gone = true;
      const storage = safeStorage(), { breakthrough: _gone, ...rest } = loadSave(storage);
      writeSave(storage, rest);
      this.scene.restart({ pick: true });
    });
    this.events.once('shutdown', () => { gone = true; });
    void this.loadStage(trip, title, status, () => gone, createRng((Date.now() ^ (Math.random() * 1e9)) >>> 0));
  }

  private async loadStage(trip: BtSave, title: Phaser.GameObjects.Text, status: Phaser.GameObjects.Text, gone: () => boolean, rng: Rng) {
    const storage = safeStorage();
    for (let i = 0; i < MAX_TRIES; i++) {
      writeSave(storage, { ...loadSave(storage), breakthrough: trip });
      title.setText(STRINGS.flyingTo(nextName(trip.next, cityName)));
      const next = trip.next;
      if ('city' in next) {
        const city = CITIES.find(c => c.id === next.city);
        const map = city && await fetchJson<MapData>(city.dataUrl);
        if (gone()) return;
        const facts = city && map ? (await fetchJson<Record<string, Fact>>(city.factsUrl)) ?? {} : {};
        if (gone()) return;
        if (city && map) { beginCity(this, city, map, facts, undefined, { breakthrough: true }); return; }
        this.offerRetry(title, status, STRINGS.loadFailed); return;
      }
      const bar = statusBar(this, status);
      const loaded = await loadPlace(next.place, (m, pct) => { if (!gone()) { status.setOrigin(0.5, 0).setY(title.getBounds().bottom + 12).setText(m); bar(pct); } });
      if (!gone()) bar();
      if (gone()) return;
      // A place whose streets don't reach far enough for a stage counts as unplayable.
      if (!('fail' in loaded) && stageFits(loaded.map)) { beginCity(this, loaded.city, loaded.map, {}, loaded.index, { breakthrough: true }); return; }
      // Map servers busy: fly to a built-in city instead (it ships with the game). Not drivable: somewhere else.
      status.setText(STRINGS.travelSkip(next.place.name));
      const visited = [...trip.visited, next.place.id];
      trip = { ...trip, visited, next: 'reason' in loaded && loaded.reason === 'download' ? cityInstead(visited, rng, CITY_IDS) : pickNextStop(visited, rng, CITY_IDS) };
    }
    writeSave(storage, { ...loadSave(storage), breakthrough: trip });
    this.offerRetry(title, status, STRINGS.btNoPlace);
  }

  private offerRetry(title: Phaser.GameObjects.Text, status: Phaser.GameObjects.Text, why: string) {
    title.setText(STRINGS.btStuck);
    status.setText(why);
    const btn = this.add.text(this.scale.width / 2, status.y + 56, STRINGS.tryAgain, { fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold', backgroundColor: '#1565c0', padding: { x: 22, y: 10 } })
      .setOrigin(0.5).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.scene.restart({}));
  }
}

async function fetchJson<T>(url: string): Promise<T | undefined> {
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : undefined;
  } catch { return undefined; }
}
