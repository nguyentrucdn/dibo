import { LEVELS_PER_CITY } from '../game/travel';
import { nextName } from '../game/breakthroughTrip';
import Phaser from 'phaser';
import { continueCity, defaultSave, loadSave, writeSave } from '../game/save';
import { CITIES } from '../map/cities';
import { STRINGS } from '../strings';
import { safeStorage } from './context';

const FONT = 'system-ui, -apple-system, sans-serif';
const ORANGE = 0xff7a1a, DARK = 0x7a3200;
/** Height of one row of city cards. */
const CITY_ROW = 88;

/** Start screen: continue, pick a city (with explored %), or wipe progress. */
export class MenuScene extends Phaser.Scene {
  constructor() { super('menu'); }

  create() {
    const storage = safeStorage();
    const save = loadSave(storage);
    const W = this.scale.width, H = this.scale.height, cx = W / 2;
    // The menu can be taller than the screen: drag or scroll it. A press that turned into a drag isn't a tap.
    let dragged = false;
    const tap = (obj: Phaser.GameObjects.GameObject, fn: () => void) => obj.on('pointerup', () => { if (!dragged) fn(); });
    const panelW = Math.min(420, W - 32);
    const text = (x: number, y: number, t: string, size: number, color = '#222', bold = true) =>
      this.add.text(x, y, t, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center', wordWrap: { width: panelW - 24 } });
    const play = (cityId: string) => {
      const place = save.places?.find(p => p.id === cityId);
      if (place) this.scene.start('place', { place });
      else this.scene.start('boot', { cityId });
    };

    // Last played a Travel the world stop: Continue picks the trip back up.
    // (World places have w- ids; right after a city is done, lastCity is still the city you just left.)
    const resumeTrip = !!save.travel && !!save.lastCity?.startsWith('w-');
    const resumeId = resumeTrip ? null : continueCity(save, CITIES.map(c => c.id));
    const rows = Math.ceil(CITIES.length / 2);
    const contentH = 150 + (resumeId || resumeTrip ? 70 : 0) + 34 + rows * CITY_ROW + 4 * 78 + 60;
    let y = Math.max(20, (H - contentH) / 2);

    text(cx, y, 'Dibo', 52, '#ff7a1a').setOrigin(0.5, 0).setStroke('#7a3200', 6);
    y += 66; text(cx, y, STRINGS.tagline, 17, '#5d4037', false).setOrigin(0.5, 0);
    y += 30; text(cx, y, STRINGS.progress(save.level, save.coins), 14, '#6d6d6d', false).setOrigin(0.5, 0);
    y += 44;

    if (resumeId || resumeTrip) {
      const name = resumeTrip ? save.travel!.place.name.split(' · ')[0] : CITIES.find(c => c.id === resumeId)?.name ?? save.places?.find(p => p.id === resumeId)?.name ?? '';
      const btn = this.add.rectangle(cx, y + 24, panelW, 52, ORANGE).setStrokeStyle(2, DARK).setInteractive({ useHandCursor: true });
      text(cx, y + 24, `▶  ${STRINGS.continueIn(name)}`, 20, '#fff').setOrigin(0.5);
      tap(btn, () => (resumeTrip ? this.scene.start('travel') : play(resumeId!)));
      y += 70;
    }

    text(cx, y, STRINGS.chooseCity, 15, '#5d4037').setOrigin(0.5, 0);
    y += 28;
    // Cities two to a row: name, area, and how much you've explored.
    const colW = (panelW - 10) / 2;
    CITIES.forEach((city, i) => {
      const x = cx - panelW / 2 + (i % 2) * (colW + 10), top = y + Math.floor(i / 2) * CITY_ROW;
      const card = this.add.rectangle(x + colW / 2, top + 39, colW, 78, 0xffffff, 0.95).setStrokeStyle(2, 0xd7c4a3).setInteractive({ useHandCursor: true });
      const wrap = { wordWrap: { width: colW - 24 } };
      this.add.text(x + 12, top + 9, city.name, { fontFamily: FONT, fontSize: '17px', color: '#222', fontStyle: 'bold', ...wrap });
      this.add.text(x + 12, top + 33, city.areaName.replace(/^the /, ''), { fontFamily: FONT, fontSize: '12px', color: '#6d6d6d', ...wrap });
      this.add.text(x + 12, top + 53, STRINGS.cityExplored(save.explored?.[city.id] ?? 0, (save.fog[city.id]?.length ?? 0) > 0), { fontFamily: FONT, fontSize: '12px', color: '#2e7d32', fontStyle: 'bold' });
      card.on('pointerover', () => card.setFillStyle(0xfff3e0, 1));
      card.on('pointerout', () => card.setFillStyle(0xffffff, 0.95));
      tap(card, () => this.scene.start('quest', { target: { cityId: city.id } }));
    });
    y += rows * CITY_ROW;

    {
      // Travel the world: 5 levels a city, then fly on.
      const card = this.add.rectangle(cx, y + 34, panelW, 66, 0xe3f2fd, 0.95).setStrokeStyle(2, 0x1565c0).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      const trip = save.travel;
      this.add.text(left, y + 12, `✈️ ${STRINGS.travel}`, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 38, trip ? STRINGS.travelContinue(trip.place.name.split(' · ')[0], trip.level, LEVELS_PER_CITY) : STRINGS.travelSub,
        { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d', wordWrap: { width: panelW - 32 } });
      card.on('pointerover', () => card.setFillStyle(0xeef6ff, 1));
      card.on('pointerout', () => card.setFillStyle(0xe3f2fd, 0.95));
      tap(card, () => this.scene.start('travel'));
      y += 78;
    }

    {
      // Breakthrough: fight across a city to the flag, then on to a harder one.
      const card = this.add.rectangle(cx, y + 34, panelW, 66, 0xffebee, 0.95).setStrokeStyle(2, 0xc62828).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      const run = save.breakthrough;
      this.add.text(left, y + 12, `🚩 ${STRINGS.breakthrough}`, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 38, run ? STRINGS.btContinue(run.stage, nextName(run.next, id => CITIES.find(c => c.id === id)?.name ?? id)) : STRINGS.breakthroughSub,
        { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d', wordWrap: { width: panelW - 32 } });
      card.on('pointerover', () => card.setFillStyle(0xfff5f5, 1));
      card.on('pointerout', () => card.setFillStyle(0xffebee, 0.95));
      tap(card, () => this.scene.start('breakthrough', {}));
      y += 78;
    }

    {
      const card = this.add.rectangle(cx, y + 34, panelW, 66, 0xfff8e1, 0.95).setStrokeStyle(2, 0xff7a1a).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + 12, `🌍 ${STRINGS.anywhere}`, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 38, STRINGS.anywhereSub, { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d' });
      card.on('pointerover', () => card.setFillStyle(0xfff3e0, 1));
      card.on('pointerout', () => card.setFillStyle(0xfff8e1, 0.95));
      tap(card, () => this.scene.start('place'));
      y += 78;
    }

    {
      const card = this.add.rectangle(cx, y + 34, panelW, 66, 0xe8f5e9, 0.95).setStrokeStyle(2, 0x2e7d32).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + 12, `👥 ${STRINGS.playWithFriends}`, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 38, STRINGS.playWithFriendsSub, { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d' });
      card.on('pointerover', () => card.setFillStyle(0xf1f8e9, 1));
      card.on('pointerout', () => card.setFillStyle(0xe8f5e9, 0.95));
      tap(card, () => this.scene.start('friends'));
      y += 78;
    }

    if (save.runs > 0) {
      const ng = text(cx, y + 14, STRINGS.newGame, 14, '#c62828').setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
      tap(ng, () => this.confirmNewGame(() => { writeSave(storage, defaultSave()); this.scene.restart(); }));
    }

    const cam = this.cameras.main.setScroll(0, 0);
    const maxScroll = Math.max(0, contentH + 40 - H);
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
    this.input.keyboard?.once('keydown-ENTER', () => (resumeTrip ? this.scene.start('travel') : play(resumeId ?? CITIES[0].id)));
    const relayout = () => this.scene.restart();
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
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
