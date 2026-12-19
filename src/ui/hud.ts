import Phaser from 'phaser';
import type { RunState } from '../game/run';
import { QUESTS } from '../game/quests';
import { MONSTERS, WAVES } from '../game/quests/fight';
import { radarBlip } from '../render/radar';
import { Controls } from '../input/controls';
import { STRINGS } from '../strings';
import type { Vec2 } from '../map/types';
import type { DrawnBattle } from '../net/protocol';

const FONT = 'system-ui, -apple-system, sans-serif';
export type HudArrow = { angle: number; distM: number; role: 'pickup' | 'dropoff'; num: number };
/** What the HUD needs in a match: the clock, the task and badge (matchHud), a big centre banner, and the radar's world. */
export type MatchHud = {
  clock: { text: string; urgent: boolean }; task: string; badge: string; banner: { text: string; alpha: number } | null;
  attacker: boolean; view: DrawnBattle | null; me: string; pos: Vec2; heading: number;
};
type RadarAt = (p: { x: number; y: number }) => { x: number; y: number; rim: boolean };

/** Screen-space overlay scene: timer, task, package mood, goal arrow, OSM credit, controls. */
export class HudScene extends Phaser.Scene {
  controls!: Controls;
  private timer!: Phaser.GameObjects.Text;
  private task!: Phaser.GameObjects.Text;
  private mood!: Phaser.GameObjects.Graphics;
  private moodLabel!: Phaser.GameObjects.Text;
  private arrow!: Phaser.GameObjects.Graphics;
  private dists: Phaser.GameObjects.Text[] = [];
  private badge!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private radar!: Phaser.GameObjects.Graphics;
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
    this.moodLabel = this.add.text(18, 16, STRINGS.mood, { fontFamily: FONT, fontSize: '11px', color: '#333', fontStyle: 'bold' }).setDepth(1);
    this.arrow = this.add.graphics();
    this.dists = Array.from({ length: 4 }, () => this.add.text(0, 0, '', style(13)).setOrigin(0.5).setStroke('#fff', 3).setVisible(false));
    this.radar = this.add.graphics();
    this.banner = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '44px', color: '#ff7a1a', fontStyle: 'bold' }).setOrigin(0.5).setStroke('#7a3200', 8).setVisible(false);
    this.badge = this.add.text(0, 18, '', { ...style(16, '#fff'), backgroundColor: '#ff7a1a', padding: { x: 8, y: 3 } }).setOrigin(0, 0).setVisible(false);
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

  /** `arrows` angles are screen angles (camera rotation already added). */
  render(s: RunState, scooterScreen: { x: number; y: number }, arrows: HudArrow[], street: string | null, camRot = 0) {
    const W = this.scale.width, H = this.scale.height;
    const left = s.quest.timeLeftSec;
    const hud = QUESTS[s.quest.kind].hud(s.quest);
    // Most quests count down; a race shows its own clock counting up.
    this.layout(hud.timer ?? `${Math.ceil(left)}s`, !hud.timer && left < 15, hud.task, hud.badge, street);

    // Package mood bar (top-left)
    this.mood.clear();
    // Fights have hearts (in the badge) instead of a package, and Space fires instead of beeping.
    const fighting = s.quest.kind === 'fight';
    const f = s.quest.fight;
    this.drawRadar(s, camRot, W < 520);
    // Big centre text: a new fight wave, or the race's 3-2-1-Go!
    const race = s.quest.race, countdown = !!race && (race.countdown > 0 || race.raceSec < 1);
    this.banner.setVisible((!!f && f.bannerSec > 0) || countdown);
    if (f && f.bannerSec > 0) this.banner.setText(STRINGS.waveBanner(f.wave + 1, WAVES.length)).setPosition(W / 2, H * 0.3).setAlpha(Math.min(1, f.bannerSec));
    if (race && countdown) {
      const frac = race.countdown > 0 ? race.countdown % 1 : 1 - race.raceSec;
      this.banner.setText(hud.task).setPosition(W / 2, H * 0.32).setAlpha(Math.min(1, 0.3 + frac)).setScale(1.6 + frac * 0.6);
    } else this.banner.setScale(1);
    // Only food deliveries carry a package; other quests hide its mood bar.
    const carrying = s.quest.kind === 'classic' || s.quest.kind === 'batch' || s.quest.kind === 'combo';
    this.moodLabel.setVisible(carrying);
    const hint = fighting ? (this.pendingView === 'follow' ? STRINGS.fightFollowHint : STRINGS.fightHint)
      : this.pendingView === 'follow' ? STRINGS.followHint : STRINGS.honkHint;
    if (this.hint.text !== hint) this.hint.setText(hint);
    if (carrying) this.mood.fillStyle(0xffffff, 0.85).fillRoundedRect(12, 14, 124, 30, 8);
    const m = s.packageMood / 100;
    if (carrying) this.mood.fillStyle(m > 0.7 ? 0x4caf50 : m > 0.4 ? 0xffb300 : 0xe53935, 1).fillRoundedRect(18, 30, 112 * m, 8, 4);
    this.drawArrows(scooterScreen, arrows);
  }

  /** A round with friends: clock, task, badge, banner, and a radar (attackers see the castle and the defenders). */
  renderMatch(m: MatchHud, street: string | null, camRot: number) {
    const W = this.scale.width, H = this.scale.height;
    this.layout(m.clock.text, m.clock.urgent, m.task, m.badge || undefined, street);
    this.mood.clear();
    this.moodLabel.setVisible(false);
    this.drawArrows({ x: 0, y: 0 }, []);
    this.banner.setVisible(!!m.banner);
    if (m.banner) {
      this.banner.setScale(1).setText(m.banner.text).setPosition(W / 2, H * 0.3).setAlpha(m.banner.alpha);
      this.banner.setScale(Math.min(1, (W - 24) / this.banner.width));   // long lines fit a phone
    }
    const hint = m.attacker ? STRINGS.mpAttackHint : this.pendingView === 'follow' ? STRINGS.fightFollowHint : STRINGS.fightHint;
    if (this.hint.text !== hint) this.hint.setText(hint);
    const g = this.radar;
    g.clear();
    if (!m.view) return;
    const v = m.view, others = v.players.filter(p => p.id !== m.me && p.respawnSec === 0);
    this.radarBase(m.pos, m.heading, camRot, W < 520, (at, R) => {
      if (m.attacker) {
        this.radarFight(g, { castle: v.castle, items: [], monsters: [] }, at, R);
        for (const p of others) if (p.role === 'defender') { const b = at(p.pos); g.fillStyle(0xffb300, b.rim ? 0.6 : 1).fillCircle(b.x, b.y, 3.5); }
        return;
      }
      this.radarFight(g, v, at, R);
      for (const p of others) {
        const b = at(p.pos);
        // Attacker players are red like monsters (but bigger); fellow defenders are white.
        if (p.role === 'attacker') g.fillStyle(0xff1744, b.rim ? 0.6 : 1).lineStyle(1.5, 0xffffff, 1).fillCircle(b.x, b.y, 4.5).strokeCircle(b.x, b.y, 4.5);
        else g.fillStyle(0xffffff, b.rim ? 0.6 : 1).fillCircle(b.x, b.y, 3);
      }
    });
  }

  /** Timer, task and badge at the top; corner buttons, credit, hint and street name at the bottom. */
  private layout(timerText: string, timerRed: boolean, task: string, badge: string | undefined, street: string | null) {
    const W = this.scale.width, H = this.scale.height;
    this.timer.setPosition(W / 2, 14).setText(timerText).setColor(timerRed ? '#d33' : '#222');
    // Phones: no room beside the timer (Menu/View buttons), so the combo badge goes under it.
    const narrowHud = W < 520;
    const taskY = narrowHud && badge ? 84 : 54;
    this.task.setPosition(W / 2, taskY).setWordWrapWidth(W - 40)
      .setText(task);
    this.badge.setVisible(!!badge).setText(badge ?? '');
    if (narrowHud) this.badge.setOrigin(0.5, 0).setPosition(W / 2, 54);
    else this.badge.setOrigin(0, 0).setPosition(W / 2 + this.timer.width / 2 + 10, 20);
    this.credit.setPosition(W - 6, H - 4);
    // Narrow screens (phones): short button labels so they don't cover the timer.
    const narrow = W < 520;
    const menuLabel = narrow ? '☰' : `☰ ${STRINGS.menu}`;
    if (this.menuBtn.text !== menuLabel) this.menuBtn.setText(menuLabel);
    const viewLabel = narrow ? STRINGS.viewShort(this.pendingView) : STRINGS.viewButton(this.pendingView);
    if (this.viewBtn.text !== viewLabel) this.viewBtn.setText(viewLabel);
    this.menuBtn.setPosition(W - 12, 14);
    this.viewBtn.setPosition(this.menuBtn.x - this.menuBtn.width - 8, 14);
    this.hint.setPosition(6, H - 4).setWordWrapWidth(W - 190);
    // Current street, GPS-style, just above the bottom bar.
    if (street && this.street.text !== street) this.street.setText(street);
    this.street.setVisible(!!street).setPosition(W / 2, H - (this.hint.visible ? this.hint.height + 14 : 24));
  }

  /** Goal arrows orbiting the scooter: one per active stop (batch shows its drop numbers). */
  private drawArrows(scooterScreen: { x: number; y: number }, arrows: HudArrow[]) {
    const r = 66;
    this.arrow.clear();
    this.dists.forEach(t => t.setVisible(false));
    arrows.forEach((a, i) => {
      const ax = scooterScreen.x + Math.cos(a.angle) * r, ay = scooterScreen.y + Math.sin(a.angle) * r;
      const tip = (o: number, d: number) => ({ x: ax + Math.cos(a.angle + o) * d, y: ay + Math.sin(a.angle + o) * d });
      const p1 = tip(0, 14), p2 = tip(2.5, 11), p3 = tip(-2.5, 11);
      const color = a.role === 'pickup' ? 0x2e7d32 : 0xd81b60;
      this.arrow.fillStyle(color, 0.95).lineStyle(2, 0xffffff, 1).fillTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y).strokeTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
      const label = this.dists[i].setVisible(true).setText(a.num ? `${a.num} · ${Math.round(a.distM)} m` : `${Math.round(a.distM)} m`);
      // Push the label outward until it no longer overlaps an earlier one (arrows can point the same way).
      for (let push = 0; push < 6; push++) {
        const lr = r + 24 + push * 18;
        label.setPosition(scooterScreen.x + Math.cos(a.angle) * lr, scooterScreen.y + Math.sin(a.angle) * lr);
        const b = label.getBounds();
        if (!this.dists.slice(0, i).some(o => Phaser.Geom.Intersects.RectangleToRectangle(b, o.getBounds()))) break;
      }
    });
  }

  /**
   * Radar: you in the middle. Fight: monsters red (bigger = tougher), ⚡ yellow, the castle blue (to scale).
   * Runaway pup: only the latest woof, as a pulsing yellow ring (never the pup itself).
   */
  private drawRadar(s: RunState, camRot: number, narrow: boolean) {
    const g = this.radar;
    g.clear();
    const f = s.quest.fight, pup = s.quest.pup;
    if (!f && !pup) return;
    this.radarBase(s.vehicle.pos, s.vehicle.heading, camRot, narrow, (at, R) => {
      if (pup) {
        if (pup.woof) {
          const w = at(pup.woof.pos), r = 4 + (1 - pup.woof.ttl / 2.5) * 6;
          g.lineStyle(2.5, 0xffd600, Math.min(1, pup.woof.ttl)).strokeCircle(w.x, w.y, r);
          g.fillStyle(0xffd600, 1).fillCircle(w.x, w.y, 2.5);
        }
      } else if (f) this.radarFight(g, f, at, R);
    });
  }

  /** The radar's disc centred on `pos`, the blips `draw` adds, then you on top: a small arrow pointing where you drive. */
  private radarBase(pos: Vec2, heading: number, camRot: number, narrow: boolean, draw: (at: RadarAt, R: number) => void): void {
    const g = this.radar;
    const R = narrow ? 48 : 58, RANGE = 300;
    const cx = 12 + R, cy = (narrow ? 128 : 14) + R;
    g.fillStyle(0x0b2a1f, 0.72).fillCircle(cx, cy, R);
    g.lineStyle(1, 0x7cff9a, 0.35).strokeCircle(cx, cy, R * 0.5).strokeCircle(cx, cy, R);
    g.lineBetween(cx - R, cy, cx + R, cy).lineBetween(cx, cy - R, cx, cy + R);
    const at: RadarAt = p => { const b = radarBlip(p, pos, camRot, RANGE, R - 4); return { x: cx + b.x, y: cy + b.y, rim: b.clamped }; };
    draw(at, R);
    const a = heading + camRot, tip = (o: number, d: number) => ({ x: cx + Math.cos(a + o) * d, y: cy + Math.sin(a + o) * d });
    const p1 = tip(0, 7), p2 = tip(2.5, 5), p3 = tip(-2.5, 5);
    g.fillStyle(0xffffff, 1).fillTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
  }

  private radarFight(g: Phaser.GameObjects.Graphics, f: Pick<DrawnBattle, 'castle' | 'items' | 'monsters'>, at: RadarAt, R: number) {
    const RANGE = 300;
    // The castle: a square to scale (at least big enough to spot), with tower dots at its corners.
    const home = at(f.castle.pos), hs = Math.max(5, (f.castle.r * 0.72 * (R - 4)) / RANGE);
    g.fillStyle(0x42a5f5, home.rim ? 0.6 : 0.9).lineStyle(1.5, 0xffffff, 1).fillRect(home.x - hs, home.y - hs, 2 * hs, 2 * hs).strokeRect(home.x - hs, home.y - hs, 2 * hs, 2 * hs);
    g.fillStyle(0xffffff, 1);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.fillCircle(home.x + sx * hs, home.y + sy * hs, 2);
    for (const it of f.items) { const p = at(it.pos); g.fillStyle(0xffd600, 1).fillCircle(p.x, p.y, 2.5); }
    for (const m of f.monsters) {
      const p = at(m.pos), r = 2 + MONSTERS[m.kind].tier;
      g.fillStyle(0xff5252, p.rim ? 0.6 : 1).fillCircle(p.x, p.y, r);
    }
  }
}

