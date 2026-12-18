import Phaser from 'phaser';
import { revealedKeys, percentRevealed } from '../game/fog';
import { finishRun, goalArrow, startRun, stepRun, type RunState } from '../game/run';
import { applyRun, loadSettings, writeSave, writeSettings } from '../game/save';
import { scoreRun } from '../game/score';
import { buildMapTiles, worldBounds } from '../render/drawMap';
import { addStreetLabels, type StreetLabel } from '../render/streetLabels';
import { followRotation, smoothAngle, uprightAngle, worldToScreen, type ViewMode } from '../render/view';
import { streetNameAt } from '../map/spatial';
import { FogLayer } from '../render/fogLayer';
import type { HudScene } from '../ui/hud';
import { getCtx } from './context';
import type { ResultData } from './ResultScene';

/** Pixels per metre on screen: bigger screens see the same ~250 m, phones stay readable. */
const zoomFor = (w: number, h: number) => Phaser.Math.Clamp(Math.min(w, h) / 150, 3.5, 5.5);
const SCOOTER_SCALE = 2.2;          // drawn ~10 m long: chunky and easy to see, collision is still a point
const LOOK_AHEAD_S = 1.6;           // camera leads the scooter by this many seconds of travel

export class RunScene extends Phaser.Scene {
  private state!: RunState;
  private fogLayer!: FogLayer;
  private scooter!: Phaser.GameObjects.Container;
  private dyn!: Phaser.GameObjects.Graphics;
  private hud!: HudScene;
  private done = false;
  private look = { x: 0, y: 0 };
  private view: ViewMode = 'map';
  private labels: StreetLabel[] = [];
  private labelRot = 0;
  private camRot = 0;

  constructor() { super('run'); }

  create() {
    const ctx = getCtx();
    this.done = false;
    buildMapTiles(this, ctx.map);
    this.labels = addStreetLabels(this, ctx.map);
    this.labelRot = 0;
    this.dyn = this.add.graphics().setDepth(4);
    this.fogLayer = new FogLayer(this, ctx.map, ctx.fog);

    this.state = startRun(ctx.map, ctx.index, ctx.fog, (Date.now() ^ (Math.random() * 1e9)) >>> 0, ctx.save.level, new Set(Object.keys(ctx.facts)));

    const body = this.add.graphics();
    body.fillStyle(0x000000, 0.2).fillEllipse(0.4, 0.5, 5, 2.6);
    body.fillStyle(0xff7a1a, 1).lineStyle(0.35, 0x7a3200, 1);
    body.fillRoundedRect(-2.2, -1.1, 4.4, 2.2, 0.8).strokeRoundedRect(-2.2, -1.1, 4.4, 2.2, 0.8);
    body.fillStyle(0xfff3c4, 1).fillCircle(1.4, 0, 0.6);           // headlight / rider helmet
    body.fillStyle(0x7a3200, 1).fillRect(-2.0, -0.7, 1.2, 1.4);     // delivery box
    this.scooter = this.add.container(this.state.vehicle.pos.x, this.state.vehicle.pos.y, [body]).setDepth(6).setScale(SCOOTER_SCALE);

    const cam = this.cameras.main;
    this.look = { x: 0, y: 0 };
    cam.setZoom(zoomFor(this.scale.width, this.scale.height));
    const onResize = (size: Phaser.Structs.Size) => cam.setZoom(zoomFor(size.width, size.height));
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    cam.setBackgroundColor('#e9e1c9');

    this.scene.launch('hud');
    this.hud = this.scene.get('hud') as HudScene;
    this.applyView(loadSettings(ctx.storage).view);
    // Leaving mid-run keeps what you explored but doesn't count as a run.
    const toMenu = () => {
      if (this.done) return;
      this.done = true;
      const c = getCtx();
      c.save = { ...c.save, fog: { ...c.save.fog, [c.city.id]: revealedKeys(c.fog) }, explored: { ...c.save.explored, [c.city.id]: percentRevealed(c.fog) }, lastCity: c.city.id };
      writeSave(c.storage, c.save);
      this.scene.stop('hud');
      this.scene.start('menu');
    };
    const toggleView = () => {
      this.applyView(this.view === 'map' ? 'follow' : 'map');
      writeSettings(getCtx().storage, { view: this.view });
    };
    this.hud.events.on('menu', toMenu);
    this.hud.events.on('view', toggleView);
    this.events.once('shutdown', () => { this.hud.events.off('menu', toMenu); this.hud.events.off('view', toggleView); });
  }

  /** Map: north-up, clamped to the city, camera leads the scooter. Follow: heading-up, scooter dead centre. */
  private applyView(view: ViewMode) {
    this.view = view;
    const cam = this.cameras.main;
    this.look = { x: 0, y: 0 };
    cam.setFollowOffset(0, 0);
    if (view === 'follow') {
      cam.removeBounds();
      cam.startFollow(this.scooter, true, 1, 1);
      this.camRot = followRotation(this.state.vehicle.heading);
      cam.setRotation(this.camRot);
    } else {
      const wb = worldBounds(getCtx().map);
      this.camRot = 0;
      cam.setRotation(0).setBounds(wb.x, wb.y, wb.w, wb.h);
      cam.startFollow(this.scooter, true, 0.12, 0.12);
    }
    this.hud.setView(view);
  }

  update(_t: number, deltaMs: number) {
    if (this.done || !this.hud.controls) return;
    const s = this.state;
    const ctx = getCtx();
    const cam = this.cameras.main;
    this.state = stepRun(s, this.hud.controls.read(s.vehicle.heading, this.view, this.camRot), deltaMs / 1000, ctx.index);
    const v = this.state.vehicle;
    this.fogLayer.revealAt(v.pos);
    this.scooter.setPosition(v.pos.x, v.pos.y).setRotation(v.heading + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.25 : 0));
    this.drawDynamic();

    if (this.view === 'follow') {
      // Turn the map so the scooter always points up; eased so it doesn't jitter with every wobble.
      this.camRot = smoothAngle(this.camRot, followRotation(v.heading), 1 - Math.exp(-deltaMs / 120));
      cam.setRotation(this.camRot);
    } else {
      // Lead the camera in the direction of travel so you see the turn before you reach it.
      const k = 1 - Math.exp(-deltaMs / 400);
      this.look.x += (Math.cos(v.heading) * v.speed * LOOK_AHEAD_S - this.look.x) * k;
      this.look.y += (Math.sin(v.heading) * v.speed * LOOK_AHEAD_S - this.look.y) * k;
      cam.setFollowOffset(-this.look.x, -this.look.y);
    }
    this.keepLabelsUpright(this.camRot);
    const target = this.state.phase === 'toPickup' ? this.state.targets.pickup : this.state.targets.dropoff;
    const screen = worldToScreen(v.pos, cam.midPoint, this.camRot, cam.zoom, this.scale.width, this.scale.height);
    this.hud.render(this.state, screen, goalArrow(this.state) + this.camRot,
      Math.hypot(target.x - v.pos.x, target.y - v.pos.y), streetNameAt(ctx.index, v.pos));

    if (this.state.phase === 'delivered' || this.state.phase === 'failed') this.finish();
  }

  private keepLabelsUpright(rot: number) {
    if (Math.abs(rot - this.labelRot) < 0.02) return;
    this.labelRot = rot;
    for (const l of this.labels) l.text.setRotation(uprightAngle(l.angle, rot));
  }

  private drawDynamic() {
    const g = this.dyn, s = this.state, t = this.time.now / 1000;
    g.clear();
    const pulse = 1 + 0.15 * Math.sin(t * 5);
    const marker = (p: { x: number; y: number }, color: number, active: boolean) => {
      g.fillStyle(color, active ? 0.3 : 0.12).fillCircle(p.x, p.y, 15 * (active ? pulse : 1));
      g.lineStyle(0.8, color, active ? 1 : 0.4).strokeCircle(p.x, p.y, 15 * (active ? pulse : 1));
      g.fillStyle(color, 1).fillCircle(p.x, p.y, 2.5);
    };
    if (s.phase === 'toPickup') marker(s.targets.pickup, 0x2e7d32, true);
    marker(s.targets.dropoff, 0xd81b60, s.phase === 'toDropoff');

    for (const ev of s.chaos) {
      if (!ev.active) continue;
      for (const o of ev.obstacles) {
        if (o.sprite === 'car') {
          const a = o.vel ? Math.atan2(o.vel.y, o.vel.x) : 0;
          const c = Math.cos(a), sn = Math.sin(a);
          const pts = [[-3.3, -1.6], [3.3, -1.6], [3.3, 1.6], [-3.3, 1.6]].map(([x, y]) => ({ x: o.pos.x + x * c - y * sn, y: o.pos.y + x * sn + y * c }));
          g.fillStyle(0x1e88e5, 1).lineStyle(0.3, 0x0d3c6e, 1).fillPoints(pts, true).strokePoints(pts, true);
        } else if (o.sprite === 'duck') {
          // Drawn ~2.5× life size so they read on a phone.
          g.fillStyle(0xfff59d, 1).lineStyle(0.3, 0x8d6e00, 1).fillCircle(o.pos.x, o.pos.y, 1.6).strokeCircle(o.pos.x, o.pos.y, 1.6);
          g.fillCircle(o.pos.x + 1.3, o.pos.y - 0.8, 0.9);
          g.fillStyle(0xff8f00, 1).fillTriangle(o.pos.x + 2.0, o.pos.y - 1.0, o.pos.x + 2.9, o.pos.y - 0.7, o.pos.x + 2.0, o.pos.y - 0.5);
        } else {
          // Giant sleeping cat: body, head, ears, tail. Breathes gently.
          const r = o.radiusM * (1 + 0.03 * Math.sin(t * 2));
          g.fillStyle(0xffa45c, 1).lineStyle(0.6, 0x8a4b1c, 1).fillCircle(o.pos.x, o.pos.y, r).strokeCircle(o.pos.x, o.pos.y, r);
          const hx = o.pos.x + r * 0.7, hy = o.pos.y - r * 0.5;
          g.fillCircle(hx, hy, r * 0.45).strokeCircle(hx, hy, r * 0.45);
          g.fillTriangle(hx - r * 0.35, hy - r * 0.2, hx - r * 0.15, hy - r * 0.7, hx, hy - r * 0.35);
          g.fillTriangle(hx + r * 0.35, hy - r * 0.2, hx + r * 0.15, hy - r * 0.7, hx, hy - r * 0.35);
          g.lineStyle(1.2, 0xffa45c, 1).beginPath().arc(o.pos.x - r * 0.6, o.pos.y + r * 0.6, r * 0.5, 0, Math.PI).strokePath();
        }
      }
    }
  }

  private finish() {
    this.done = true;
    const ctx = getCtx();
    const score = scoreRun(finishRun(this.state));
    ctx.save = applyRun(ctx.save, ctx.city.id, score.coins, revealedKeys(ctx.fog), percentRevealed(ctx.fog));
    writeSave(ctx.storage, ctx.save);
    const fact = this.state.phase === 'delivered' ? ctx.facts[this.state.order.dropoff.id] : undefined;
    const data: ResultData = {
      delivered: this.state.phase === 'delivered', stars: score.stars, coins: score.coins, totalCoins: ctx.save.coins,
      explored: percentRevealed(ctx.fog), areaName: ctx.city.areaName, fact,
    };
    this.scene.stop('hud');
    this.scene.pause();
    this.scene.launch('result', data);
  }
}
