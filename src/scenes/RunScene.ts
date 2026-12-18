import Phaser from 'phaser';
import { revealedKeys, percentRevealed } from '../game/fog';
import { goalArrows, isOver, startRun, stepRun, type RunState } from '../game/run';
import { QUESTS, type QuestEnv } from '../game/quests';
import type { Castle, Monster, MonsterKind } from '../game/quests/types';
import { monsterDataUri, monsterPose, monsterTexture } from '../render/monsterArt';
import { BARREL_SVG, HULL_SVG, PX_PER_UNIT, TURRET_SVG, TURRET_X, barrelOffsets, recoilAt, svgDataUri } from '../render/tankArt';
import { MONSTERS, SHOTS_AT, WALL_M } from '../game/quests/fight';
import { applyRun, loadSettings, recordChain, resolveQuest, writeSave, writeSettings } from '../game/save';
import { createRng } from '../game/rng';
import { STRINGS } from '../strings';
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
  private env!: QuestEnv;
  private markerNums: Phaser.GameObjects.Text[] = [];

  /** One sprite per live monster, with what it needs for facing and the hit flash. */
  private barrels: Phaser.GameObjects.Image[] = [];
  private lastCooldown = 0;
  private sinceFire = 1;
  private monsterSprites = new Map<number, { img: Phaser.GameObjects.Image; lastX: number; lastY: number; lastHp: number; flash: number; flip: boolean }>();

  constructor() { super('run'); }

  preload() {
    // The monster art is SVG, rasterised once into crisp 256 px textures.
    for (const k of Object.keys(MONSTERS) as MonsterKind[]) {
      if (!this.textures.exists(monsterTexture(k))) this.load.svg(monsterTexture(k), monsterDataUri(k), { width: 256, height: 256 });
    }
    // The tank, in layers (hull, barrel, turret), rasterised at 4× for crisp zoom.
    for (const [key, art, w, h] of [['tank-hull', HULL_SVG, 128, 128], ['tank-turret', TURRET_SVG, 64, 64], ['tank-barrel', BARREL_SVG, 62, 16]] as const) {
      if (!this.textures.exists(key)) this.load.svg(key, svgDataUri(art), { width: w * 4, height: h * 4 });
    }
  }

  create() {
    const ctx = getCtx();
    this.done = false;
    this.monsterSprites = new Map();
    buildMapTiles(this, ctx.map);
    this.labels = addStreetLabels(this, ctx.map);
    this.labelRot = 0;
    this.dyn = this.add.graphics().setDepth(4);
    this.fogLayer = new FogLayer(this, ctx.map, ctx.fog);

    this.env = { map: ctx.map, index: ctx.index, featured: new Set(Object.keys(ctx.facts)), level: ctx.save.level };
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    // Surprise me is resolved per run, so Next run can bring a different quest.
    this.state = startRun(this.env, ctx.fog, seed, resolveQuest(loadSettings(ctx.storage).quest, createRng(seed ^ 0x9e3779b9)));
    this.markerNums = Array.from({ length: 4 }, () => this.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#fff', fontStyle: 'bold' })
      .setStroke('#000', 6).setOrigin(0.5).setScale(0.12).setDepth(4.5).setVisible(false));

    const body = this.add.graphics();
    body.fillStyle(0x000000, 0.2).fillEllipse(0.4, 0.5, 5, 2.6);
    body.fillStyle(0xff7a1a, 1).lineStyle(0.35, 0x7a3200, 1);
    body.fillRoundedRect(-2.2, -1.1, 4.4, 2.2, 0.8).strokeRoundedRect(-2.2, -1.1, 4.4, 2.2, 0.8);
    body.fillStyle(0xfff3c4, 1).fillCircle(1.4, 0, 0.6);           // headlight / rider helmet
    body.fillStyle(0x7a3200, 1).fillRect(-2.0, -0.7, 1.2, 1.4);     // delivery box
    // Monster mayhem drives a cartoon tank instead: hull, then barrels (they recoil and multiply with the
    // blaster level), then the turret on top. Art is PX_PER_UNIT px per vehicle unit.
    const u = (px: number) => px / PX_PER_UNIT;
    const hull = this.add.image(0, 0, 'tank-hull').setDisplaySize(u(128), u(128));
    this.barrels = Array.from({ length: 3 }, () => this.add.image(TURRET_X, 0, 'tank-barrel').setOrigin(0, 0.5).setDisplaySize(u(62), u(16)));
    const turret = this.add.image(TURRET_X, 0, 'tank-turret').setDisplaySize(u(64), u(64));
    const tank = this.add.container(0, 0, [hull, ...this.barrels, turret]);
    this.lastCooldown = 0; this.sinceFire = 1;
    const isTank = this.state.quest.kind === 'fight';
    body.setVisible(!isTank); tank.setVisible(isTank);
    this.scooter = this.add.container(this.state.vehicle.pos.x, this.state.vehicle.pos.y, [body, tank]).setDepth(6).setScale(SCOOTER_SCALE);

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
      writeSettings(getCtx().storage, { ...loadSettings(getCtx().storage), view: this.view });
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
      cam.startFollow(this.scooter, false, 1, 1);   // no roundPixels: it snaps sub-unit positions (tank parts, sprites)
      this.camRot = followRotation(this.state.vehicle.heading);
      cam.setRotation(this.camRot);
    } else {
      const wb = worldBounds(getCtx().map);
      this.camRot = 0;
      cam.setRotation(0).setBounds(wb.x, wb.y, wb.w, wb.h);
      cam.startFollow(this.scooter, false, 0.12, 0.12);
    }
    this.hud.setView(view);
  }

  update(_t: number, deltaMs: number) {
    if (this.done || !this.hud.controls) return;
    const s = this.state;
    const ctx = getCtx();
    const cam = this.cameras.main;
    const shooting = s.quest.kind === 'fight';
    this.hud.controls.setActionLabel(shooting ? STRINGS.fire : 'BEEP');
    this.state = stepRun(s, this.hud.controls.read(s.vehicle.heading, this.view, this.camRot, shooting, deltaMs / 1000), deltaMs / 1000, this.env);
    const v = this.state.vehicle;
    this.fogLayer.revealAt(v.pos);
    this.poseBarrels(deltaMs / 1000);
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
    const screen = worldToScreen(v.pos, cam.midPoint, this.camRot, cam.zoom, this.scale.width, this.scale.height);
    const arrows = goalArrows(this.state).map(a => ({ ...a, angle: a.angle + this.camRot }));
    this.hud.render(this.state, screen, arrows, streetNameAt(ctx.index, v.pos), this.camRot);

    if (isOver(this.state)) this.finish();
  }

  /** One barrel per goo blob at the current blaster level; they kick back each time the tank fires. */
  private poseBarrels(dt: number) {
    const f = this.state.quest.fight;
    if (!f) return;
    if (f.cooldownSec > this.lastCooldown + 1e-6) this.sinceFire = 0;   // the cooldown just restarted: a shot
    this.lastCooldown = f.cooldownSec;
    this.sinceFire += dt;
    const offs = barrelOffsets(SHOTS_AT[this.state.quest.counters.weapon ?? 1] ?? 1), back = recoilAt(this.sinceFire);
    this.barrels.forEach((b, i) => b.setVisible(i < offs.length).setPosition(TURRET_X - back, offs[i] ?? 0));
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
    let li = 0;
    for (const st of s.quest.stops) {
      if (st.status === 'done') continue;
      marker(st.target, st.role === 'pickup' ? 0x2e7d32 : 0xd81b60, st.status === 'active');
      // Numbered drops (batch): label stays upright in the follow view.
      if (st.num && li < this.markerNums.length) this.markerNums[li++].setVisible(true).setText(String(st.num)).setPosition(st.target.x, st.target.y).setRotation(-this.camRot);
    }
    for (; li < this.markerNums.length; li++) this.markerNums[li].setVisible(false);

    this.drawFight(g, t);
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

  /** The castle you defend, drawn under the monsters: stone walls with battlements, 4 towers, a keep with flags, a gate. */
  private drawCastle(g: Phaser.GameObjects.Graphics, c: Castle, monsters: { pos: { x: number; y: number } }[], t: number) {
    const { x, y } = c.pos, R = c.r, h = R * 0.72;                     // half the wall's side: corners reach ~R
    const near = monsters.some(m => Math.hypot(m.pos.x - x, m.pos.y - y) < R + WALL_M + 25);
    const alarm = near && Math.floor(t * 4) % 2 === 0;
    // The line monsters must not reach: a soft pulsing ring, red-flashing when one is close.
    const ring = R + WALL_M, pulse = 1 + 0.02 * Math.sin(t * 3);
    g.fillStyle(alarm ? 0xff5252 : 0x42a5f5, alarm ? 0.18 : 0.1).fillCircle(x, y, ring * pulse);
    g.lineStyle(1.2, alarm ? 0xff5252 : 0x42a5f5, 0.7).strokeCircle(x, y, ring * pulse);
    // Courtyard and walls.
    g.fillStyle(0x9ccc65, 1).fillRect(x - h, y - h, 2 * h, 2 * h);
    const wall = Math.max(2.2, R * 0.09);
    g.lineStyle(wall, 0x8d8d8d, 1).strokeRect(x - h, y - h, 2 * h, 2 * h);
    g.lineStyle(0.5, 0x4e4e4e, 1).strokeRect(x - h - wall / 2, y - h - wall / 2, 2 * h + wall, 2 * h + wall);
    // Battlements: little stone teeth along every wall.
    const tooth = wall * 0.8, step = tooth * 2.2;
    g.fillStyle(0xbdbdbd, 1).lineStyle(0.3, 0x4e4e4e, 1);
    for (let s = -h + step; s < h - step / 2; s += step) {
      for (const [tx, ty] of [[x + s, y - h], [x + s, y + h], [x - h, y + s], [x + h, y + s]]) {
        g.fillRect(tx - tooth / 2, ty - tooth / 2, tooth, tooth).strokeRect(tx - tooth / 2, ty - tooth / 2, tooth, tooth);
      }
    }
    // Gate on the south wall.
    const gw = Math.max(4, R * 0.22);
    g.fillStyle(0x6d4c41, 1).lineStyle(0.5, 0x3e2723, 1).fillRect(x - gw / 2, y + h - wall, gw, wall * 2).strokeRect(x - gw / 2, y + h - wall, gw, wall * 2);
    // Corner towers with red cone roofs.
    const tr = Math.max(3, R * 0.2);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const tx = x + sx * h, ty = y + sy * h;
      g.fillStyle(0xa8a8a8, 1).lineStyle(0.6, 0x4e4e4e, 1).fillCircle(tx, ty, tr).strokeCircle(tx, ty, tr);
      g.fillStyle(0xe53935, 1).lineStyle(0.4, 0x8e1b1b, 1).fillCircle(tx, ty, tr * 0.68).strokeCircle(tx, ty, tr * 0.68);
      g.fillStyle(0xff8a80, 1).fillCircle(tx - tr * 0.2, ty - tr * 0.2, tr * 0.18);
    }
    // The keep: a big square tower with a blue roof and a waving flag.
    const k = R * 0.3;
    g.fillStyle(0xb0b0b0, 1).lineStyle(0.6, 0x4e4e4e, 1).fillRect(x - k, y - k, 2 * k, 2 * k).strokeRect(x - k, y - k, 2 * k, 2 * k);
    g.fillStyle(0x1e88e5, 1).lineStyle(0.4, 0x0d47a1, 1).fillRect(x - k * 0.7, y - k * 0.7, k * 1.4, k * 1.4).strokeRect(x - k * 0.7, y - k * 0.7, k * 1.4, k * 1.4);
    g.lineStyle(0.6, 0x3e2723, 1).lineBetween(x, y, x, y - k * 1.6);
    const wave = Math.sin(t * 4) * k * 0.12, fx = x, fy = y - k * 1.6;
    g.fillStyle(0x42a5f5, 1).fillTriangle(fx, fy, fx, fy + k * 0.5, fx + k * 0.8, fy + k * 0.25 + wave);
  }

  /** Keep one sprite per monster: upright on screen, facing where it walks, wobbling, flashing white when hit. */
  private syncMonsterSprites(monsters: Monster[], t: number) {
    const live = new Set<number>();
    const dt = this.game.loop.delta / 1000;
    for (const m of monsters) {
      live.add(m.id);
      let sp = this.monsterSprites.get(m.id);
      if (!sp) {
        sp = { img: this.add.image(m.pos.x, m.pos.y, monsterTexture(m.kind)).setDepth(4.2).setOrigin(0.5, 0.62), lastX: m.pos.x, lastY: m.pos.y, lastHp: m.hp, flash: 0, flip: false };
        this.monsterSprites.set(m.id, sp);
      }
      // Face the way it is walking (as seen on screen).
      const dx = (m.pos.x - sp.lastX) * Math.cos(this.camRot) - (m.pos.y - sp.lastY) * Math.sin(this.camRot);
      if (Math.abs(dx) > 0.01) sp.flip = dx < 0;
      sp.lastX = m.pos.x; sp.lastY = m.pos.y;
      if (m.hp < sp.lastHp) sp.flash = 0.12;
      sp.lastHp = m.hp;
      sp.flash = Math.max(0, sp.flash - dt);
      const pose = monsterPose(m.kind, t, m.id * 1.7), D = 11 * MONSTERS[m.kind].size / 256;
      const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
      sp.img.setPosition(m.pos.x + up.x * pose.dy, m.pos.y + up.y * pose.dy)
        .setScale(D * pose.sx * (sp.flip ? -1 : 1), D * pose.sy)
        .setRotation(-this.camRot + pose.rot).setAlpha(pose.alpha);
      if (sp.flash > 0) sp.img.setTintFill(0xffffff); else sp.img.clearTint();
    }
    for (const [id, sp] of this.monsterSprites) if (!live.has(id)) { sp.img.destroy(); this.monsterSprites.delete(id); }
  }

  /** Cartoon monsters (no gore): slimes, zombies, ghosts; goo shots; sparkly poofs. */
  private drawFight(g: Phaser.GameObjects.Graphics, t: number) {
    const f = this.state.quest.fight;
    if (!f) return;
    this.drawCastle(g, f.castle, f.monsters, t);
    this.syncMonsterSprites(f.monsters, t);
    for (const m of f.monsters) {
      // Level pips above tougher monsters show how strong your blaster must be (red ring = too tough right now).
      const tier = MONSTERS[m.kind].tier, size = MONSTERS[m.kind].size, { x } = m.pos, y = m.pos.y;
      if (tier < 2) continue;
      if ((this.state.quest.counters.weapon ?? 1) < tier) g.lineStyle(0.6, 0xe53935, 0.9).strokeCircle(x, y, 5.8 * size);
      // Pips sit "above" the monster on screen, so they follow the view's rotation.
      const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) }, side = { x: Math.cos(this.camRot), y: -Math.sin(this.camRot) };
      const lift = 6.3 * size;
      for (let i = 0; i < tier; i++) {
        const o = (i - (tier - 1) / 2) * 1.9;
        const px = x + up.x * lift + side.x * o, py = y + up.y * lift + side.y * o;
        g.fillStyle(0xffd600, 1).lineStyle(0.35, 0x7a5200, 1).fillCircle(px, py, 0.75).strokeCircle(px, py, 0.75);
      }
    }
    // Power-ups: a pulsing yellow star with a bolt; they blink in their last 5 seconds.
    for (const it of f.items) {
      if (it.ttl < 5 && Math.floor(t * 6) % 2 === 0) continue;
      const { x, y } = it.pos, pulse = 1 + 0.12 * Math.sin(t * 5 + it.id);
      g.fillStyle(0xffeb3b, 0.25).fillCircle(x, y, 6 * pulse);
      const star = Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? 1.6 : 3.8) * pulse;
        return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
      });
      g.fillStyle(0xffd600, 1).lineStyle(0.4, 0xa66b00, 1).fillPoints(star, true).strokePoints(star, true);
      g.fillStyle(0xffffff, 1).fillTriangle(x + 0.3, y - 2, x - 1, y + 0.3, x + 0.1, y + 0.1).fillTriangle(x - 0.3, y + 2, x + 1, y - 0.3, x - 0.1, y - 0.1);
    }
    for (const s of f.shots) {
      const r = s.big ? 1.9 : 1.3;
      g.fillStyle(0xb6ff3b, 1).lineStyle(0.3, 0x4c7a00, 1).fillCircle(s.pos.x, s.pos.y, r).strokeCircle(s.pos.x, s.pos.y, r);
    }
    for (const p of f.poofs) {
      const k = 1 - p.ttl / 0.5;
      g.lineStyle(0.5, p.bonk ? 0xb0bec5 : 0xfff176, 1 - k);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, r = 2 + k * 6;
        g.lineBetween(p.pos.x + Math.cos(a) * r * 0.5, p.pos.y + Math.sin(a) * r * 0.5, p.pos.x + Math.cos(a) * r, p.pos.y + Math.sin(a) * r);
      }
    }
  }

  private finish() {
    this.done = true;
    const ctx = getCtx();
    const q = this.state.quest;
    const res = QUESTS[q.kind].result(q, this.state.packageMood);
    let lines = res.lines;
    if (q.kind === 'combo') {
      const rec = recordChain(ctx.save, ctx.city.id, res.chain ?? 0);
      ctx.save = rec.save;
      lines = [STRINGS.comboLine(res.chain ?? 0, rec.best), ...(rec.isNewBest ? [STRINGS.newBest] : []), ...res.lines.slice(1)];
    }
    ctx.save = applyRun(ctx.save, ctx.city.id, res.coins, revealedKeys(ctx.fog), percentRevealed(ctx.fog));
    writeSave(ctx.storage, ctx.save);
    const fact = res.factPoiId ? ctx.facts[res.factPoiId] : undefined;
    const data: ResultData = {
      delivered: res.success, title: q.kind === 'combo' ? STRINGS.chainOver : q.kind === 'fight' ? STRINGS.questFight : res.success ? STRINGS.delivered : STRINGS.failed, lines, stars: res.stars, coins: res.coins, totalCoins: ctx.save.coins,
      explored: percentRevealed(ctx.fog), areaName: ctx.city.areaName, fact,
    };
    this.scene.stop('hud');
    this.scene.pause();
    this.scene.launch('result', data);
  }
}
