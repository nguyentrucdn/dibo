import Phaser from 'phaser';
import type { RunInput } from '../game/run';
import { carKeysToDrive, joystickToDrive, keysToDrive, pedalStep } from './joystick';
import { rotateVec, type ViewMode } from '../render/view';
import { buttonSpots } from './buttonSpots';
import { specialPress, type PressState } from './specialPress';

const STICK_R = 60;

/** Keyboard (arrows/WASD + Space, X = SPECIAL) and touch (left-side floating joystick + honk button). The SPECIAL button (Survival) shows on every device, since it carries the ammo count; so do dash (Z) and the skill (C), which show their recharge. */
export class Controls {
  private keys: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd' | 'space', Phaser.Input.Keyboard.Key> | null;
  private stick: { id: number; base: Phaser.Math.Vector2; cur: Phaser.Math.Vector2 } | null = null;
  private honkQueued = false;
  private g: Phaser.GameObjects.Graphics;
  private honkBtn: Phaser.GameObjects.Arc;
  private honkLabel: Phaser.GameObjects.Text;
  private btnHeld = false;
  private pedal = 0;
  /** SPECIAL: the button (shown only while setSpecial has text), X key, and the tap/hold state. */
  private specBtn: Phaser.GameObjects.Arc;
  private specLabel: Phaser.GameObjects.Text;
  private specHeld = false;
  /** A press since the last read, so a tap shorter than one frame still counts. */
  private specQueued = false;
  private specOn = false;
  private press: PressState = { downSec: null, swapped: false };
  /** Dash and the skill: shown only while setAbilities has something to show. `queued`: pressed since the last read. */
  private moves: Record<'dash' | 'skill', { btn: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text; queued: boolean; share: number }>;
  private rings: Phaser.GameObjects.Graphics;
  private movesOn = false;
  private xKey: Phaser.Input.Keyboard.Key | null;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    this.keys = kb ? kb.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D', space: 'SPACE' }) as never : null;
    // Event-based so a tap shorter than one frame still counts.
    kb?.on('keydown-SPACE', (e: KeyboardEvent) => { if (!e.repeat) this.honkQueued = true; });
    scene.input.addPointer(2);
    this.g = scene.add.graphics().setDepth(10);
    this.honkBtn = scene.add.circle(0, 0, 34, 0xffffff, 0.75).setStrokeStyle(3, 0x333333, 0.6).setDepth(10).setInteractive();
    this.honkBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { this.honkQueued = true; this.btnHeld = true; e.stopPropagation(); });
    this.honkBtn.on('pointerup', () => { this.btnHeld = false; });
    this.honkBtn.on('pointerout', () => { this.btnHeld = false; });
    const label = this.honkLabel = scene.add.text(0, 0, 'BEEP', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#333', fontStyle: 'bold' }).setOrigin(0.5).setDepth(11);
    this.xKey = kb ? kb.addKey('X') : null;
    kb?.on('keydown-X', (e: KeyboardEvent) => { if (!e.repeat) this.specQueued = true; });
    this.specBtn = scene.add.circle(0, 0, 28, 0xffffff, 0.75).setStrokeStyle(3, 0x333333, 0.6).setDepth(10).setInteractive();
    this.specBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { this.specQueued = true; this.specHeld = true; e.stopPropagation(); });
    this.specBtn.on('pointerup', () => { this.specHeld = false; });
    this.specBtn.on('pointerout', () => { this.specHeld = false; });
    this.specLabel = scene.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#333', fontStyle: 'bold' }).setOrigin(0.5).setDepth(11);
    this.rings = scene.add.graphics().setDepth(10.5);
    const move = (icon: string, key: string) => {
      const btn = scene.add.circle(0, 0, 26, 0xffffff, 0.75).setStrokeStyle(3, 0x333333, 0.35).setDepth(10).setInteractive().setVisible(false);
      const text = scene.add.text(0, 0, icon, { fontFamily: 'system-ui, sans-serif', fontSize: '22px', color: '#333' }).setOrigin(0.5).setDepth(11).setVisible(false);
      const m = { btn, label: text, queued: false, share: 1 };
      // Dash reaches into the joystick's side of a phone: a press here must not start the stick.
      btn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { m.queued = true; e.stopPropagation(); });
      kb?.on(`keydown-${key}`, (e: KeyboardEvent) => { if (!e.repeat) m.queued = true; });
      return m;
    };
    this.moves = { dash: move('💨', 'Z'), skill: move('', 'C') };
    const place = () => {
      const at = buttonSpots(scene.scale.width, scene.scale.height);
      for (const k of ['dash', 'skill'] as const) { this.moves[k].btn.setPosition(at[k].x, at[k].y); this.moves[k].label.setPosition(at[k].x, at[k].y); }
      this.drawRings();
      this.honkBtn.setPosition(at.fire.x, at.fire.y); label.setPosition(this.honkBtn.x, this.honkBtn.y);
      this.specBtn.setPosition(at.special.x, at.special.y); this.specLabel.setPosition(this.specBtn.x, this.specBtn.y);
      const touch = scene.sys.game.device.input.touch;
      this.honkBtn.setVisible(touch); label.setVisible(touch);
      this.specBtn.setVisible(this.specOn); this.specLabel.setVisible(this.specOn);   // shown on desktop too: it is where the ammo count lives
    };
    place();
    scene.scale.on('resize', place);
    scene.events.once('shutdown', () => scene.scale.off('resize', place));

    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.stick || p.x > scene.scale.width * 0.6) return;
      this.stick = { id: p.id, base: new Phaser.Math.Vector2(p.x, p.y), cur: new Phaser.Math.Vector2(p.x, p.y) };
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (this.stick?.id === p.id) this.stick.cur.set(p.x, p.y); });
    const release = (p: Phaser.Input.Pointer) => { if (this.stick?.id === p.id) this.stick = null; };
    scene.input.on('pointerup', release);
    scene.input.on('pointerupoutside', release);
  }

  /** camRotation turns screen directions back into the world when the follow view rotates the map. */
  /** `autoFire`: holding Space / the button keeps firing (the quest limits the rate). */
  read(heading: number, view: ViewMode = 'map', camRotation = 0, autoFire = false, dtSec = 1 / 60): RunInput {
    const k = this.keys;
    const honk = this.honkQueued || (autoFire && (this.btnHeld || !!k?.space.isDown));
    this.honkQueued = false;
    const sp = specialPress(this.press, this.specQueued || this.specHeld || !!this.xKey?.isDown, dtSec);
    this.press = sp.state; this.specQueued = false;
    // One press = one frame. A press while recharging does nothing (it isn't saved up).
    const { dash: dm, skill: sm } = this.moves, dash = dm.queued, ability = sm.queued;
    dm.queued = sm.queued = false;
    const acts = { honk, special: sp.special, swap: sp.swap, dash, ability };
    this.drawStick();
    if (this.stick) {
      const v = rotateVec({ x: this.stick.cur.x - this.stick.base.x, y: this.stick.cur.y - this.stick.base.y }, -camRotation);
      return { ...joystickToDrive(v, STICK_R, heading), ...acts };
    }
    if (!k) return { throttle: 0, steer: 0, ...acts };
    const on = (...ks: Phaser.Input.Keyboard.Key[]) => ks.some(x => x.isDown);
    const dir = { up: on(k.up, k.w), down: on(k.down, k.s), left: on(k.left, k.a), right: on(k.right, k.d) };
    // Keys are on/off, so holding them works the pedal: the longer you hold, the faster you go.
    const going = view === 'follow' ? dir.up && !dir.down : dir.up || dir.down || dir.left || dir.right;
    this.pedal = pedalStep(this.pedal, going, dtSec);
    const drive = view === 'follow' ? carKeysToDrive(dir) : keysToDrive(dir, heading);
    return { ...drive, throttle: drive.throttle > 0 ? drive.throttle * this.pedal : drive.throttle, ...acts };
  }

  /** The SPECIAL button's text (e.g. 🚀×3), dimmed when `enabled` is false; null hides it. */
  setSpecial(text: string | null, enabled: boolean) {
    this.specOn = text !== null;
    this.specBtn.setVisible(this.specOn); this.specLabel.setVisible(this.specOn);
    if (text === null) return;
    if (this.specLabel.text !== text) this.specLabel.setText(text);
    this.specBtn.setAlpha(enabled ? 1 : 0.45); this.specLabel.setAlpha(enabled ? 1 : 0.45);
  }

  /** Dash and the skill's text (its icon, or 🪞×3; null: no skill), each with its recharge (0 just used … 1 ready); null hides both. */
  setAbilities(a: { icon: string | null; dash: number; skill: number } | null) {
    this.movesOn = a !== null;
    for (const k of ['dash', 'skill'] as const) {
      const m = this.moves[k], on = this.movesOn && (k === 'dash' || !!a?.icon), alpha = a && a[k] >= 1 ? 1 : 0.45;
      m.share = a ? a[k] : 1;
      m.btn.setVisible(on).setAlpha(alpha); m.label.setVisible(on).setAlpha(alpha);
    }
    const label = this.moves.skill.label;
    if (a?.icon && label.text !== a.icon) label.setText(a.icon).setFontSize(a.icon.includes('×') ? 16 : 22);
    this.drawRings();
  }

  /** A ring round each button that fills clockwise from the top as it recharges. */
  private drawRings() {
    this.rings.clear();
    if (!this.movesOn) return;
    for (const { btn, share } of Object.values(this.moves)) {
      if (!btn.visible) continue;
      const ready = share >= 1;
      this.rings.lineStyle(4, ready ? 0xff7a1a : 0x1e88e5, 1).beginPath();
      this.rings.arc(btn.x, btn.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, share)).strokePath();
    }
  }

  /** BEEP normally; FIRE in quests that shoot. */
  setActionLabel(text: string) { if (this.honkLabel.text !== text) this.honkLabel.setText(text); }

  private drawStick() {
    this.g.clear();
    if (!this.stick) return;
    const { base, cur } = this.stick;
    const d = Phaser.Math.Clamp(Phaser.Math.Distance.Between(base.x, base.y, cur.x, cur.y), 0, STICK_R);
    const a = Math.atan2(cur.y - base.y, cur.x - base.x);
    this.g.fillStyle(0xffffff, 0.25).fillCircle(base.x, base.y, STICK_R);
    this.g.lineStyle(2, 0x333333, 0.4).strokeCircle(base.x, base.y, STICK_R);
    this.g.fillStyle(0xffffff, 0.8).fillCircle(base.x + Math.cos(a) * d, base.y + Math.sin(a) * d, 24);
  }
}
