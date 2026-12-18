import Phaser from 'phaser';
import type { RunState } from '../game/run';
import { Controls } from '../input/controls';
import { STRINGS } from '../strings';

const FONT = 'system-ui, -apple-system, sans-serif';

/** Screen-space overlay scene: timer, task, package mood, goal arrow, OSM credit, controls. */
export class HudScene extends Phaser.Scene {
  controls!: Controls;
  private timer!: Phaser.GameObjects.Text;
  private task!: Phaser.GameObjects.Text;
  private mood!: Phaser.GameObjects.Graphics;
  private arrow!: Phaser.GameObjects.Graphics;
  private dist!: Phaser.GameObjects.Text;
  private credit!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private street!: Phaser.GameObjects.Text;
  private menuBtn!: Phaser.GameObjects.Text;
  private viewBtn!: Phaser.GameObjects.Text;

  constructor() { super('hud'); }

  create() {
    const style = (size: number, color = '#222') => ({ fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold' });
    this.timer = this.add.text(0, 14, '', style(30)).setOrigin(0.5, 0).setStroke('#fff', 5);
    this.task = this.add.text(0, 54, '', { ...style(17), align: 'center' }).setOrigin(0.5, 0).setStroke('#fff', 4);
    this.mood = this.add.graphics();
    this.add.text(18, 16, STRINGS.mood, { fontFamily: FONT, fontSize: '11px', color: '#333', fontStyle: 'bold' }).setDepth(1);
    this.arrow = this.add.graphics();
    this.dist = this.add.text(0, 0, '', style(13)).setOrigin(0.5).setStroke('#fff', 3);
    this.credit = this.add.text(0, 0, STRINGS.osmCredit, { fontFamily: FONT, fontSize: '11px', color: '#333', backgroundColor: '#ffffffaa', padding: { x: 4, y: 2 } }).setOrigin(1, 1);
    this.hint = this.add.text(12, 0, STRINGS.honkHint, { fontFamily: FONT, fontSize: '12px', color: '#333', backgroundColor: '#ffffffaa', padding: { x: 4, y: 2 } }).setOrigin(0, 1);
    this.street = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold', backgroundColor: '#2b3440dd', padding: { x: 12, y: 6 } }).setOrigin(0.5, 1);
    this.hint.setVisible(!this.sys.game.device.input.touch);
    this.controls = new Controls(this);
    this.menuBtn = this.add.text(0, 14, `☰ ${STRINGS.menu}`, { fontFamily: FONT, fontSize: '15px', color: '#333', fontStyle: 'bold', backgroundColor: '#ffffffd9', padding: { x: 10, y: 6 } })
      .setOrigin(1, 0).setInteractive({ useHandCursor: true });
    // Stop the press reaching the joystick, then leave the run.
    this.menuBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.events.emit('menu'); });
    this.input.keyboard?.on('keydown-ESC', () => this.events.emit('menu'));
    this.viewBtn = this.add.text(0, 14, STRINGS.viewButton('map'), { fontFamily: FONT, fontSize: '15px', color: '#333', fontStyle: 'bold', backgroundColor: '#ffffffd9', padding: { x: 10, y: 6 } })
      .setOrigin(1, 0).setInteractive({ useHandCursor: true });
    this.viewBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.events.emit('view'); });
    this.input.keyboard?.on('keydown-V', () => this.events.emit('view'));
    this.setView(this.pendingView);
  }

  private pendingView: 'map' | 'follow' = 'map';

  /** Called by the run scene; may arrive before create() has built the button. */
  setView(view: 'map' | 'follow') {
    this.pendingView = view;
    if (!this.viewBtn?.scene) return;   // not built yet (or left over from the last run)
    this.viewBtn.setText(STRINGS.viewButton(view));
    this.hint.setText(view === 'follow' ? STRINGS.followHint : STRINGS.honkHint);
  }

  render(s: RunState, scooterScreen: { x: number; y: number }, arrowAngle: number, distM: number, street: string | null) {
    const W = this.scale.width, H = this.scale.height;
    this.timer.setPosition(W / 2, 14).setText(`${Math.ceil(s.timeLeftSec)}s`).setColor(s.timeLeftSec < 15 ? '#d33' : '#222');
    const name = s.phase === 'toPickup' ? s.order.pickup.name : s.order.dropoff.name;
    this.task.setPosition(W / 2, 54).setWordWrapWidth(W - 40)
      .setText(s.phase === 'toPickup' ? STRINGS.pickupAt(name) : STRINGS.deliverTo(name));
    this.credit.setPosition(W - 6, H - 4);
    this.menuBtn.setPosition(W - 12, 14);
    this.viewBtn.setPosition(this.menuBtn.x - this.menuBtn.width - 8, 14);
    this.hint.setPosition(6, H - 4).setWordWrapWidth(W - 190);
    // Current street, GPS-style, just above the bottom bar.
    if (street && this.street.text !== street) this.street.setText(street);
    this.street.setVisible(!!street).setPosition(W / 2, H - (this.hint.visible ? this.hint.height + 14 : 24));

    // Package mood bar (top-left)
    this.mood.clear();
    this.mood.fillStyle(0xffffff, 0.85).fillRoundedRect(12, 14, 124, 30, 8);
    const m = s.packageMood / 100;
    this.mood.fillStyle(m > 0.7 ? 0x4caf50 : m > 0.4 ? 0xffb300 : 0xe53935, 1).fillRoundedRect(18, 30, 112 * m, 8, 4);

    // Goal arrow orbiting the scooter
    const r = 66, ax = scooterScreen.x + Math.cos(arrowAngle) * r, ay = scooterScreen.y + Math.sin(arrowAngle) * r;
    this.arrow.clear();
    const color = s.phase === 'toPickup' ? 0x2e7d32 : 0xd81b60;
    const tip = (a: number, d: number) => ({ x: ax + Math.cos(arrowAngle + a) * d, y: ay + Math.sin(arrowAngle + a) * d });
    const p1 = tip(0, 14), p2 = tip(2.5, 11), p3 = tip(-2.5, 11);
    this.arrow.fillStyle(color, 0.95).lineStyle(2, 0xffffff, 1).fillTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y).strokeTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
    this.dist.setPosition(scooterScreen.x + Math.cos(arrowAngle) * (r + 22), scooterScreen.y + Math.sin(arrowAngle) * (r + 22)).setText(`${Math.round(distM)} m`);
  }
}
