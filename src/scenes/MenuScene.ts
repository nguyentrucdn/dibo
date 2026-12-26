import { music } from '../audio/music';
import Phaser from 'phaser';
import { continueCity, defaultSave, loadSave, loadSettings, writeSave, writeSettings, type SaveData, type SavedPlace } from '../game/save';
import { sfx } from '../audio/sfx';
import { asksHome, homeAt, moveHome, setHome, stillHome } from '../game/home';
import { WORLD_PLACES } from '../map/worldPlaces';
import { menuTiles, type TileId } from './menuModel';
import { CITIES } from '../map/cities';
import { canLocate, locate, mayLocate } from './locate';
import { tapGuard } from './tapGuard';
import { STRINGS } from '../strings';
import { safeStorage } from './context';

const FONT = 'system-ui, -apple-system, sans-serif';
const ORANGE = 0xff7a1a, DARK = 0x7a3200;
/** Each mode's tile colours: fill and border. */
const TILE_COLORS: Record<TileId, [number, number]> = {
  deliveries: [0xfff3e0, 0xff7a1a], battle: [0xffebee, 0xc62828], battle2d: [0xe3f2fd, 0x1565c0], challenges: [0xfff8e1, 0xf9a825],
  friends: [0xe8f5e9, 0x2e7d32], records: [0xf3e5f5, 0x7b1fa2],
};

/** Start screen: continue, the modes (each with what's in progress), sound toggles, or wipe progress. */
export class MenuScene extends Phaser.Scene {
  constructor() { super('menu'); }

  create() {
    music.play('city');
    sfx.hush();
    const storage = safeStorage();
    const save = loadSave(storage);
    const W = this.scale.width, H = this.scale.height, cx = W / 2;
    // The menu can be taller than the screen: drag or scroll it. A press that turned into a drag isn't a tap.
    let dragged = false;
    const guard = tapGuard(this.input);
    const tap = (obj: Phaser.GameObjects.GameObject, fn: () => void) => guard.tap(obj, () => { if (!dragged) fn(); });
    const panelW = Math.min(460, W - 24);
    const text = (x: number, y: number, t: string, size: number, color = '#222', bold = true) =>
      this.add.text(x, y, t, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center', wordWrap: { width: panelW - 24 } });
    const { home } = loadSettings(storage);
    const play = (cityId: string) => {
      const place = save.places?.find(p => p.id === cityId) ?? (home?.id === cityId ? home : undefined);
      if (place) this.scene.start('place', { place });
      else this.scene.start('boot', { cityId });
    };

    // Where you left off; before your first run, your own town.
    const goOn = continueCity(save, CITIES.map(c => c.id)), resumeId = goOn ?? home?.id ?? null;
    const tiles = menuTiles(save, cityNameOf(save), loadSettings(storage).flatBattles);
    const rows = Math.ceil(tiles.length / 2), tileH = H < 640 ? 76 : 92, gap = 10;
    const contentH = 150 + (resumeId ? 70 : 0) + rows * (tileH + gap) + 50;
    let y = Math.max(16, (H - contentH) / 2);

    // Sound and music toggles, top right.
    const toggle = (x: number, label: () => string, fn: () => void) => {
      const b = this.add.text(x, 12, label(), { fontFamily: FONT, fontSize: '16px', color: '#333', backgroundColor: '#ffffffd9', padding: { x: 9, y: 5 } })
        .setOrigin(1, 0).setInteractive({ useHandCursor: true }).setScrollFactor(0).setDepth(5);
      b.on('pointerup', () => { sfx.unlock(); fn(); b.setText(label()); musicBtn?.setAlpha(music.isEnabled && !sfx.muted ? 1 : 0.45); });
      return b;
    };
    const soundBtn = toggle(W - 12, () => (sfx.muted ? '🔇' : '🔊'), () => {
      sfx.setMuted(!sfx.muted);
      const { sound: _o, ...rest } = loadSettings(storage);
      writeSettings(storage, sfx.muted ? { ...rest, sound: false } : rest);
    });
    const musicBtn: Phaser.GameObjects.Text = toggle(soundBtn.x - soundBtn.width - 8, () => '🎵', () => {
      music.setEnabled(!music.isEnabled);
      const { music: _o, ...rest } = loadSettings(storage);
      writeSettings(storage, music.isEnabled ? rest : { ...rest, music: false });
    });
    musicBtn.setAlpha(music.isEnabled && !sfx.muted ? 1 : 0.45);

    const name = this.add.text(cx, y, STRINGS.title, { fontFamily: FONT, fontSize: '52px', color: '#ff7a1a', fontStyle: 'bold' }).setOrigin(0.5, 0).setStroke('#7a3200', 6);
    // (On one line, however narrow the phone.)
    const fits = Math.min(1, (W - 24) / name.width); name.setScale(fits).setY(y + (name.height * (1 - fits)) / 2);
    y += 66; text(cx, y, STRINGS.tagline, W < 345 ? 13 : W < 430 ? 15 : 17, '#5d4037', false).setOrigin(0.5, 0);
    y += 30; text(cx, y, STRINGS.progress(save.level, save.coins), 14, '#6d6d6d', false).setOrigin(0.5, 0);
    y += 44;

    if (resumeId) {
      const label = resumeId !== home?.id ? STRINGS.continueIn(cityNameOf(save)(resumeId)) : goOn ? STRINGS.continueHome : STRINGS.playHome;
      const btn = this.add.rectangle(cx, y + 24, panelW, 52, ORANGE).setStrokeStyle(2, DARK).setInteractive({ useHandCursor: true });
      text(cx, y + 24, `▶  ${label}`, 20, '#fff').setOrigin(0.5);
      tap(btn, () => play(resumeId));
      y += 70;
    }

    // The modes, two to a row; an odd one out takes the whole last row.
    const halfW = (panelW - gap) / 2;
    const go: Record<TileId, () => void> = {
      deliveries: () => this.scene.start('quest', { group: 'deliveries' }),
      battle: () => this.scene.start('quest', { group: 'battle' }),
      battle2d: () => this.scene.start('quest', { group: 'battle2d' }),
      challenges: () => this.scene.start('quest', { group: 'challenges' }),
      friends: () => this.scene.start('friends', {}),   // fresh: not last visit's code or error
      records: () => this.scene.start('records'),
    };
    tiles.forEach((t, i) => {
      const [fill, stroke] = TILE_COLORS[t.id];
      const x = cx - panelW / 2 + (i % 2) * (halfW + gap), colW = i % 2 === 0 && i === tiles.length - 1 ? panelW : halfW, top = y + Math.floor(i / 2) * (tileH + gap);
      const card = this.add.rectangle(x + colW / 2, top + tileH / 2, colW, tileH, fill, 0.96).setStrokeStyle(2, stroke).setInteractive({ useHandCursor: true });
      const wrap = { wordWrap: { width: colW - 20 } };
      // Narrow tiles (phones): the title may take two lines, the subtitle follows it.
      const narrow = colW < 220;
      const title = this.add.text(x + 10, top + 8, `${t.icon} ${t.title}`, { fontFamily: FONT, fontSize: narrow ? '15px' : tileH < 90 ? '16px' : '18px', color: '#222', fontStyle: 'bold', ...wrap, maxLines: 2 });
      const subY = title.y + title.height + 4;
      this.add.text(x + 10, subY, t.sub, { fontFamily: FONT, fontSize: '12px', color: '#5f5f5f', ...wrap, maxLines: Math.max(1, Math.floor((top + tileH - 6 - subY) / 15)) });
      card.on('pointerover', () => card.setFillStyle(0xffffff, 1));
      card.on('pointerout', () => card.setFillStyle(fill, 0.96));
      tap(card, go[t.id]);
    });
    y += rows * (tileH + gap);

    if (save.runs > 0) {
      const ng = text(cx, y + 10, STRINGS.newGame, 14, '#c62828').setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
      tap(ng, () => this.confirmNewGame(() => { writeSave(storage, defaultSave()); this.scene.restart(); }));
    }

    const cam = this.cameras.main.setScroll(0, 0);
    const maxScroll = Math.max(0, contentH + 30 - H);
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
    this.input.keyboard?.once('keydown-ENTER', () => (resumeId ? play(resumeId) : this.scene.start('quest', { group: 'deliveries' })));
    if (asksHome(loadSettings(storage), canLocate())) this.askHome();
    else if (home && !MenuScene.looked) void this.moved(home);
    const relayout = () => this.scene.restart();
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }

  /** Looked for you again since the game was opened. */
  private static looked = false;
  /** You've travelled: your own town is the one you're in now. (Never asks: only if the browser may tell.) */
  private async moved(home: SavedPlace) {
    MenuScene.looked = true;
    if (!await mayLocate()) return;
    const at = await locate().catch(() => null); if (!at || stillHome(home, at.lat, at.lon)) return;
    const storage = safeStorage(), save = loadSave(storage), to = homeAt(at.lat, at.lon, save.places);
    writeSave(storage, moveHome(storage, save, to));
    if (this.scene.isActive()) this.scene.restart();
  }

  /** Once: would you like to start in your own town? The browser asks only after a yes here. */
  private askHome() {
    const W = this.scale.width, H = this.scale.height, cx = W / 2, w = Math.min(380, W - 32), storage = safeStorage();
    const font = (size: number, color: string, bold = false) => ({ fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center', wordWrap: { width: w - 40 } });
    const layer = this.add.container(0, 0).setDepth(10).setScrollFactor(0), shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.45).setOrigin(0).setInteractive();
    const title = this.add.text(cx, 0, STRINGS.homeAsk, font(20, '#222', true)).setOrigin(0.5, 0), why = this.add.text(cx, 0, STRINGS.homeWhy, font(15, '#444')).setOrigin(0.5, 0);
    const h = 20 + title.height + 10 + why.height + 18 + 46 + 14 + 24 + 16, top = (H - h) / 2; title.setY(top + 20); why.setY(title.y + title.height + 10);
    const yesY = why.y + why.height + 18 + 23, box = this.add.graphics().fillStyle(0xffffff, 1).fillRoundedRect(cx - w / 2, top, w, h, 14);
    const yes = this.add.rectangle(cx, yesY, w - 40, 46, ORANGE).setInteractive({ useHandCursor: true }), yesT = this.add.text(cx, yesY, STRINGS.useMyLocation, font(17, '#fff', true)).setOrigin(0.5);
    const no = this.add.text(cx, yesY + 23 + 14 + 12, STRINGS.notNow, { ...font(15, '#555'), padding: { x: 30, y: 6 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    layer.add([shade, box, title, why, yes, yesT, no]);
    const asked = () => writeSettings(storage, { ...loadSettings(storage), askedHome: true }), { tap } = tapGuard(this.input);
    tap(no, () => { asked(); layer.destroy(); });
    let busy = false;
    tap(yes, () => {
      if (busy) return; busy = true; yesT.setText(STRINGS.locating); yes.setAlpha(0.6);
      locate().then(({ lat, lon }) => {
        const save = loadSave(storage); writeSave(storage, setHome(storage, save, homeAt(lat, lon, save.places)));
        if (this.scene.isActive()) this.scene.restart();
      }, () => {
        asked(); if (!layer.active) return;
        why.setText(`${STRINGS.locateFailed}\n${STRINGS.homeLater}`); yes.setVisible(false).disableInteractive(); yesT.setVisible(false); no.setText(STRINGS.ok).setY(yesY);
      });
    });
  }

  private confirmNewGame(onErase: () => void) {
    const W = this.scale.width, H = this.scale.height, cx = W / 2, cy = H / 2;
    const w = Math.min(340, W - 32);
    const layer = this.add.container(0, 0).setDepth(10).setScrollFactor(0);   // stays on screen when the menu is scrolled
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.45).setOrigin(0).setInteractive();
    const box = this.add.graphics().fillStyle(0xffffff, 1).fillRoundedRect(cx - w / 2, cy - 90, w, 180, 14);
    const msg = this.add.text(cx, cy - 66, STRINGS.newGameConfirm, { fontFamily: FONT, fontSize: '16px', color: '#222', align: 'center', wordWrap: { width: w - 40 } }).setOrigin(0.5, 0);
    const erase = this.add.rectangle(cx, cy + 26, w - 40, 42, 0xc62828).setInteractive({ useHandCursor: true });
    const eraseT = this.add.text(cx, cy + 26, STRINGS.erase, { fontFamily: FONT, fontSize: '16px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
    const cancel = this.add.text(cx, cy + 66, STRINGS.cancel, { fontFamily: FONT, fontSize: '15px', color: '#555' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    layer.add([shade, box, msg, erase, eraseT, cancel]);
    erase.on('pointerdown', onErase);
    cancel.on('pointerdown', () => layer.destroy());
  }
}

/** A city or place's display name: built-in cities, saved Anywhere places and Breakthrough's world cities. */
export const cityNameOf = (save: SaveData) => (id: string) =>
  CITIES.find(c => c.id === id)?.name ?? save.places?.find(p => p.id === id)?.name.split(' · ')[0] ?? WORLD_PLACES.find(p => p.id === id)?.name.split(' · ')[0] ?? id;
