import Phaser from 'phaser';
import { revealedKeys, percentRevealed } from '../game/fog';
import { finishRun, goalArrow, startRun, stepRun, type RunState } from '../game/run';
import { applyRun, writeSave } from '../game/save';
import { scoreRun } from '../game/score';
import { buildMapTiles, worldBounds } from '../render/drawMap';
import { FogLayer } from '../render/fogLayer';
import type { HudScene } from '../ui/hud';
import { getCtx } from './context';
import type { ResultData } from './ResultScene';

const ZOOM = 3;

export class RunScene extends Phaser.Scene {
  private state!: RunState;
  private fogLayer!: FogLayer;
  private scooter!: Phaser.GameObjects.Container;
  private dyn!: Phaser.GameObjects.Graphics;
  private hud!: HudScene;
  private done = false;

  constructor() { super('run'); }

  create() {
    const ctx = getCtx();
    this.done = false;
    buildMapTiles(this, ctx.map);
    this.dyn = this.add.graphics().setDepth(4);
    this.fogLayer = new FogLayer(this, ctx.map, ctx.fog);

    this.state = startRun(ctx.map, ctx.index, ctx.fog, (Date.now() ^ (Math.random() * 1e9)) >>> 0, ctx.save.level, new Set(Object.keys(ctx.facts)));

    const body = this.add.graphics();
    body.fillStyle(0x000000, 0.2).fillEllipse(0.4, 0.5, 5, 2.6);
    body.fillStyle(0xff7a1a, 1).lineStyle(0.35, 0x7a3200, 1);
    body.fillRoundedRect(-2.2, -1.1, 4.4, 2.2, 0.8).strokeRoundedRect(-2.2, -1.1, 4.4, 2.2, 0.8);
    body.fillStyle(0xfff3c4, 1).fillCircle(1.4, 0, 0.6);           // headlight / rider helmet
    body.fillStyle(0x7a3200, 1).fillRect(-2.0, -0.7, 1.2, 1.4);     // delivery box
    this.scooter = this.add.container(this.state.vehicle.pos.x, this.state.vehicle.pos.y, [body]).setDepth(6).setScale(1.5);

    const wb = worldBounds(ctx.map);
    const cam = this.cameras.main;
    cam.setBounds(wb.x, wb.y, wb.w, wb.h).setZoom(ZOOM).startFollow(this.scooter, true, 0.12, 0.12);
    cam.setBackgroundColor('#e9e1c9');

    this.scene.launch('hud');
    this.hud = this.scene.get('hud') as HudScene;
  }

  update(_t: number, deltaMs: number) {
    if (this.done || !this.hud.controls) return;
    const s = this.state;
    const ctx = getCtx();
    this.state = stepRun(s, this.hud.controls.read(s.vehicle.heading), deltaMs / 1000, ctx.index);
    const v = this.state.vehicle;
    this.fogLayer.revealAt(v.pos);
    this.scooter.setPosition(v.pos.x, v.pos.y).setRotation(v.heading + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.25 : 0));
    this.drawDynamic();

    const cam = this.cameras.main;
    const target = this.state.phase === 'toPickup' ? this.state.targets.pickup : this.state.targets.dropoff;
    this.hud.render(this.state, { x: (v.pos.x - cam.worldView.x) * cam.zoom, y: (v.pos.y - cam.worldView.y) * cam.zoom },
      goalArrow(this.state), Math.hypot(target.x - v.pos.x, target.y - v.pos.y));

    if (this.state.phase === 'delivered' || this.state.phase === 'failed') this.finish();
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
    ctx.save = applyRun(ctx.save, ctx.city.id, score.coins, revealedKeys(ctx.fog));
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
