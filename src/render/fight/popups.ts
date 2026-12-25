import type Phaser from 'phaser';
import type { Vec2 } from '../../map/types';
import type { Effects } from '../effects';
import { FX, addNumber, type DmgNumber } from './fxRules';

/** Under the enemies' warnings and shots (5.6). */
const DEPTH = 5.55, STREAK_SEC = 1;
/** Yellow at ×2, red at ×8 and over. */
const HEAT = ['#ffeb3b', '#ffd600', '#ffb300', '#ff8f00', '#ff6d00', '#ff3d00', '#d50000'];

/** Damage numbers and kill streaks. The texts are made once and reused. */
export class Popups {
  private numbers: DmgNumber[] = [];
  private pool: Phaser.GameObjects.Text[];
  private streakText: Phaser.GameObjects.Text;
  private streakAge = STREAK_SEC;

  constructor(scene: Phaser.Scene, private readonly fx: Pick<Effects, 'up'>) {
    const text = (size: number) => scene.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: `${size}px`, color: '#fff', fontStyle: 'bold' }).setOrigin(0.5).setDepth(DEPTH).setVisible(false);
    this.pool = Array.from({ length: FX.maxNumbers }, () => text(44).setStroke('#5d1a00', 9));
    this.streakText = text(64).setStroke('#4e1500', 12);
  }

  number(key: string, p: Vec2, n: number): void { addNumber(this.numbers, key, p, n); }
  streak(count: number): void {
    if (count < 2) return;
    this.streakAge = 0;
    this.streakText.setText(`×${count}!`).setColor(HEAT[Math.min(HEAT.length - 1, count - 2)]);
  }

  /** On a 3D street: the same numbers, put where `place` says (`up` metres over a spot; how big a metre is there), or not at all. */
  updateOver(dt: number, me: Vec2, place: (p: Vec2, up: number) => { x: number; y: number; px: number } | null): void {
    for (const n of this.numbers) n.age += dt;
    this.numbers = this.numbers.filter(n => n.age < FX.numberSec);
    this.pool.forEach((t, i) => {
      const n = this.numbers[i], k = n ? n.age / FX.numberSec : 0, at = n && place(n.pos, 6 + 3 * k);
      t.setVisible(!!at); if (!n || !at) return;
      const label = String(Math.max(1, Math.round(n.n))); if (t.text !== label) t.setText(label);
      t.setPosition(at.x, at.y).setRotation(0).setAlpha(Math.min(1, (1 - k) * 3)).setScale(Math.max(0.4, Math.min(1.1, (at.px * (n.n >= 4 ? 3.4 : 2.4)) / 50)) * (1 + 0.5 * Math.max(0, 1 - n.age / 0.1)));
    });
    this.streakAge += dt; const k = this.streakAge / STREAK_SEC, at = k < 1 ? place(me, 8) : null; this.streakText.setVisible(!!at);
    if (at) this.streakText.setPosition(at.x, at.y).setRotation(0).setAlpha(Math.min(1, (1 - k) * 3)).setScale(0.55 * (1 + 0.8 * Math.max(0, 1 - this.streakAge / 0.12)));
  }
  /** `me`: where you are (the streak shows above you). */
  update(dt: number, camRot: number, me: Vec2): void {
    const up = this.fx.up;
    for (const n of this.numbers) n.age += dt;
    this.numbers = this.numbers.filter(n => n.age < FX.numberSec);
    this.pool.forEach((t, i) => {
      const n = this.numbers[i];
      t.setVisible(!!n);
      if (!n) return;
      const k = n.age / FX.numberSec, lift = 5 + 4 * k, label = String(Math.max(1, Math.round(n.n)));
      if (t.text !== label) t.setText(label);
      t.setPosition(n.pos.x + up.x * lift, n.pos.y + up.y * lift).setRotation(-camRot).setAlpha(Math.min(1, (1 - k) * 3))
        .setScale((n.n >= 4 ? 0.15 : 0.11) * (1 + 0.5 * Math.max(0, 1 - n.age / 0.1)));
    });
    this.streakAge += dt;
    const k = this.streakAge / STREAK_SEC;
    this.streakText.setVisible(k < 1);
    if (k < 1) this.streakText.setPosition(me.x + up.x * 11, me.y + up.y * 11).setRotation(-camRot).setAlpha(Math.min(1, (1 - k) * 3)).setScale(0.12 * (1 + 0.8 * Math.max(0, 1 - this.streakAge / 0.12)));
  }
}
