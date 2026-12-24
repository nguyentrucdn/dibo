import Phaser from 'phaser';
import { STRINGS } from '../strings';
import { loadSave, loadSettings, writeSave } from '../game/save';
import { groupOf } from './menuModel';
import { safeStorage } from './context';
import type { Fact } from './context';

/** `match`: a round with friends (no stars, and only a way back to the menu); `noCoins` hides the coins line. */
export type ResultData = {
  delivered: boolean; title: string; lines: string[]; stars: number; coins: number; totalCoins: number; explored: number; areaName: string; fact?: Fact;
  match?: boolean; noCoins?: boolean;
  /** The scene it was played in ('run' if not given). */
  play?: 'run' | 'sky';
  /** Travel the world: how the level went, and (when the city is done) where you fly next. */
  travel?: { outcome: 'retry' | 'next' | 'city'; next?: string };
  /** Breakthrough: on to the next city, or the run is over. */
  breakthrough?: { outcome: 'next' | 'over'; next?: string; stage?: number };
};
const FONT = 'system-ui, -apple-system, sans-serif';
/** Seconds before a finished city flies you on by itself. */
const AUTO_FLY_SEC = 5;

export class ResultScene extends Phaser.Scene {
  constructor() { super('result'); }

  create(d: ResultData) {
    const W = this.scale.width, H = this.scale.height, play = d.play ?? 'run';
    this.add.rectangle(0, 0, W, H, 0x000000, 0.35).setOrigin(0).setDepth(-2);
    const panelW = Math.min(360, W - 32);
    const cx = W / 2;
    let y = Math.max(24, H / 2 - (d.fact ? 220 : 130));
    const panel = this.add.graphics();
    const text = (t: string, size: number, color = '#222', bold = true) =>
      this.add.text(cx, y, t, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center', wordWrap: { width: panelW - 32 } }).setOrigin(0.5, 0);

    const top = y;
    y += 20; const title = text(d.title, 28, d.delivered ? '#2e7d32' : '#c62828');
    y += title.height + 6;
    if (!d.match) { const stars = text(STRINGS.stars(d.stars), 34, '#f9a825'); y += stars.height + 4; }
    for (const line of d.lines) { const t = text(line, 15, '#5d4037'); y += t.height + 2; }
    if (d.match && d.lines.length) y += 8;
    if (!d.noCoins) { const coins = text(`${STRINGS.coins(d.coins)}  ·  ${STRINGS.totalCoins(d.totalCoins)}`, 16, '#444', false); y += coins.height + 4; }
    const ex = text(STRINGS.explored(d.explored, d.areaName), 14, '#555', false);
    y += ex.height + 16;

    if (d.fact) {
      const card = this.add.container(0, 0);
      const cardTop = y;
      const head = this.add.text(cx, y + 12, `${STRINGS.readMore} ${d.fact.title}`, { fontFamily: FONT, fontSize: '15px', color: '#5d4037', fontStyle: 'bold', align: 'center', wordWrap: { width: panelW - 56 } }).setOrigin(0.5, 0);
      const body = this.add.text(cx, head.y + head.height + 6, d.fact.fact, { fontFamily: FONT, fontSize: '13px', color: '#4e342e', align: 'center', wordWrap: { width: panelW - 56 } }).setOrigin(0.5, 0);
      const h = body.y + body.height + 12 - cardTop;
      const bg = this.add.graphics().fillStyle(0xfff3e0, 1).fillRoundedRect(cx - panelW / 2 + 12, cardTop, panelW - 24, h, 10);
      const close = this.add.text(cx + panelW / 2 - 20, cardTop + 6, '✕', { fontFamily: FONT, fontSize: '14px', color: '#8d6e63' }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
      card.add([bg, head, body, close]);
      close.on('pointerdown', () => card.setVisible(false));
      y += h + 14;
    }

    if (d.match) {
      // A round with friends: no Next run (the lobby is gone); just back to the menu.
      const btnY = y + 22;
      const btn = this.add.rectangle(cx, btnY, 180, 46, 0xff7a1a).setStrokeStyle(2, 0x7a3200).setInteractive({ useHandCursor: true });
      this.add.text(cx, btnY, STRINGS.menu, { fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
      y = btnY + 23 + 16;
      panel.fillStyle(0xffffff, 0.97).fillRoundedRect(cx - panelW / 2, top, panelW, y - top, 16).setDepth(-1);
      const toMenu = () => { this.scene.stop(play); this.scene.start('menu'); };
      btn.on('pointerdown', toMenu);
      this.input.keyboard?.once('keydown-ESC', toMenu);
      this.input.keyboard?.once('keydown-ENTER', toMenu);
      const relayout = () => this.scene.restart(d);
      this.scale.once('resize', relayout);
      this.events.once('shutdown', () => this.scale.off('resize', relayout));
      return;
    }
    const btnY = y + 22;
    const tr = d.travel, bt = d.breakthrough;
    // Flying on to a new city (Travel or Breakthrough): a blue button that counts down and goes by itself.
    const flying = tr?.outcome === 'city' || bt?.outcome === 'next';
    const label = bt ? (bt.outcome === 'next' ? STRINGS.flyTo(bt.next ?? '') : STRINGS.btRetry(bt.stage ?? 1))
      : !tr ? STRINGS.nextRun : tr.outcome === 'city' ? STRINGS.flyTo(tr.next ?? '') : tr.outcome === 'next' ? STRINGS.nextLevel : STRINGS.tryAgain;
    const btnLabel = this.add.text(cx, btnY, label, { fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
    const btn = this.add.rectangle(cx, btnY, Math.max(180, btnLabel.width + 70), 46, flying ? 0x1565c0 : 0xff7a1a)
      .setStrokeStyle(2, flying ? 0x0d3b66 : 0x7a3200).setInteractive({ useHandCursor: true });
    btnLabel.setDepth(1);
    // In travel mode the levels pick the quest, so there's no "Change quest".
    const menuBtn = this.add.text(tr || bt?.outcome === 'next' ? cx : cx - 60, btnY + 40, STRINGS.menu, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const questBtn = this.add.text(cx + 50, btnY + 40, bt ? STRINGS.btNewRun : STRINGS.changeQuest, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setVisible(!tr && bt?.outcome !== 'next');
    y = btnY + 40 + 12 + 16;
    panel.fillStyle(0xffffff, 0.97).fillRoundedRect(cx - panelW / 2, top, panelW, y - top, 16).setDepth(-1);

    let left = AUTO_FLY_SEC;
    // Breakthrough: on to the next city, or (knocked out) the same stage again.
    const next = bt ? () => { this.scene.stop('run'); this.scene.start('breakthrough', {}); }
      : tr?.outcome === 'city' ? () => { this.scene.stop('run'); this.scene.start('travel'); }
      : () => { this.scene.stop(); this.scene.start(play); };
    // City done: fly on by yourself after a short countdown (the button flies now).
    if (flying) {
      const base = btnLabel.text;
      btnLabel.setText(`${base} (${left})`);
      this.time.addEvent({ delay: 1000, repeat: AUTO_FLY_SEC - 1, callback: () => { left -= 1; btnLabel.setText(`${base} (${left})`); if (left === 0) next(); } });
    }
    const toMenu = () => { this.scene.stop(play); this.scene.start('menu'); };
    btn.on('pointerdown', next);
    menuBtn.on('pointerdown', toMenu);
    questBtn.on('pointerdown', () => {
      this.scene.stop(play);
      if (bt) {
        // New run: forget the saved one and pick a vehicle.
        const st = safeStorage(), { breakthrough: _gone, ...rest } = loadSave(st);
        writeSave(st, rest);
        this.scene.start('breakthrough', { pick: true });
      } else this.scene.start('quest', { group: groupOf(loadSettings(safeStorage()).quest), target: 'current' });
    });
    this.input.keyboard?.once('keydown-ESC', toMenu);
    this.input.keyboard?.once('keydown-ENTER', next);
    // Rebuild the layout on rotate/resize (keeps the fact card state simple: it reappears).
    const relayout = () => this.scene.restart(d);
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }
}
