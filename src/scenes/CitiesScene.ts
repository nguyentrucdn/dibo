import Phaser from 'phaser';
import { loadSave, loadSettings } from '../game/save';
import { groupOf } from './menuModel';
import { CITIES } from '../map/cities';
import { STRINGS } from '../strings';
import { tapGuard } from './tapGuard';
import { safeStorage } from './context';

const FONT = 'system-ui, -apple-system, sans-serif';
/** Height of one row of city cards. */
const CITY_ROW = 88;

/** Pick the city for the game you chose (with how much you've explored), or Anywhere in the world. */
export class CitiesScene extends Phaser.Scene {
  constructor() { super('cities'); }

  create() {
    const save = loadSave(safeStorage()), { quest, home } = loadSettings(safeStorage());
    const W = this.scale.width, H = this.scale.height, cx = W / 2, panelW = Math.min(460, W - 24);
    // The cities, then an Anywhere card.
    const rows = Math.ceil((CITIES.length + 1) / 2), contentH = 90 + (home ? 72 : 0) + rows * CITY_ROW + 40;
    const { tap, setDragged } = tapGuard(this.input);
    let y = Math.max(16, (H - contentH) / 2);
    this.add.text(cx, y, STRINGS.questTitle[quest], { fontFamily: FONT, fontSize: '28px', color: '#ff7a1a', fontStyle: 'bold', align: 'center', wordWrap: { width: panelW } }).setOrigin(0.5, 0).setStroke('#7a3200', 5);
    this.add.text(cx, y + 42, STRINGS.chooseCity, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0);
    y += 76;
    const colW = (panelW - 10) / 2;
    if (home) {
      // Your own town comes first.
      const card = this.add.rectangle(cx, y + 31, panelW, 62, 0xff7a1a).setStrokeStyle(2, 0x7a3200).setInteractive({ useHandCursor: true }), left = cx - panelW / 2 + 14;
      this.add.text(left, y + 9, `📍 ${STRINGS.myTown}`, { fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold' });
      this.add.text(left, y + 35, [STRINGS.homeSub, ...(save.explored?.[home.id] ? [STRINGS.cityExplored(save.explored[home.id], true)] : [])].join(' · '), { fontFamily: FONT, fontSize: '13px', color: '#fff' });
      tap(card, () => this.scene.start('place', { place: home }));
      y += 72;
    }
    CITIES.forEach((city, i) => {
      const x = cx - panelW / 2 + (i % 2) * (colW + 10), top = y + Math.floor(i / 2) * CITY_ROW;
      const card = this.add.rectangle(x + colW / 2, top + 39, colW, 78, 0xffffff, 0.95).setStrokeStyle(2, 0xd7c4a3).setInteractive({ useHandCursor: true });
      const wrap = { wordWrap: { width: colW - 24 } };
      this.add.text(x + 12, top + 9, city.name, { fontFamily: FONT, fontSize: '17px', color: '#222', fontStyle: 'bold', ...wrap });
      this.add.text(x + 12, top + 33, city.areaName.replace(/^the /, ''), { fontFamily: FONT, fontSize: '12px', color: '#6d6d6d', ...wrap });
      this.add.text(x + 12, top + 53, STRINGS.cityExplored(save.explored?.[city.id] ?? 0, (save.fog[city.id]?.length ?? 0) > 0), { fontFamily: FONT, fontSize: '12px', color: '#2e7d32', fontStyle: 'bold' });
      card.on('pointerover', () => card.setFillStyle(0xfff3e0, 1));
      card.on('pointerout', () => card.setFillStyle(0xffffff, 0.95));
      tap(card, () => this.scene.start('boot', { cityId: city.id }));
    });
    {
      // Anywhere: search any town, or use your location.
      const i = CITIES.length, x = cx - panelW / 2 + (i % 2) * (colW + 10), top = y + Math.floor(i / 2) * CITY_ROW;
      const card = this.add.rectangle(x + colW / 2, top + 39, colW, 78, 0xfff8e1, 0.95).setStrokeStyle(2, 0xf9a825).setInteractive({ useHandCursor: true });
      this.add.text(x + 12, top + 9, `🌍 ${STRINGS.anywhereCard}`, { fontFamily: FONT, fontSize: '17px', color: '#222', fontStyle: 'bold', wordWrap: { width: colW - 24 } });
      this.add.text(x + 12, top + 33, STRINGS.anywhereSub, { fontFamily: FONT, fontSize: '12px', color: '#6d6d6d', wordWrap: { width: colW - 24 }, maxLines: 2 });
      // `{}`: started with no data, Phaser hands the screen last visit's place (and it would download it again).
      tap(card, () => this.scene.start('place', {}));
    }
    y += rows * CITY_ROW;
    const back = this.add.text(cx, y + 8, STRINGS.back, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    const toGames = () => this.scene.start('quest', { group: groupOf(quest, loadSettings(safeStorage()).flatBattles) });
    tap(back, toGames);
    this.input.keyboard?.once('keydown-ESC', toGames);
    scrollable(this, contentH, setDragged);
    const relayout = () => this.scene.restart();
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }
}

/** Drag or wheel to scroll a screen taller than the window; a press that became a drag isn't a tap. */
export function scrollable(scene: Phaser.Scene, contentH: number, setDragged: (v: boolean) => void) {
  const cam = scene.cameras.main.setScroll(0, 0), maxScroll = Math.max(0, contentH + 30 - scene.scale.height);
  if (maxScroll <= 0) return;
  const clamp = (v: number) => Math.max(0, Math.min(maxScroll, v));
  scene.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { cam.scrollY = clamp(cam.scrollY + dy); });
  let startY = 0, startScroll = 0, dragging = false;
  scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => { dragging = false; setDragged(false); startY = p.y; startScroll = cam.scrollY; });
  scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (!p.isDown) return;
    if (Math.abs(p.y - startY) > 8) { dragging = true; setDragged(true); }
    if (dragging) cam.scrollY = clamp(startScroll - (p.y - startY));
  });
}
