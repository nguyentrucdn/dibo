import Phaser from 'phaser';
import { loadSave } from '../game/save';
import { STRINGS } from '../strings';
import { scrollable } from './CitiesScene';
import { safeStorage } from './context';
import { recordRows } from './menuModel';
import { cityNameOf } from './MenuScene';

const FONT = 'system-ui, -apple-system, sans-serif';

/** Every best you've set, in one place. */
export class RecordsScene extends Phaser.Scene {
  constructor() { super('records'); }

  create() {
    const save = loadSave(safeStorage());
    const rows = recordRows(save, cityNameOf(save));
    const W = this.scale.width, H = this.scale.height, cx = W / 2, panelW = Math.min(420, W - 24);
    const rowH = 26, contentH = 120 + rows.reduce((h, r) => h + (r.header ? rowH + 10 : rowH), 0) + 60;
    let dragged = false;
    let y = Math.max(16, Math.min((H - contentH) / 2, 60));
    this.add.text(cx, y, `🏆 ${STRINGS.records}`, { fontFamily: FONT, fontSize: '28px', color: '#7b1fa2', fontStyle: 'bold' }).setOrigin(0.5, 0);
    this.add.text(cx, y + 42, STRINGS.progress(save.level, save.coins), { fontFamily: FONT, fontSize: '14px', color: '#6d6d6d' }).setOrigin(0.5, 0);
    y += 84;
    const left = cx - panelW / 2, right = cx + panelW / 2;
    if (!rows.length) {
      this.add.text(cx, y + 10, STRINGS.recordsEmpty, { fontFamily: FONT, fontSize: '16px', color: '#5d4037', align: 'center', wordWrap: { width: panelW } }).setOrigin(0.5, 0);
      y += 60;
    }
    for (const r of rows) {
      if (r.header) {
        y += 10;
        this.add.text(left, y, r.label, { fontFamily: FONT, fontSize: '16px', color: '#222', fontStyle: 'bold' });
        this.add.rectangle(cx, y + rowH - 2, panelW, 1, 0xd7c4a3);
      } else {
        this.add.text(left + 12, y + 2, r.label, { fontFamily: FONT, fontSize: '14px', color: '#5d4037' });
        this.add.text(right, y + 2, r.value, { fontFamily: FONT, fontSize: '14px', color: '#222', fontStyle: 'bold' }).setOrigin(1, 0);
      }
      y += rowH;
    }
    const back = this.add.text(cx, y + 20, STRINGS.back, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    back.on('pointerup', () => { if (!dragged) this.scene.start('menu'); });
    this.input.keyboard?.once('keydown-ESC', () => this.scene.start('menu'));
    scrollable(this, contentH, v => { dragged = v; });
    const relayout = () => this.scene.restart();
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }
}
