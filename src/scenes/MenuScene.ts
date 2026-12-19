import Phaser from 'phaser';
import { continueCity, defaultSave, loadSave, writeSave } from '../game/save';
import { CITIES } from '../map/cities';
import { STRINGS } from '../strings';
import { safeStorage } from './context';

const FONT = 'system-ui, -apple-system, sans-serif';
const ORANGE = 0xff7a1a, DARK = 0x7a3200;

/** Start screen: continue, pick a city (with explored %), or wipe progress. */
export class MenuScene extends Phaser.Scene {
  constructor() { super('menu'); }

  create() {
    const storage = safeStorage();
    const save = loadSave(storage);
    const W = this.scale.width, H = this.scale.height, cx = W / 2;
    const panelW = Math.min(420, W - 32);
    const text = (x: number, y: number, t: string, size: number, color = '#222', bold = true) =>
      this.add.text(x, y, t, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center', wordWrap: { width: panelW - 24 } });
    const play = (cityId: string) => {
      const place = save.places?.find(p => p.id === cityId);
      if (place) this.scene.start('place', { place });
      else this.scene.start('boot', { cityId });
    };

    const resumeId = continueCity(save, CITIES.map(c => c.id));
    const contentH = 150 + (resumeId ? 70 : 0) + 34 + (CITIES.length + 2) * 78 + 60;
    let y = Math.max(20, (H - contentH) / 2);

    text(cx, y, 'Dibo', 52, '#ff7a1a').setOrigin(0.5, 0).setStroke('#7a3200', 6);
    y += 66; text(cx, y, STRINGS.tagline, 17, '#5d4037', false).setOrigin(0.5, 0);
    y += 30; text(cx, y, STRINGS.progress(save.level, save.coins), 14, '#6d6d6d', false).setOrigin(0.5, 0);
    y += 44;

    if (resumeId) {
      const name = CITIES.find(c => c.id === resumeId)?.name ?? save.places?.find(p => p.id === resumeId)?.name ?? '';
      const btn = this.add.rectangle(cx, y + 24, panelW, 52, ORANGE).setStrokeStyle(2, DARK).setInteractive({ useHandCursor: true });
      text(cx, y + 24, `▶  ${STRINGS.continueIn(name)}`, 20, '#fff').setOrigin(0.5);
      btn.on('pointerdown', () => play(resumeId));
      y += 70;
    }

    text(cx, y, STRINGS.chooseCity, 15, '#5d4037').setOrigin(0.5, 0);
    y += 28;
    for (const city of CITIES) {
      const card = this.add.rectangle(cx, y + 34, panelW, 66, 0xffffff, 0.95).setStrokeStyle(2, 0xd7c4a3).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + 12, city.name, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 38, city.areaName.replace(/^the /, ''), { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d' });
      this.add.text(cx + panelW / 2 - 16, y + 34, STRINGS.cityExplored(save.explored?.[city.id] ?? 0, (save.fog[city.id]?.length ?? 0) > 0), { fontFamily: FONT, fontSize: '13px', color: '#2e7d32', fontStyle: 'bold' }).setOrigin(1, 0.5);
      card.on('pointerover', () => card.setFillStyle(0xfff3e0, 1));
      card.on('pointerout', () => card.setFillStyle(0xffffff, 0.95));
      card.on('pointerdown', () => this.scene.start('quest', { target: { cityId: city.id } }));
      y += 78;
    }

    {
      const card = this.add.rectangle(cx, y + 34, panelW, 66, 0xfff8e1, 0.95).setStrokeStyle(2, 0xff7a1a).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + 12, `🌍 ${STRINGS.anywhere}`, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 38, STRINGS.anywhereSub, { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d' });
      card.on('pointerover', () => card.setFillStyle(0xfff3e0, 1));
      card.on('pointerout', () => card.setFillStyle(0xfff8e1, 0.95));
      card.on('pointerdown', () => this.scene.start('place'));
      y += 78;
    }

    {
      const card = this.add.rectangle(cx, y + 34, panelW, 66, 0xe8f5e9, 0.95).setStrokeStyle(2, 0x2e7d32).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + 12, `👥 ${STRINGS.playWithFriends}`, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 38, STRINGS.playWithFriendsSub, { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d' });
      card.on('pointerover', () => card.setFillStyle(0xf1f8e9, 1));
      card.on('pointerout', () => card.setFillStyle(0xe8f5e9, 0.95));
      card.on('pointerdown', () => this.scene.start('friends'));
      y += 78;
    }

    if (save.runs > 0) {
      const ng = text(cx, y + 14, STRINGS.newGame, 14, '#c62828').setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
      ng.on('pointerdown', () => this.confirmNewGame(() => { writeSave(storage, defaultSave()); this.scene.restart(); }));
    }

    this.input.keyboard?.once('keydown-ENTER', () => play(resumeId ?? CITIES[0].id));
    const relayout = () => this.scene.restart();
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }

  private confirmNewGame(onErase: () => void) {
    const W = this.scale.width, H = this.scale.height, cx = W / 2, cy = H / 2;
    const w = Math.min(340, W - 32);
    const layer = this.add.container(0, 0).setDepth(10);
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
