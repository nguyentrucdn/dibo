import { ARROW_R, ARROW_TIP, labelAt } from './arrowLabel';
import Phaser from 'phaser';
import type { RunState } from '../game/run';
import { QUESTS } from '../game/quests';
import { isSkill } from '../game/abilities';
import { isHq } from '../game/bossKinds';
import type { BossKind } from '../game/bosses';
import type { Enemy } from '../game/enemies';
import { MONSTERS, WAVES } from '../game/quests/fight';
import { radarBlip } from '../render/radar';
import { Controls } from '../input/controls';
import { keyHint } from './keyHint';
import { STRINGS } from '../strings';
import type { Vec2 } from '../map/types';
import type { DrawnBattle } from '../net/protocol';
import { WEATHER, type WeatherKind } from '../game/weather';
import { sfx } from '../audio/sfx';
import { SHOT_LIVES } from '../game/enemies';
import { music } from '../audio/music';
import { CAM_IDS, loadSettings, writeSettings, type CamId } from '../game/save';
import { safeStorage } from '../scenes/context';

const FONT = 'system-ui, -apple-system, sans-serif';
export type HudArrow = { angle: number; distM: number; role: 'pickup' | 'dropoff' | 'woof' | 'pup' | 'upgrade' | 'boss' | 'outpost' | 'hq' | 'friend'; num: number; /** A teammate's name. */ name?: string };
/** What the HUD needs in a match: the clock, the task and badge (matchHud), a big centre banner, and the radar's world. */
export type MatchHud = {
  clock: { text: string; urgent: boolean }; task: string; badge: string; banner: { text: string; alpha: number } | null;
  attacker: boolean; view: DrawnBattle | null; me: string; pos: Vec2; heading: number;
};
type RadarAt = (p: { x: number; y: number }) => { x: number; y: number; rim: boolean };

/** Screen-space overlay scene: timer, task, package mood, goal arrow, OSM credit, controls. */
/** The fog texture: its size, and where the clear patch ends and the mist turns solid (fractions of the size). */
const MIST_TEX = 512, MIST_CLEAR = 0.12, MIST_EDGE = 0.3;
/** Thick enough to hide detail, thin enough that the streets still show through. */
const MIST_ALPHA = 0.78;

/** How long a wave's banner shows (it counts down from this, src/game/battle). */
const WAVE_BANNER_SEC = 2.5;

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
  private soundBtn!: Phaser.GameObjects.Text;
  private musicBtn!: Phaser.GameObjects.Text;
  /** Where the weather and stage chips start (set by the layout). */
  private chipTop = 54;
  private vignette!: Phaser.GameObjects.Image;
  private street!: Phaser.GameObjects.Text;
  private menuBtn!: Phaser.GameObjects.Text;
  private viewBtn!: Phaser.GameObjects.Text;
  private weatherChip!: Phaser.GameObjects.Text;
  private stageChip!: Phaser.GameObjects.Text;
  private noticeChip!: Phaser.GameObjects.Text;
  /** Survival: the active boosts' countdowns, and the upgrade / drop-back banner. */
  private boostChip!: Phaser.GameObjects.Text;
  private arsBanner!: Phaser.GameObjects.Text;
  private pendingNotice: string | null = null;
  private pendingStage: string | null = null;
  private sky!: Phaser.GameObjects.Graphics;
  private mist!: Phaser.GameObjects.Image;
  private rays!: Phaser.GameObjects.Graphics;
  private flashSec = 0;
  private lastT = 0;

  constructor() { super('hud'); }

  create() {
    // Weather sits under everything else on the HUD: rain, snow, heat, lightning, and fog's mist.
    this.sky = this.add.graphics().setDepth(-2);
    if (!this.textures.exists('mist')) this.makeMistTexture();
    this.mist = this.add.image(0, 0, 'mist').setDepth(-3).setVisible(false);
    const style = (size: number, color = '#222') => ({ fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold' });
    this.timer = this.add.text(0, 14, '', style(30)).setOrigin(0.5, 0).setStroke('#fff', 5);
    this.task = this.add.text(0, 54, '', { ...style(17), align: 'center' }).setOrigin(0.5, 0).setStroke('#fff', 4);
    this.mood = this.add.graphics();
    this.moodLabel = this.add.text(18, 16, STRINGS.mood, { fontFamily: FONT, fontSize: '11px', color: '#333', fontStyle: 'bold' }).setDepth(1);
    this.arrow = this.add.graphics();
    this.dists = Array.from({ length: 10 }, () => this.add.text(0, 0, '', style(13)).setOrigin(0.5).setStroke('#fff', 3).setVisible(false));
    this.radar = this.add.graphics();
    this.bossG = this.add.graphics();
    this.bossName = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setStroke('#4a0d0d', 4).setVisible(false);
    this.rays = this.add.graphics();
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
    // On the flat map it switches; in 3D it opens the list of view angles.
    this.viewBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); if (this.cam) this.showCams(!this.camsOpen); else this.events.emit('view'); });
    this.camsOpen = false;
    this.camBtns = CAM_IDS.map(id => this.add.text(0, 0, STRINGS.camName[id], { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', align: 'center', fixedWidth: 104, padding: { x: 10, y: 9 } }).setOrigin(1, 0).setDepth(20).setVisible(false).setInteractive({ useHandCursor: true })
      .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.showCams(false); this.events.emit('cam', id); }));
    this.input.keyboard?.on('keydown-V', () => this.events.emit('view'));
    // Sound on/off (🔊/🔇, or M); remembered in settings.
    this.soundBtn = this.add.text(0, 14, '', { fontFamily: FONT, fontSize: '15px', color: '#333', fontStyle: 'bold', backgroundColor: '#ffffffd9', padding: { x: 10, y: 6 } })
      .setOrigin(1, 0).setInteractive({ useHandCursor: true });
    this.soundBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.toggleSound(); });
    this.input.keyboard?.on('keydown-M', () => this.toggleSound());
    // Background music on/off on its own (🎵, or B).
    this.musicBtn = this.add.text(0, 14, '🎵', { fontFamily: FONT, fontSize: '15px', color: '#333', fontStyle: 'bold', backgroundColor: '#ffffffd9', padding: { x: 10, y: 6 } })
      .setOrigin(1, 0).setInteractive({ useHandCursor: true });
    this.musicBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.toggleMusic(); });
    this.input.keyboard?.on('keydown-B', () => this.toggleMusic());
    this.showSound();
    // Hit: the screen edges flash red.
    if (!this.textures.exists('fx-vignette')) {
      const S = 256, c = this.textures.createCanvas('fx-vignette', S, S)!, x = c.getContext();
      const g = x.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.72);
      g.addColorStop(0, 'rgba(255,23,68,0)'); g.addColorStop(1, 'rgba(255,23,68,0.9)');
      x.fillStyle = g; x.fillRect(0, 0, S, S); c.refresh();
    }
    this.vignette = this.add.image(0, 0, 'fx-vignette').setOrigin(0).setAlpha(0).setDepth(-1);
    this.weatherChip = this.add.text(0, 54, '', { fontFamily: FONT, fontSize: '14px', color: '#333', fontStyle: 'bold', backgroundColor: '#ffffffd9', padding: { x: 8, y: 4 } })
      .setOrigin(1, 0).setVisible(false);
    this.stageChip = this.add.text(0, 54, '', { fontFamily: FONT, fontSize: '14px', color: '#fff', fontStyle: 'bold', backgroundColor: '#1565c0e6', padding: { x: 8, y: 4 } })
      .setOrigin(1, 0).setVisible(false);
    this.noticeChip = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '14px', color: '#fff', fontStyle: 'bold', backgroundColor: '#37474fe6', padding: { x: 10, y: 5 } })
      .setOrigin(0.5, 0).setVisible(false);
    this.boostChip = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '14px', color: '#333', fontStyle: 'bold', backgroundColor: '#fff3e0e6', padding: { x: 8, y: 4 } })
      .setOrigin(1, 0).setVisible(false);
    this.arsBanner = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '34px', color: '#ff7a1a', fontStyle: 'bold', align: 'center' })
      .setOrigin(0.5).setStroke('#7a3200', 7).setVisible(false);
    this.setView(this.pendingView);
    this.setNight(this.night);
    this.setStage(this.pendingStage);
    this.setNotice(this.pendingNotice);
  }

  private showSound() {
    this.soundBtn?.setText(sfx.muted ? '🔇' : '🔊');
    // Music off (or everything muted): the note is greyed out.
    this.musicBtn?.setAlpha(music.isEnabled && !sfx.muted ? 1 : 0.45);
  }

  private toggleMusic() {
    sfx.unlock();
    music.setEnabled(!music.isEnabled);
    const st = safeStorage(), { music: _old, ...rest } = loadSettings(st);
    writeSettings(st, music.isEnabled ? rest : { ...rest, music: false });
    this.showSound();
  }

  private toggleSound() {
    sfx.unlock();
    sfx.setMuted(!sfx.muted);
    const st = safeStorage(), { sound: _old, ...rest } = loadSettings(st);
    writeSettings(st, sfx.muted ? { ...rest, sound: false } : rest);
    this.showSound();
  }

  /** You were hit: a quick red flash round the screen edges. */
  flashHurt() {
    if (!this.vignette?.scene) return;
    this.tweens.killTweensOf(this.vignette);
    this.vignette.setDisplaySize(this.scale.width, this.scale.height).setAlpha(0.75);
    this.tweens.add({ targets: this.vignette, alpha: 0, duration: 420, ease: 'Quad.out' });
  }

  /** The mini-map's place on the screen while a run is in 3D (top left, under the package's mood), or null: the map fills the screen. */
  miniMap(): { x: number; y: number; size: number } { return this.scale.width < 520 ? { x: 12, y: 124, size: 104 } : { x: 12, y: 54, size: 150 }; }
  private mini = false;
  /** Whose map it is. */
  mapBy: string = STRINGS.osmCredit;
  setMiniMap(on: boolean) { this.mini = on; }
  private drawMiniFrame() {
    if (!this.mini) return;
    const { x, y, size } = this.miniMap(), g = this.mood; g.lineStyle(4, 0xffffff, 0.95).strokeRoundedRect(x - 1, y - 1, size + 2, size + 2, 10).lineStyle(1.5, 0x37474f, 0.6).strokeRoundedRect(x - 3, y - 3, size + 6, size + 6, 12);
  }
  /** Breakthrough and Destroy the HQ: the stage or level chip (null hides it). May arrive before create(). */
  setStage(text: string | null) {
    this.pendingStage = text;
    if (!this.stageChip?.scene) return;
    this.stageChip.setVisible(!!text).setText(text ?? '');
  }

  /** Survival: one chip with each active boost's seconds left (e.g. 🛡 7s ⚡ 3s); an empty list hides it. */
  setBoosts(list: { icon: string; sec: number }[]) {
    if (!this.boostChip?.scene) return;
    const text = list.map(b => STRINGS.boostChip(b.icon, b.sec)).join('  ');
    this.boostChip.setVisible(list.length > 0);
    if (this.boostChip.text !== text) this.boostChip.setText(text);
  }

  /** A big centred message that fades after 1.5 s (Survival's "IFV!" / "Lost the IFV — back to a Car"). */
  /** A tip about a new enemy: smaller and higher than a banner, so it doesn't cover the fight, and it stays long enough to read. */
  showTip(text: string) { this.showBanner(text, 2600, 0.58, 0.23); }

  /** `holdMs`: how long it stays before it fades. `size`: its scale; `y`: how far down the screen. */
  showBanner(text: string, holdMs = 1100, size = 1, y = 0.3) {
    if (!this.arsBanner?.scene) return;
    const W = this.scale.width;
    this.tweens.killTweensOf(this.arsBanner);
    this.arsBanner.setText(text).setAlign('center').setScale(1).setAlpha(1).setVisible(true).setPosition(W / 2, this.scale.height * y);
    this.arsBanner.setScale(Math.min(size, (W - 24) / this.arsBanner.width));   // long lines fit a phone
    this.tweens.add({ targets: this.arsBanner, alpha: 0, delay: holdMs, duration: 400, onComplete: () => this.arsBanner.setVisible(false) });
  }

  /** A short note in the middle under the top bar, such as "Loading map…" (null hides it). */
  setNotice(text: string | null) {
    this.pendingNotice = text;
    if (!this.noticeChip?.scene) return;
    this.noticeChip.setVisible(!!text).setText(text ?? '');
  }

  /** A soft round hole in a mist: clear in the middle, thick past MIST_EDGE of the radius. */
  private makeMistTexture() {
    const S = MIST_TEX, c = this.textures.createCanvas('mist', S, S)!, ctx = c.getContext();
    const g = ctx.createRadialGradient(S / 2, S / 2, S * MIST_CLEAR, S / 2, S / 2, S * MIST_EDGE);
    g.addColorStop(0, 'rgba(222,227,234,0)'); g.addColorStop(1, `rgba(222,227,234,${MIST_ALPHA})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    c.refresh();
  }

  /**
   * The weather on screen: its chip under the corner buttons and an overlay. `at` is the vehicle on screen and
   * `pxPerM` the map zoom (fog's clear patch is WEATHER.fog.seeM metres around you).
   */
  private renderWeather(kind: WeatherKind, at: { x: number; y: number }, pxPerM: number) {
    const W = this.scale.width, H = this.scale.height, t = this.time.now / 1000;
    const dt = Math.min(0.1, Math.max(0, t - this.lastT)); this.lastT = t;
    const g = this.sky.clear();
    this.weatherChip.setVisible(kind !== 'sunny').setText(STRINGS.weatherName[kind]).setPosition(W - 12, this.chipTop);
    this.stageChip.setPosition(W - 12, this.weatherChip.visible ? this.chipTop + this.weatherChip.height + 6 : this.chipTop);
    const below = [this.weatherChip, this.stageChip].filter(c => c.visible).reduce((y, c) => y + c.height + 6, this.chipTop);
    this.boostChip.setPosition(W - 12, below);
    this.noticeChip.setPosition(W / 2, this.chipTop + 44);
    const fog = WEATHER[kind].seeM;
    this.mist.setVisible(fog > 0);
    if (fog > 0) {
      const scale = (fog * pxPerM) / (MIST_TEX * (MIST_CLEAR + MIST_EDGE) / 2);   // half-way through the fade = seeM
      const half = (MIST_TEX * scale) / 2;
      this.mist.setPosition(at.x, at.y).setScale(scale);
      // Past the texture's edge the mist is solid.
      g.fillStyle(0xdee3ea, MIST_ALPHA);
      g.fillRect(0, 0, W, Math.max(0, at.y - half)).fillRect(0, at.y + half, W, Math.max(0, H - at.y - half));
      g.fillRect(0, at.y - half, Math.max(0, at.x - half), half * 2).fillRect(at.x + half, at.y - half, Math.max(0, W - at.x - half), half * 2);
    }
    if (kind === 'rain' || kind === 'storm') {
      const n = kind === 'storm' ? 110 : 70, slant = kind === 'storm' ? 0.45 : 0.2, len = 18;
      g.lineStyle(2, 0x3f6f9f, 0.55);
      for (let i = 0; i < n; i++) {
        const x = (i * 97.3 + t * 260 * slant) % (W + 60) - 30, y = (i * 61.7 + t * 900) % (H + 40) - 20;
        g.lineBetween(x, y, x - len * slant, y - len);
      }
      g.fillStyle(0x0d2a4a, kind === 'storm' ? 0.22 : 0.12).fillRect(0, 0, W, H);
    }
    if (kind === 'storm') {
      this.flashSec = Math.max(0, this.flashSec - dt);
      if (this.flashSec === 0 && Math.random() < dt * 0.15) this.flashSec = 0.18;
      if (this.flashSec > 0) g.fillStyle(0xffffff, 0.3 * (this.flashSec / 0.18)).fillRect(0, 0, W, H);
    }
    if (kind === 'snow') {
      g.fillStyle(0xffffff, 0.9);
      for (let i = 0; i < 90; i++) {
        const x = ((i * 83.1 + Math.sin(t * 0.8 + i) * 30) % W + W) % W, y = (i * 47.9 + t * (40 + (i % 5) * 12)) % (H + 10) - 5;
        g.fillCircle(x, y, 1.6 + (i % 3));
      }
      g.fillStyle(0xe3f2fd, 0.12).fillRect(0, 0, W, H);
    }
    if (kind === 'heat') g.fillStyle(0xff9800, 0.1 + 0.03 * Math.sin(t * 2)).fillRect(0, 0, W, H);
  }

  private pendingView: 'map' | 'follow' = 'map';

  /** White writing with a dark edge, for a night sky. Call it once the HUD is up. */
  private night = false;
  setNight(on: boolean) {
    this.night = on;
    if (!this.task?.scene) return;
    for (const [t, w] of [[this.timer, 5], [this.task, 4]] as const) t.setColor(on ? '#ffffff' : '#222').setStroke(on ? '#10183a' : '#fff', w);
  }

  /** The view angle in 3D (null: the flat map). May arrive before create(). */
  setCam(cam: CamId | null) { this.cam = cam; if (!this.viewBtn?.scene) return; if (cam) this.showCams(this.camsOpen); else this.showCams(false); }
  private cam: CamId | null = null;
  private camBtns: Phaser.GameObjects.Text[] = [];
  private camsOpen = false;
  /** The list of view angles, under its button; yours is orange. */
  private showCams(open: boolean) {
    this.camsOpen = open;
    this.camBtns.forEach((b, i) => { const on = CAM_IDS[i] === this.cam; b.setVisible(open).setColor(on ? '#fff' : '#333').setBackgroundColor(on ? '#ff7a1a' : '#fffffff2'); });
  }

  /** Called by the run scene; may arrive before create() has built the button. */
  setView(view: 'map' | 'follow') {
    this.pendingView = view;
    if (!this.viewBtn?.scene) return;   // not built yet (or left over from the last run)
    this.viewBtn.setText(STRINGS.viewButton(view));
    this.hint.setText(view === 'follow' ? STRINGS.followHint : STRINGS.honkHint);
  }

  /** `arrows` angles are screen angles (camera rotation already added). */
  render(s: RunState, scooterScreen: { x: number; y: number }, arrows: HudArrow[], street: string | null, camRot = 0, pxPerM = 1) {
    const W = this.scale.width, H = this.scale.height;
    this.renderWeather(s.weather.kind, scooterScreen, pxPerM);
    const left = s.quest.timeLeftSec;
    const hud = QUESTS[s.quest.kind].hud(s.quest);
    // Most quests count down; a race shows its own clock counting up.
    // Delivery quests with shooters: your hearts lead the badge.
    const lives = s.quest.counters.lives;
    const badge = lives === undefined ? hud.badge : [`${'♥'.repeat(lives)}${'♡'.repeat(Math.max(0, SHOT_LIVES - lives))}`, hud.badge].filter(Boolean).join(' · ');
    this.layout(hud.timer ?? `${Math.ceil(left)}s`, !hud.timer && left < 15, hud.task, badge, street);

    // Package mood bar (top-left)
    this.mood.clear();
    const f = s.quest.fight;
    this.drawRadar(s, camRot, W < 520);
    this.drawBoss(s.quest.enemies?.enemies.find(e => e.boss && !e.idle), s.quest.enemies?.enemies.filter(e => e.tower).length);
    // Big centre text: a new fight wave, or the race's 3-2-1-Go!
    const race = s.quest.race, countdown = !!race && (race.countdown > 0 || race.raceSec < 1);
    this.banner.setVisible((!!f && f.bannerSec > 0) || countdown || !!this.wait);
    if (f && f.bannerSec > 0) this.banner.setText(STRINGS.waveBanner(f.wave + 1, WAVES.length)).setPosition(W / 2, H * 0.3).setAlpha(Math.min(1, f.bannerSec));
    // A new wave slams in with a burst of rays.
    const age = f && f.bannerSec > 0 ? WAVE_BANNER_SEC - f.bannerSec : 1, slam = Math.max(0, 1 - age / 0.25);
    this.rays.clear();
    if (age < 0.5) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.1, near = 60 + age * 260, far = near + 46 * (1 - age * 2);
      this.rays.lineStyle(5 * (1 - age * 2), i % 2 ? 0xffd54f : 0xff7a1a, 1).lineBetween(W / 2 + Math.cos(a) * near, H * 0.3 + Math.sin(a) * near * 0.6, W / 2 + Math.cos(a) * far, H * 0.3 + Math.sin(a) * far * 0.6);
    }
    if (race && countdown) {
      const frac = race.countdown > 0 ? race.countdown % 1 : 1 - race.raceSec;
      this.banner.setText(hud.task).setPosition(W / 2, H * 0.32).setAlpha(Math.min(1, 0.3 + frac)).setScale(1.6 + frac * 0.6);
    } else this.banner.setScale(1 + 0.8 * slam);
    if (this.wait) { this.banner.setScale(1).setText(this.wait).setPosition(W / 2, H * 0.36).setAlpha(1); this.banner.setScale(Math.min(1, (W - 24) / this.banner.width)); }
    // Only food deliveries carry a package; other quests hide its mood bar.
    const carrying = s.quest.kind === 'classic' || s.quest.kind === 'batch' || s.quest.kind === 'combo';
    this.moodLabel.setVisible(carrying);
    // Fights and Survival fire with Space instead of beeping.
    const hint = keyHint(s.quest.kind, this.pendingView);
    if (this.hint.text !== hint) this.hint.setText(hint);
    // (On phones the sound buttons have that corner.)
    const top = W < 520 ? 50 : 14; this.moodLabel.setY(top + 2);
    if (carrying) this.mood.fillStyle(0xffffff, 0.85).fillRoundedRect(12, top, 124, 30, 8);
    const m = s.packageMood / 100;
    if (carrying) this.mood.fillStyle(m > 0.7 ? 0x4caf50 : m > 0.4 ? 0xffb300 : 0xe53935, 1).fillRoundedRect(18, top + 16, 112 * m, 8, 4);
    this.drawMiniFrame();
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

  /** Destroy the HQ with friends: teammates on the radar. */
  mates: readonly { pos: Vec2; outSec: number }[] = [];
  /** 3D battles: the ways to who can hit you from out of the picture (screen angles; `near`: 0 to 1). */
  /** Marks over the enemies in a 3D battle's picture (px). */
  marks: readonly { x: number; y: number; near: number; monster: boolean }[] = [];
  threats: readonly { angle: number; near: number; monster: boolean }[] = [];
  /** And a line across the middle while there is something to wait for. */
  wait: string | null = null;
  private bossG!: Phaser.GameObjects.Graphics;
  private bossName!: Phaser.GameObjects.Text;
  /** A boss's name and health, with a mark where each phase starts. */
  private drawBoss(e: Enemy | undefined, towers = 0) {
    const g = this.bossG.clear(), b = e?.boss;
    this.bossName.setVisible(!!b);
    if (!e || !b) return;
    const W = this.scale.width, narrow = W < 520, x0 = narrow ? 124 : W / 2 - 190, w = narrow ? W - 136 : 380, y = narrow ? 178 : 112, share = Math.max(0, (e.hp ?? 0) / b.maxHp);
    g.fillStyle(0x1b1b1b, 0.85).fillRoundedRect(x0, y, w, 14, 7);
    if (share > 0) g.fillStyle(b.phase === 3 ? 0xff1744 : b.phase === 2 ? 0xff9100 : 0xffc400, 1).fillRoundedRect(x0 + 2, y + 2, Math.max(10, (w - 4) * share), 10, 5);
    g.lineStyle(2, 0x1b1b1b, 0.9);
    for (const k of isHq(e.kind) ? [1 / 3] : [1 / 3, 2 / 3]) g.lineBetween(x0 + 2 + (w - 4) * k, y + 1, x0 + 2 + (w - 4) * k, y + 13);
    this.bossName.setText(e.locked && isHq(e.kind) ? STRINGS.raidTowers(towers, e.kind) : STRINGS.bossName[e.kind as BossKind]).setPosition(x0 + w / 2, y - 10);
  }

  /** Timer, task and badge at the top; corner buttons, credit, hint and street name at the bottom. */
  private layout(timerText: string, timerRed: boolean, task: string, badge: string | undefined, street: string | null) {
    const W = this.scale.width, H = this.scale.height;
    this.timer.setPosition(W / 2, 14).setText(timerText).setColor(timerRed ? '#d33' : this.night ? '#ffffff' : '#222');
    // Narrow screens (phones): short button labels so they don't cover the timer.
    const narrow = W < 520;
    const menuLabel = narrow ? '☰' : `☰ ${STRINGS.menu}`;
    if (this.menuBtn.text !== menuLabel) this.menuBtn.setText(menuLabel);
    const viewLabel = this.cam ? (narrow ? STRINGS.viewSwitch : `${STRINGS.viewSwitch}: ${STRINGS.camName[this.cam]}`) : narrow ? STRINGS.viewShort(this.pendingView) : STRINGS.viewButton(this.pendingView);
    if (this.viewBtn.text !== viewLabel) this.viewBtn.setText(viewLabel);
    this.menuBtn.setPosition(W - 12, 14);
    this.viewBtn.setPosition(this.menuBtn.x - this.menuBtn.width - 8, 14);
    if (this.camsOpen) this.camBtns.forEach((b, i) => b.setPosition(Math.max(this.viewBtn.x, 116), 52 + i * (b.height + 3)));
    // Phones: no room beside the timer, so the sound button takes the free top-left corner (the radar sits lower there).
    if (narrow) {
      this.soundBtn.setOrigin(0, 0).setPosition(12, 14);
      this.musicBtn.setOrigin(0, 0).setPosition(12 + this.soundBtn.width + 6, 14);
    } else {
      this.soundBtn.setOrigin(1, 0).setPosition(this.viewBtn.x - this.viewBtn.width - 8, 14);
      this.musicBtn.setOrigin(1, 0).setPosition(this.soundBtn.x - this.soundBtn.width - 8, 14);
    }
    // The badge sits beside the timer when it fits before the buttons; otherwise (phones, long badges) under it.
    this.badge.setVisible(!!badge).setText(badge ?? '');
    const besideX = W / 2 + this.timer.width / 2 + 10;
    const under = narrow || (!!badge && besideX + this.badge.width > this.musicBtn.x - this.musicBtn.width - 8);
    // The weather and stage chips go under the corner buttons, or (phones) under the task line so they don't cover the badge.
    if (under) this.badge.setOrigin(0.5, 0).setPosition(W / 2, 54);
    else this.badge.setOrigin(0, 0).setPosition(besideX, 20);
    this.task.setPosition(W / 2, under && badge ? 84 : 54).setWordWrapWidth(W - 40).setText(task);
    this.chipTop = narrow ? this.task.y + this.task.height + 6 : 54;
    if (this.credit.text !== this.mapBy) this.credit.setText(this.mapBy);
    this.credit.setPosition(W - 6, H - 4);
    // The keys never cover whose map it is: beside it, or (small windows) over it.
    const beside = W - this.credit.width - 24, over = beside < 420;
    this.hint.setPosition(6, over ? H - 7 - this.credit.height : H - 4).setWordWrapWidth(over ? W - 20 : beside);
    // Current street, GPS-style, just above the bottom bar.
    if (street && this.street.text !== street) this.street.setText(street);
    this.street.setVisible(!!street).setPosition(W / 2, H - (this.hint.visible ? H - this.hint.y + this.hint.height + 10 : 24));
  }

  /** Goal arrows orbiting the scooter: one per active stop (batch shows its drop numbers). */
  private drawArrows(scooterScreen: { x: number; y: number }, arrows: HudArrow[]) {
    const r = ARROW_R;
    this.arrow.clear();
    this.dists.forEach(t => t.setVisible(false));
    // Out of the picture but near enough to hurt you: red darts (monsters: orange) round the middle of the screen.
    const W = this.scale.width, H = this.scale.height, R = Math.min(W, H) * 0.36;
    for (const d of this.threats) {
      const x = W / 2 + Math.cos(d.angle) * R, y = H / 2 + Math.sin(d.angle) * R, s = 13 + 11 * d.near, at = (o: number, m: number) => ({ x: x + Math.cos(d.angle + o) * m, y: y + Math.sin(d.angle + o) * m }), a = at(0, s), b = at(2.3, s), c = at(Math.PI, s * 0.25), e = at(-2.3, s);
      this.arrow.fillStyle(d.monster ? 0xff9100 : 0xff1744, 0.6 + 0.4 * d.near).lineStyle(2, 0xffffff, 0.8).fillPoints([a, b, c, e], true).strokePoints([a, b, c, e], true);
    }
    // Those in it: a mark over each, also when a house hides them.
    for (const k of this.marks) { const s = 7 + 6 * k.near; this.arrow.fillStyle(k.monster ? 0xff9100 : 0xff1744, 0.7 + 0.3 * k.near).lineStyle(2, 0xffffff, 0.9).fillTriangle(k.x - s, k.y - s, k.x + s, k.y - s, k.x, k.y + s * 0.7).strokeTriangle(k.x - s, k.y - s, k.x + s, k.y - s, k.x, k.y + s * 0.7); }
    arrows.forEach((a, i) => {
      const ax = scooterScreen.x + Math.cos(a.angle) * r, ay = scooterScreen.y + Math.sin(a.angle) * r;
      const tip = (o: number, d: number) => ({ x: ax + Math.cos(a.angle + o) * d, y: ay + Math.sin(a.angle + o) * d });
      const p1 = tip(0, ARROW_TIP), p2 = tip(2.5, 11), p3 = tip(-2.5, 11);
      const color = a.role === 'pickup' ? 0x2e7d32 : a.role === 'woof' || a.role === 'pup' ? 0xf57f17 : a.role === 'upgrade' ? 0x1565c0 : a.role === 'boss' || a.role === 'hq' ? 0xb71c1c : a.role === 'outpost' ? 0xe65100 : a.role === 'friend' ? 0x1565c0 : 0xd81b60;
      this.arrow.fillStyle(color, 0.95).lineStyle(2, 0xffffff, 1).fillTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y).strokeTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
      const label = this.dists[i].setVisible(true).setText(a.role === 'friend' ? `${a.name} ${Math.round(a.distM)} m` : a.role === 'outpost' ? `📡 ${Math.round(a.distM)} m` : a.role === 'hq' ? `🎯 ${Math.round(a.distM)} m` : a.role === 'boss' ? `💀 ${Math.round(a.distM)} m` : a.role === 'upgrade' ? `🔧 ${Math.round(a.distM)} m` : a.role === 'woof' ? `🐶 ~${Math.round(a.distM)} m` : a.role === 'pup' ? `🐶 ${Math.round(a.distM)} m` : a.num ? `${a.num} · ${Math.round(a.distM)} m` : `${Math.round(a.distM)} m`);
      // Push the label outward until it no longer overlaps an earlier one (arrows can point the same way).
      for (let push = 0; push < 6; push++) {
        const at = labelAt(scooterScreen, a.angle, label.width, label.height, this.scale.width, push * 18);
        label.setPosition(at.x, at.y);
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
    // Survival: shooters show as red blips so you can steer clear.
    const shooters = s.quest.kind === 'survival' || s.quest.kind === 'sky' || s.quest.kind === 'breakthrough' || s.quest.kind === 'raid' ? (s.quest.enemies?.enemies ?? []).filter(e => !e.tower || !e.idle) : [];
    const rockets = s.quest.enemies?.rockets ?? [], hunters = s.quest.arsenal?.monsters ?? [], disc = s.quest.arsenal?.items.find(it => isSkill(it.kind));
    // (With a mini-map in that corner, the pup's woofs are on it.)
    if (this.mini) return;
    if (!f && !pup && !shooters.length && !rockets.length && !hunters.length && !disc) return;
    this.radarBase(s.vehicle.pos, s.vehicle.heading, camRot, narrow, (at, R) => {
      for (const e of shooters) { const b = at(e.pos); g.fillStyle(e.site !== undefined ? 0xff9100 : isHq(e.kind) && e.idle ? 0x40c4ff : 0xff5252, b.rim ? 0.5 : 1).fillCircle(b.x, b.y, e.boss ? 7 : e.giant || e.site !== undefined ? 5 : 3); }
      // The skill disc to collect: purple.
      if (disc) { const b = at(disc.pos); g.fillStyle(0xce6bff, 1).fillCircle(b.x, b.y, 3.6); }
      // Survival's monsters: smaller and orange. Rockets: small white dots.
      for (const m of hunters) { const b = at(m.pos); g.fillStyle(0xffa726, b.rim ? 0.5 : 1).fillCircle(b.x, b.y, 2.4); }
      for (const m of this.mates) if (m.outSec === 0) { const b = at(m.pos); g.fillStyle(0xffffff, b.rim ? 0.7 : 1).fillCircle(b.x, b.y, 3.4).fillStyle(0x1565c0, 1).fillCircle(b.x, b.y, 2.2); }
      for (const r of rockets) { const b = at(r.pos); g.fillStyle(0xffffff, 1).fillCircle(b.x, b.y, 1.6); }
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

