import Phaser from 'phaser';
import { revealedKeys, percentRevealed } from '../game/fog';
import { goalArrows, isOver, startRun, stepRun, type RunState } from '../game/run';
import { QUESTS, type QuestEnv } from '../game/quests';
import type { Castle, Monster, MonsterKind } from '../game/quests/types';
import { monsterDataUri, monsterPose, monsterTexture } from '../render/monsterArt';
import { RIDER_SVG, TAXI_SVG, riderTexture } from '../render/taxiArt';
import { SCOOTER_SVG } from '../render/scooterArt';
import { pickWeather, weatherCoins } from '../game/weather';
import { LEVELS_PER_CITY, afterLevel, travelEnvLevel, travelQuest, travelSeverity } from '../game/travel';
import { PUP_SVG, pupPose, pupScale } from '../render/pupArt';
import { SEE_M } from '../game/quests/pup';
import type { RiderKind } from '../game/quests/types';
import { BARREL_SVG, HULL_SVG, PX_PER_UNIT, TURRET_SVG, recoilAt, svgDataUri } from '../render/tankArt';
import { MONSTERS, WALL_M } from '../game/quests/fight';
import { AIM_LOCK_SEC, MELON_R, MELON_SEC, ZAP_HALF_W, type EnemyField } from '../game/enemies';
import { SURVIVAL_BEST_COINS } from '../game/quests/survival';
import { applyRun, bestRaceFor, recordSurvival, loadSettings, recordChain, recordRace, resolveQuest, writeSave, writeSettings } from '../game/save';
import { NEW_BEST_COINS, SAMPLE_SEC, fmtTime } from '../game/quests/race';
import { createRng } from '../game/rng';
import { STRINGS } from '../strings';
import { buildMapTiles, worldBounds } from '../render/drawMap';
import { addStreetLabels, type StreetLabel } from '../render/streetLabels';
import { followRotation, smoothAngle, uprightAngle, worldToScreen, type ViewMode } from '../render/view';
import { streetNameAt } from '../map/spatial';
import { FogLayer } from '../render/fogLayer';
import type { HudScene } from '../ui/hud';
import { PlayerSprites, poseBarrels, poseMonster, tankParts } from '../render/playerSprites';
import { clearMatch, getMatch } from '../net/matchContext';
import { matchSaveEffect } from '../net/match';
import { matchClock, matchHud, rankLines, resultTitle, skillButton } from '../net/matchView';
import type { DrawnBattle } from '../net/protocol';
import { AIR_SCALE, PUDDLE_R, ROAR_M, SKILL_CUE_SEC, SKILL_OF, VANISH_ALPHA, WAVES, airborne, leaping, vanished } from '../game/battle/battle';
import type { BattlePlayer, Puddle, Web } from '../game/battle/types';
import { getCtx } from './context';
import { carryOn, type BreakState } from '../game/breakthrough';
import { afterStage, nextName, recordBreakthrough } from '../game/breakthroughTrip';
import { CITIES } from '../map/cities';
import { VEHICLE_TEXTURE, loadVehicleArt } from './vehicleTextures';
import type { ResultData } from './ResultScene';
import { MatchRun, type MatchEnd } from './runMatch';

type FightView = Pick<DrawnBattle, 'castle' | 'monsters' | 'items' | 'shots' | 'poofs'>;

/** Pixels per metre on screen: bigger screens see the same ~250 m, phones stay readable. */
const zoomFor = (w: number, h: number) => Phaser.Math.Clamp(Math.min(w, h) / 150, 3.5, 5.5);
/** The delivery scooter (also the race ghost), in vehicle units facing +x. */
/** The delivery scooter: cartoon art, top-down, at the taxi's size (in container units). */
function scooterImage(scene: Phaser.Scene): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, 'scooter').setDisplaySize(128 / PX_PER_UNIT, 128 / PX_PER_UNIT);
}
const SCOOTER_SCALE = 2.2;          // drawn ~10 m long: chunky and easy to see, collision is still a point
/** Road shooters are drawn this much bigger than life so they stand out. */
const SHOOTER_SCALE = 1.6;
const LOOK_AHEAD_S = 1.6;           // camera leads the scooter by this many seconds of travel

export class RunScene extends Phaser.Scene {
  private state!: RunState;
  private fogLayer!: FogLayer;
  private scooter!: Phaser.GameObjects.Container;
  private dyn!: Phaser.GameObjects.Graphics;
  private shooterG!: Phaser.GameObjects.Graphics;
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
  private riderFace!: Phaser.GameObjects.Image;
  private ghost!: Phaser.GameObjects.Container;
  private ghostPath: number[] | null = null;
  private pupImg!: Phaser.GameObjects.Image;
  private woofText!: Phaser.GameObjects.Text;
  private pupLastX = 0;
  private pupLastY = 0;
  private pupFlip = false;
  private bubble!: Phaser.GameObjects.Text;
  private lastCooldown = 0;
  private sinceFire = 1;
  private monsterSprites = new Map<number, { img: Phaser.GameObjects.Image; lastX: number; lastY: number; lastHp: number; flash: number; flip: boolean }>();
  /** Playing with friends (null in single player): the round, the other players' sprites, and how it ended. */
  private match: MatchRun | null = null;
  private others: PlayerSprites | null = null;
  private meMonster: Phaser.GameObjects.Image | null = null;
  private meFlip = false;
  private matchEnd: MatchEnd | null = null;

  constructor() { super('run'); }

  preload() {
    loadVehicleArt(this);
    // The monster art is SVG, rasterised once into crisp 256 px textures.
    for (const k of Object.keys(MONSTERS) as MonsterKind[]) {
      if (!this.textures.exists(monsterTexture(k))) this.load.svg(monsterTexture(k), monsterDataUri(k), { width: 256, height: 256 });
    }
    // The tank, in layers (hull, barrel, turret), rasterised at 4× for crisp zoom.
    for (const [key, art, w, h] of [['tank-hull', HULL_SVG, 128, 128], ['tank-turret', TURRET_SVG, 64, 64], ['tank-barrel', BARREL_SVG, 62, 16], ['taxi', TAXI_SVG, 128, 128], ['scooter', SCOOTER_SVG, 128, 128], ['pup', PUP_SVG, 128, 128],
      ...(Object.keys(RIDER_SVG) as RiderKind[]).map(k => [riderTexture(k), RIDER_SVG[k], 64, 64] as const)] as const) {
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
    this.shooterG = this.add.graphics().setDepth(5.3);
    this.fogLayer = new FogLayer(this, ctx.map, ctx.fog);

    // Travel the world: the level's quest, difficulty and weather come from the trip, not the quest picker.
    const trip = ctx.travel ? ctx.save.travel : undefined;
    // Breakthrough: the stage, and what you carried into it (vehicle, hearts, upgrades), come from the saved run.
    const bt = ctx.breakthrough ? ctx.save.breakthrough : undefined;
    this.env = { map: ctx.map, index: ctx.index, featured: new Set(Object.keys(ctx.facts)), level: trip ? travelEnvLevel(trip) : bt ? bt.stage : ctx.save.level };
    if (bt) this.env.carry = { vehicle: bt.vehicle, stage: bt.stage, hearts: bt.hearts, weapon: bt.weapon, engine: bt.engine, shield: bt.shield, zaps: bt.zaps };
    // A match with friends is handed over once: a later solo run never sees it.
    const mctx = getMatch();
    clearMatch();
    this.match = mctx ? new MatchRun(this.env, ctx.fog, mctx) : null;
    this.matchEnd = null;
    if (this.match) this.state = this.match.initialRunState();
    else {
      const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
      // Surprise me is resolved per run, so Next run can bring a different quest.
      const kind = bt ? 'breakthrough' : trip ? travelQuest(trip) : resolveQuest(loadSettings(ctx.storage).quest, createRng(seed ^ 0x9e3779b9));
      // Weather gets wilder as you level up (or travel on); races stay sunny so ghost times are fair.
      const weather = kind === 'race' || kind === 'breakthrough' ? 'sunny' : pickWeather(createRng(seed ^ 0x5bd1e995), trip ? travelSeverity(trip) : ctx.save.level - 1);
      this.state = startRun(this.env, ctx.fog, seed, kind, weather);
    }
    this.markerNums = Array.from({ length: 4 }, () => this.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#fff', fontStyle: 'bold' })
      .setStroke('#000', 6).setOrigin(0.5).setScale(0.12).setDepth(4.5).setVisible(false));

    const body = scooterImage(this);
    // Street race: your best run on this course replays as a see-through ghost scooter.
    const race = this.state.quest.race;
    const best = race ? bestRaceFor(ctx.save, ctx.city.id, race.course) : null;
    if (race && best) race.bestSec = best.timeSec;
    this.ghostPath = best?.path ?? null;
    this.ghost = this.add.container(0, 0, [scooterImage(this)]).setDepth(5.9).setScale(SCOOTER_SCALE).setAlpha(0.45).setVisible(false);
    // Monster mayhem drives a cartoon tank instead: hull, then barrels (they recoil and multiply with the
    // blaster level), then the turret on top. Art is PX_PER_UNIT px per vehicle unit.
    const u = (px: number) => px / PX_PER_UNIT;
    const tankArt = tankParts(this);
    this.barrels = tankArt.barrels;
    const tank = this.add.container(0, 0, tankArt.parts);
    this.lastCooldown = 0; this.sinceFire = 1;
    // An attacker in a match drives a monster instead (drawn upright like the others, outside the turning container).
    const look = this.match?.role === 'attacker' ? this.match.look : null;
    this.meMonster = look ? this.add.image(0, 0, monsterTexture(look)).setOrigin(0.5, 0.62).setDepth(6) : null;
    this.meFlip = false;
    const ride = this.state.quest.breakthrough?.vehicle;
    const isTank = (this.state.quest.kind === 'fight' && !look) || ride === 'tank';
    // Taxi! drives a yellow cab, drawn at the same scale as the tank.
    const cab = this.add.image(0, 0, 'taxi').setDisplaySize(u(128), u(128));
    const isTaxi = this.state.quest.kind === 'taxi' || ride === 'taxi';
    // Breakthrough's other vehicles (sports car, ambulance, ice-cream van, monster truck) have their own art.
    const other = this.add.image(0, 0, ride ? VEHICLE_TEXTURE[ride] : 'scooter').setDisplaySize(u(128), u(128));
    const isOther = !!ride && !['scooter', 'taxi', 'tank'].includes(ride);
    body.setVisible(!isTank && !isTaxi && !isOther && !look); tank.setVisible(isTank); cab.setVisible(isTaxi); other.setVisible(isOther);
    // A waiting passenger's face floats over their pickup; what they say pops up over the cab.
    this.riderFace = this.add.image(0, 0, riderTexture('hurry')).setDepth(5.5).setVisible(false);
    this.bubble = this.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#222', backgroundColor: '#ffffff', padding: { x: 14, y: 8 } })
      .setOrigin(0.5, 1).setScale(0.12).setDepth(7).setVisible(false);
    // Runaway pup: the dog (only when it's close) and its woofs, both above the fog so they can be found.
    this.pupImg = this.add.image(0, 0, 'pup').setOrigin(0.5, 0.75).setDepth(5.4).setVisible(false);
    this.woofText = this.add.text(0, 0, STRINGS.woof, { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#5d3412', fontStyle: 'bold', backgroundColor: '#fff8e1', padding: { x: 14, y: 8 } })
      .setOrigin(0.5).setScale(0.14).setDepth(5.6).setVisible(false);
    this.pupLastX = 0; this.pupFlip = false;
    this.scooter = this.add.container(this.state.vehicle.pos.x, this.state.vehicle.pos.y, [body, tank, cab, other]).setDepth(6).setScale(SCOOTER_SCALE);

    const cam = this.cameras.main;
    this.look = { x: 0, y: 0 };
    cam.setZoom(zoomFor(this.scale.width, this.scale.height));
    const onResize = (size: Phaser.Structs.Size) => cam.setZoom(zoomFor(size.width, size.height));
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    cam.setBackgroundColor('#e9e1c9');

    this.scene.launch('hud');
    this.hud = this.scene.get('hud') as HudScene;
    this.hud.setTravel(trip ? STRINGS.travelChip(trip.place.name.split(' · ')[0], trip.level, LEVELS_PER_CITY) : bt ? `🚩 ${STRINGS.btStage(bt.stage)} · ${ctx.city.name.split(' · ')[0]}` : null);
    this.applyView(loadSettings(ctx.storage).view);
    this.others = this.match ? new PlayerSprites(this) : null;
    // The round can end from the network at any moment: note it, and finish on the next frame.
    this.match?.whenOver(e => { this.matchEnd = e; });
    this.events.once('shutdown', () => this.match?.dispose());
    // Leaving mid-run keeps what you explored but doesn't count as a run (a match: you leave it, or end it if hosting).
    const toMenu = () => {
      if (this.done) return;
      this.done = true;
      this.match?.leave();
      const c = getCtx();
      c.save = { ...c.save, fog: { ...c.save.fog, [c.city.id]: revealedKeys(c.fog) }, explored: { ...c.save.explored, [c.city.id]: percentRevealed(c.fog) }, lastCity: c.breakthrough ? c.save.lastCity : c.city.id };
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
    if (this.match) { this.updateMatch(this.match, deltaMs); return; }
    const s = this.state;
    const ctx = getCtx();
    const cam = this.cameras.main;
    const shooting = s.quest.kind === 'fight' || s.quest.kind === 'breakthrough';
    this.hud.controls.setActionLabel(shooting ? STRINGS.fire : 'BEEP');
    this.state = stepRun(s, this.hud.controls.read(s.vehicle.heading, this.view, this.camRot, shooting, deltaMs / 1000), deltaMs / 1000, this.env);
    const v = this.state.vehicle;
    this.fogLayer.revealAt(v.pos);
    this.poseBarrels(deltaMs / 1000);
    // Just shot: blink while you can't be hit again.
    const hitBlink = (this.state.quest.enemies?.invulnSec ?? 0) > 0 && Math.floor(this.time.now / 100) % 2 === 0;
    this.scooter.setPosition(v.pos.x, v.pos.y).setRotation(v.heading + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.25 : 0)).setAlpha(hitBlink ? 0.35 : 1);
    this.drawDynamic();
    this.moveCamera(deltaMs);
    const screen = worldToScreen(v.pos, cam.midPoint, this.camRot, cam.zoom, this.scale.width, this.scale.height);
    const arrows = goalArrows(this.state).map(a => ({ ...a, angle: a.angle + this.camRot }));
    this.hud.render(this.state, screen, arrows, streetNameAt(ctx.index, v.pos), this.camRot, cam.zoom);

    if (isOver(this.state)) this.finish();
  }

  /** A round with friends: drive, talk to the others (MatchRun), draw everyone, and finish when it's over. */
  private updateMatch(m: MatchRun, deltaMs: number) {
    if (this.matchEnd) { this.finishMatch(m, this.matchEnd); return; }
    const dt = deltaMs / 1000, t = this.time.now / 1000;
    const attacker = m.role === 'attacker';
    const f = m.step(dt, this.hud.controls.read(this.state.vehicle.heading, this.view, this.camRot, !attacker, dt), performance.now());
    const v = (this.state.vehicle = f.vehicle), me = f.me;
    this.hud.controls.setActionLabel(attacker ? skillButton(me, m.look) : STRINGS.fire);
    this.fogLayer.revealAt(v.pos);
    if (f.fired) this.sinceFire = 0;
    this.sinceFire += dt;
    poseBarrels(this.barrels, me?.weapon ?? 1, recoilAt(this.sinceFire));
    const out = !!me && me.respawnSec > 0;
    const blink = me && me.invulnSec > 0 && Math.floor(t * 10) % 2 === 0 ? 0.35 : 1;
    this.scooter.setPosition(v.pos.x, v.pos.y).setRotation(v.heading + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.25 : 0)).setAlpha(out ? 0 : blink);
    if (this.meMonster && m.look) {
      const dx = Math.cos(v.heading) * Math.cos(this.camRot) - Math.sin(v.heading) * Math.sin(this.camRot);
      if (Math.abs(v.speed) > 0.3 && Math.abs(dx) > 0.05) this.meFlip = dx * Math.sign(v.speed) < 0;
      poseMonster(this.meMonster, m.look, v.pos, t, 0, this.camRot + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.25 : 0), this.meFlip);
      this.meMonster.setVisible(!out).setAlpha(this.meMonster.alpha * blink * (me && vanished(me) ? VANISH_ALPHA : 1));
      if (me && leaping(me)) this.meMonster.setScale(this.meMonster.scaleX * AIR_SCALE, this.meMonster.scaleY * AIR_SCALE);
    }
    this.dyn.clear();
    if (f.view) {
      this.drawPuddles(this.dyn, t, f.view.puddles);
      this.drawFight(this.dyn, t, f.view, me?.weapon ?? 1);
      this.drawWebs(this.dyn, f.view.webs);
      this.drawSkillCues(this.dyn, t, f.view.players.map(p => (p.id === m.me ? { ...p, pos: v.pos } : p)));
      this.others?.sync(f.view.players, m.me, this.camRot, t);
    }
    this.moveCamera(deltaMs);
    const hud = f.view ? matchHud(f.view, m.me) : { task: '', badge: '' };
    const waitText = m.isHost ? STRINGS.mpWaitingFriends : STRINGS.mpGetReady;
    const banner = f.waiting ? { text: waitText, alpha: 1 }
      : f.view && f.view.bannerSec > 0 ? { text: STRINGS.waveBanner(f.view.wave + 1, WAVES.length), alpha: Math.min(1, f.view.bannerSec) } : null;
    this.hud.renderMatch({
      clock: matchClock(f.view), task: hud.task, badge: hud.badge, banner, attacker, view: f.view, me: m.me,
      pos: v.pos, heading: v.heading,
    }, streetNameAt(getCtx().index, v.pos), this.camRot);
  }

  /** Map view: lead the camera ahead of the vehicle. Follow view: turn the map so the vehicle points up. */
  private moveCamera(deltaMs: number) {
    const cam = this.cameras.main, v = this.state.vehicle;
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
  }

  /** Replay the saved best run in step with this race's clock (samples every SAMPLE_SEC, from just after Go!). */
  private drawGhost() {
    const r = this.state.quest.race, p = this.ghostPath;
    const k = r && p ? r.raceSec / SAMPLE_SEC - 1 : -1, i = Math.floor(k);
    const show = !!r && !!p && r.countdown === 0 && i >= 0 && 2 * (i + 1) + 1 < p.length;
    this.ghost.setVisible(show);
    if (!show || !p) return;
    const f = k - i, ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * i + 2], by = p[2 * i + 3];
    this.ghost.setPosition(ax + (bx - ax) * f, ay + (by - ay) * f);
    if (Math.hypot(bx - ax, by - ay) > 0.05) this.ghost.setRotation(Math.atan2(by - ay, bx - ax));
  }

  /** The pup, drawn only within SEE_M (otherwise you hunt by woofs), facing its way, hopping by mood. */
  private drawPup(t: number) {
    const p = this.state.quest.pup, v = this.state.vehicle.pos;
    const seen = !!p && Math.hypot(p.pos.x - v.x, p.pos.y - v.y) <= SEE_M;
    this.pupImg.setVisible(seen);
    if (p && seen) {
      const dx = (p.pos.x - this.pupLastX) * Math.cos(this.camRot) - (p.pos.y - this.pupLastY) * Math.sin(this.camRot);
      if (Math.abs(dx) > 0.005) this.pupFlip = dx < 0;
      const pose = pupPose(p.mode, t), D = pupScale(this.pupImg.frame.width);
      const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
      this.pupImg.setPosition(p.pos.x + up.x * pose.dy, p.pos.y + up.y * pose.dy)
        .setScale(D * pose.sx * (this.pupFlip ? -1 : 1), D * pose.sy).setRotation(-this.camRot + pose.rot * (this.pupFlip ? -1 : 1));
    }
    if (p) { this.pupLastX = p.pos.x; this.pupLastY = p.pos.y; }
    // Caught! A red heart pops up where the pup was, rising and fading.
    if (p?.poof) {
      const k = 1 - p.poof.ttl / 0.8, g = this.dyn, up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
      const side = { x: Math.cos(this.camRot), y: -Math.sin(this.camRot) }, r = 2.2 + k * 2.5, lift = 4 + k * 8;
      const c = { x: p.poof.pos.x + up.x * lift, y: p.poof.pos.y + up.y * lift };
      const at = (sx: number, uy: number) => ({ x: c.x + side.x * sx + up.x * uy, y: c.y + side.y * sx + up.y * uy });
      const l = at(-r * 0.5, r * 0.3), rr = at(r * 0.5, r * 0.3), a1 = at(-r, 0), a2 = at(r, 0), tip = at(0, -r * 1.3);
      g.fillStyle(0xff4d6d, 1 - k * 0.8).fillCircle(l.x, l.y, r * 0.55).fillCircle(rr.x, rr.y, r * 0.55).fillTriangle(a1.x, a1.y, a2.x, a2.y, tip.x, tip.y);
    }
    this.woofText.setVisible(!!p?.woof);
    if (p?.woof) this.woofText.setPosition(p.woof.pos.x, p.woof.pos.y).setRotation(-this.camRot).setAlpha(Math.min(1, p.woof.ttl * 2))
      .setScale(0.14 * (1 + Math.max(0, p.woof.ttl - 2) * 0.6));
  }

  /** The waiting passenger's face over their pickup (bobbing), and their latest line over the cab. */
  private drawTaxi(t: number) {
    const tx = this.state.quest.taxi;
    const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
    const wait = tx && this.state.quest.stops.find(s => s.role === 'pickup' && s.status === 'active');
    this.riderFace.setVisible(!!wait);
    if (tx && wait) {
      const lift = 22 + Math.sin(t * 4) * 1.2;
      this.riderFace.setTexture(riderTexture(tx.rider)).setDisplaySize(14, 14).setRotation(-this.camRot)
        .setPosition(wait.target.x + up.x * lift, wait.target.y + up.y * lift);
    }
    this.bubble.setVisible(!!tx?.bubble);
    if (tx?.bubble) {
      const v = this.state.vehicle.pos;
      this.bubble.setText(tx.bubble.text).setRotation(-this.camRot).setPosition(v.x + up.x * 22, v.y + up.y * 22);   // above the goal-arrow ring
    }
  }

  /** One barrel per goo blob at the current blaster level; they kick back each time the tank fires. */
  private poseBarrels(dt: number) {
    const f = this.state.quest.fight, b = this.state.quest.breakthrough;
    if (!f && !b) return;
    const cooldown = f ? f.players[0].cooldownSec : b!.fireCd;
    if (cooldown > this.lastCooldown + 1e-6) this.sinceFire = 0;   // the cooldown just restarted: a shot
    this.lastCooldown = cooldown;
    this.sinceFire += dt;
    poseBarrels(this.barrels, b ? b.weapon : this.state.quest.counters.weapon ?? 1, recoilAt(this.sinceFire));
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
    // A race shows only the next gate and (faintly) the one after it.
    const firstOpen = s.quest.stops.findIndex(st => st.status !== 'done');
    s.quest.stops.forEach((st, i) => {
      if (st.status === 'done') return;
      if (s.quest.race && i > firstOpen + 1) return;
      marker(st.target, st.role === 'pickup' ? 0x2e7d32 : 0xd81b60, st.status === 'active');
      // Numbered drops (batch): label stays upright in the follow view.
      if (st.num && li < this.markerNums.length) this.markerNums[li++].setVisible(true).setText(String(st.num)).setPosition(st.target.x, st.target.y).setRotation(-this.camRot);
    });
    for (; li < this.markerNums.length; li++) this.markerNums[li].setVisible(false);

    // Shooters and their warnings sit above the unexplored haze, so you can always see what's coming.
    this.shooterG.clear();
    if (s.quest.enemies) this.drawEnemies(this.shooterG, t, s.quest.enemies, s.vehicle.pos);
    const f = this.state.quest.fight;
    if (f) {
      this.drawFight(g, t, f, this.state.quest.counters.weapon ?? 1);
      this.drawWebs(g, f.webs);
      // Solo: a webbed tank is wrapped up until it wears off.
      const me = f.players[0];
      if (me?.stuckSec > 0) this.drawStuck(g, this.state.vehicle.pos, me.stuckSec);
    }
    if (s.quest.breakthrough) this.drawBreakthrough(g, t, s.quest.breakthrough);
    this.drawTaxi(t);
    this.drawPup(t);
    this.drawGhost();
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
      // A frog in the air is drawn bigger (closer to the camera), lifted off its shadow.
      const pose = monsterPose(m.kind, t, m.id * 1.7), D = 11 * MONSTERS[m.kind].size / 256 * (airborne(m) ? AIR_SCALE : 1);
      if (airborne(m)) pose.dy += 3;
      const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
      sp.img.setPosition(m.pos.x + up.x * pose.dy, m.pos.y + up.y * pose.dy)
        .setScale(D * pose.sx * (sp.flip ? -1 : 1), D * pose.sy)
        .setRotation(-this.camRot + pose.rot).setAlpha(pose.alpha);
      if (sp.flash > 0) sp.img.setTintFill(0xffffff); else sp.img.clearTint();
    }
    for (const [id, sp] of this.monsterSprites) if (!live.has(id)) { sp.img.destroy(); this.monsterSprites.delete(id); }
  }

  /** Cartoon monsters (no gore): slimes, zombies, ghosts; goo shots; sparkly poofs. `weapon` = your blaster level. */
  /** Slime goo: wobbly green pools that fade out in their last second. */
  private drawPuddles(g: Phaser.GameObjects.Graphics, t: number, puddles: Puddle[]) {
    for (const [i, pd] of puddles.entries()) {
      const a = Math.min(1, pd.ttl), { x, y } = pd.pos;
      g.fillStyle(0x7cb342, 0.45 * a).fillCircle(x, y, PUDDLE_R);
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 + i, r = PUDDLE_R * (0.55 + 0.08 * Math.sin(t * 2 + k + i));
        g.fillStyle(0x9ccc65, 0.5 * a).fillCircle(x + Math.cos(ang) * r, y + Math.sin(ang) * r, PUDDLE_R * 0.35);
      }
      g.fillStyle(0xdcedc8, 0.5 * a).fillCircle(x - PUDDLE_R * 0.3, y - PUDDLE_R * 0.3, 1.2);
    }
  }

  /**
   * Road shooters and what they fire. Every attack shows before it hurts: a catapult's target ring, a sniper's red line,
   * a zapper's warning stripe. `me` is where you are (turrets turn to face you).
   */
  /** A Breakthrough stage: the flag, the pick-ups, the monsters (blue while frozen), your goo and the poofs. */
  private drawBreakthrough(g: Phaser.GameObjects.Graphics, t: number, b: BreakState) {
    const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) }, side = { x: Math.cos(this.camRot), y: -Math.sin(this.camRot) };
    const at = (c: { x: number; y: number }, sx: number, uy: number) => ({ x: c.x + side.x * sx + up.x * uy, y: c.y + side.y * sx + up.y * uy });
    // The flag: a pole and a waving red pennant, standing up on screen.
    const goal = this.state.quest.stops.find(st => st.status !== 'done');
    if (goal) {
      const c = goal.target, foot = at(c, 0, 0), top = at(c, 0, 16), wave = Math.sin(t * 4) * 1.2;
      g.lineStyle(1, 0x4e342e, 1).lineBetween(foot.x, foot.y, top.x, top.y);
      const a = at(c, 0, 16), b2 = at(c, 0, 10), tip = at(c, 9, 13 + wave);
      g.fillStyle(0xe53935, 1).lineStyle(0.4, 0x8e1b1b, 1).fillTriangle(a.x, a.y, b2.x, b2.y, tip.x, tip.y).strokeTriangle(a.x, a.y, b2.x, b2.y, tip.x, tip.y);
    }
    for (const it of b.items) {
      const c = it.pos, pulse = 1 + 0.12 * Math.sin(t * 5 + it.id);
      const color = it.kind === 'repair' ? 0xe53935 : it.kind === 'blaster' ? 0xffb300 : it.kind === 'engine' ? 0xff6d00 : 0x1e88e5;
      g.fillStyle(color, 0.22).fillCircle(c.x, c.y, 6 * pulse);
      g.fillStyle(0xffffff, 1).lineStyle(0.5, color, 1).fillCircle(c.x, c.y, 3.6 * pulse).strokeCircle(c.x, c.y, 3.6 * pulse);
      const p = (sx: number, uy: number) => at(c, sx * pulse, uy * pulse);
      g.fillStyle(color, 1);
      if (it.kind === 'repair') {
        // A heart.
        const l = p(-0.9, 0.5), r = p(0.9, 0.5), a1 = p(-1.85, 0.2), a2 = p(1.85, 0.2), tip = p(0, -2);
        g.fillCircle(l.x, l.y, 1).fillCircle(r.x, r.y, 1).fillTriangle(a1.x, a1.y, a2.x, a2.y, tip.x, tip.y);
      } else if (it.kind === 'blaster') {
        // A lightning bolt.
        const q = [p(0.6, 2.2), p(-1.3, -0.2), p(0, -0.2), p(-0.6, -2.2), p(1.3, 0.3), p(0, 0.3)];
        g.fillPoints(q, true);
      } else if (it.kind === 'engine') {
        // Two speed chevrons pointing up.
        for (const o of [-0.9, 0.9]) {
          const l = p(-1.5, o - 0.6), m = p(0, o + 0.9), r = p(1.5, o - 0.6);
          g.lineStyle(0.7, color, 1).lineBetween(l.x, l.y, m.x, m.y).lineBetween(m.x, m.y, r.x, r.y);
        }
      } else {
        // A shield.
        g.fillPoints([p(-1.6, 1.8), p(1.6, 1.8), p(1.6, 0), p(0, -2.2), p(-1.6, 0)], true);
      }
    }
    this.syncMonsterSprites(b.monsters, t);
    // Frozen by the ice-cream van: an icy ring, and a cold tint.
    for (const m of b.monsters) {
      if (m.frozenSec <= 0) continue;
      this.monsterSprites.get(m.id)?.img.setTint(0x9be7ff);
      g.fillStyle(0xb3e5fc, 0.35).fillCircle(m.pos.x, m.pos.y, 5).lineStyle(0.6, 0x81d4fa, 0.95).strokeCircle(m.pos.x, m.pos.y, 5);
    }
    this.drawShotsAndPoofs(g, b.shots, b.poofs);
  }

  private drawEnemies(g: Phaser.GameObjects.Graphics, t: number, f: EnemyField, me: { x: number; y: number }) {
    const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
    // Telegraphs first, under everything.
    for (const m of f.melons) {
      const k = 1 - m.leftSec / MELON_SEC, pulse = 0.5 + 0.5 * Math.sin(t * 14);
      g.fillStyle(0xe53935, 0.12 + 0.25 * k).fillCircle(m.to.x, m.to.y, MELON_R);
      g.lineStyle(0.5, 0xe53935, 0.6 + 0.4 * pulse).strokeCircle(m.to.x, m.to.y, MELON_R);
      g.lineStyle(0.3, 0xe53935, 0.8).lineBetween(m.to.x - 1.5, m.to.y, m.to.x + 1.5, m.to.y).lineBetween(m.to.x, m.to.y - 1.5, m.to.x, m.to.y + 1.5);
    }
    for (const e of f.enemies) {
      if (e.aim) {
        const locked = e.aim.leftSec <= AIM_LOCK_SEC, a = e.aim.dir;
        g.lineStyle(locked ? 0.5 : 0.25, 0xff1744, locked ? 0.95 : 0.45 + 0.3 * Math.sin(t * 20));
        g.lineBetween(e.pos.x, e.pos.y, e.pos.x + Math.cos(a) * 80, e.pos.y + Math.sin(a) * 80);
      }
      if (e.zap) {
        const z = e.zap;
        if (z.warnSec > 0) {
          g.lineStyle(ZAP_HALF_W * 2, 0xffeb3b, 0.18 + 0.15 * Math.sin(t * 18)).lineBetween(z.a.x, z.a.y, z.b.x, z.b.y);
          g.lineStyle(0.2, 0xffc107, 0.9).lineBetween(z.a.x, z.a.y, z.b.x, z.b.y);
        } else {
          g.lineStyle(ZAP_HALF_W * 2, 0x4dd0e1, 0.45).lineBetween(z.a.x, z.a.y, z.b.x, z.b.y);
          g.lineStyle(1.2, 0xffffff, 0.95).lineBetween(z.a.x, z.a.y, z.b.x, z.b.y);
        }
      }
    }
    // The shooters.
    for (const e of f.enemies) {
      // Drawn around the origin, then moved into place and scaled up so they're easy to spot.
      const face = Math.atan2(me.y - e.pos.y, me.x - e.pos.x), x = 0, y = 0;
      g.save(); g.translateCanvas(e.pos.x, e.pos.y); g.scaleCanvas(SHOOTER_SCALE, SHOOTER_SCALE);
      g.fillStyle(0x000000, 0.2).fillCircle(x + 0.5, y + 0.6, 2.8);
      if (e.kind === 'turret') {
        g.lineStyle(1.4, 0x37474f, 1).lineBetween(x, y, x + Math.cos(face) * 3.6, y + Math.sin(face) * 3.6);
        g.fillStyle(0x8bc34a, 1).fillCircle(x + Math.cos(face) * 3.6, y + Math.sin(face) * 3.6, 0.7);
        g.fillStyle(0x607d8b, 1).lineStyle(0.4, 0x263238, 1).fillCircle(x, y, 2.4).strokeCircle(x, y, 2.4);
        g.fillStyle(0x90a4ae, 1).fillCircle(x - 0.6, y - 0.6, 0.9);
      } else if (e.kind === 'catapult') {
        g.fillStyle(0x8d6e63, 1).lineStyle(0.4, 0x4e342e, 1).fillRect(x - 2.2, y - 2.2, 4.4, 4.4).strokeRect(x - 2.2, y - 2.2, 4.4, 4.4);
        const swing = e.cd < 0.4 ? -1.2 : 0.6, ax = x + Math.cos(face + swing) * 3, ay = y + Math.sin(face + swing) * 3;
        g.lineStyle(0.8, 0x5d4037, 1).lineBetween(x, y, ax, ay);
        if (e.cd > 0.6) g.fillStyle(0x43a047, 1).lineStyle(0.3, 0x1b5e20, 1).fillCircle(ax, ay, 1).strokeCircle(ax, ay, 1);
      } else if (e.kind === 'spinner') {
        g.fillStyle(0x7e57c2, 1).lineStyle(0.4, 0x311b92, 1).fillCircle(x, y, 2.4).strokeCircle(x, y, 2.4);
        g.lineStyle(0.5, 0xffd54f, 1);
        for (let k = 0; k < 4; k++) { const a = t * 3 + e.phase + (k * Math.PI) / 2; g.lineBetween(x, y, x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2); }
        g.fillStyle(0xffd54f, 1).fillCircle(x, y, 0.8);
      } else if (e.kind === 'sniper') {
        const a = e.aim ? e.aim.dir : face;
        g.lineStyle(0.9, 0x263238, 1).lineBetween(x, y, x + Math.cos(a) * 3.8, y + Math.sin(a) * 3.8);
        g.fillStyle(0x558b2f, 1).lineStyle(0.4, 0x1b3d0f, 1).fillCircle(x, y, 2).strokeCircle(x, y, 2);
        g.fillStyle(0xff1744, 1).fillCircle(x + Math.cos(a) * 1.2, y + Math.sin(a) * 1.2, 0.45);
      } else {
        const glow = e.zap && e.zap.warnSec > 0 ? 0.5 + 0.5 * Math.sin(t * 25) : 0.2;
        g.fillStyle(0xfff59d, glow).fillCircle(x, y, 3);
        g.fillStyle(0x546e7a, 1).lineStyle(0.4, 0x263238, 1).fillCircle(x, y, 1.7).strokeCircle(x, y, 1.7);
        g.lineStyle(0.35, 0xffeb3b, 1).strokeCircle(x, y, 1);
      }
      // Breakthrough: shooters can be destroyed (pips = hits left) and frozen by the ice-cream van.
      if ((e.frozenSec ?? 0) > 0) g.lineStyle(0.6, 0x81d4fa, 0.9).strokeCircle(x, y, 3.4);
      g.restore();
      if (e.hp !== undefined) {
        const side = { x: Math.cos(this.camRot), y: -Math.sin(this.camRot) }, lift = 5.5 * SHOOTER_SCALE;
        for (let i = 0; i < e.hp; i++) {
          const o = (i - (e.hp - 1) / 2) * 1.6, px = e.pos.x + up.x * lift + side.x * o, py = e.pos.y + up.y * lift + side.y * o;
          g.fillStyle(0xff5252, 1).lineStyle(0.3, 0x7f0000, 1).fillCircle(px, py, 0.6).strokeCircle(px, py, 0.6);
        }
      }
    }
    // Shots in flight.
    for (const b of f.bullets) {
      if (b.kind === 'snipe') {
        g.lineStyle(0.6, 0xffffff, 1).lineBetween(b.pos.x, b.pos.y, b.pos.x - b.vel.x * 0.05, b.pos.y - b.vel.y * 0.05);
        g.lineStyle(0.25, 0xff1744, 1).lineBetween(b.pos.x, b.pos.y, b.pos.x - b.vel.x * 0.05, b.pos.y - b.vel.y * 0.05);
      } else if (b.kind === 'bolt') g.fillStyle(0x9ccc65, 1).lineStyle(0.3, 0x33691e, 1).fillCircle(b.pos.x, b.pos.y, 1.1).strokeCircle(b.pos.x, b.pos.y, 1.1);
      else g.fillStyle(0xff9800, 1).lineStyle(0.25, 0xbf360c, 1).fillCircle(b.pos.x, b.pos.y, 0.7).strokeCircle(b.pos.x, b.pos.y, 0.7);
    }
    // Melons in the air: a shadow on the ground, the melon high above it on its arc.
    for (const m of f.melons) {
      const k = 1 - m.leftSec / MELON_SEC, gx = m.from.x + (m.to.x - m.from.x) * k, gy = m.from.y + (m.to.y - m.from.y) * k, h = 14 * 4 * k * (1 - k);
      g.fillStyle(0x000000, 0.2).fillCircle(gx, gy, 1.2);
      const mx = gx + up.x * h, my = gy + up.y * h;
      g.fillStyle(0x66bb6a, 1).lineStyle(0.35, 0x1b5e20, 1).fillCircle(mx, my, 1.4).strokeCircle(mx, my, 1.4);
      g.lineStyle(0.25, 0x1b5e20, 1).lineBetween(mx - 1, my, mx + 1, my);
    }
  }

  /** Spider webs in flight: a white ball with a thread trailing behind it. */
  private drawWebs(g: Phaser.GameObjects.Graphics, webs: Web[]) {
    for (const w of webs) {
      const { x, y } = w.pos;
      g.lineStyle(0.4, 0xffffff, 0.7).lineBetween(x, y, x - w.dir.x * 6, y - w.dir.y * 6);
      g.fillStyle(0xffffff, 0.9).lineStyle(0.3, 0x9e9e9e, 1).fillCircle(x, y, 1.4).strokeCircle(x, y, 1.4);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        g.lineStyle(0.25, 0x9e9e9e, 1).lineBetween(x - Math.cos(a) * 1.4, y - Math.sin(a) * 1.4, x + Math.cos(a) * 1.4, y + Math.sin(a) * 1.4);
      }
    }
  }

  /** A web wrapped over a stuck tank: spokes and rings, fading as it wears off. */
  private drawStuck(g: Phaser.GameObjects.Graphics, pos: { x: number; y: number }, leftSec: number) {
    const a = Math.min(1, leftSec / 0.4) * 0.85, R = 6.5;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      g.lineStyle(0.35, 0xffffff, a).lineBetween(pos.x, pos.y, pos.x + Math.cos(ang) * R, pos.y + Math.sin(ang) * R);
    }
    for (const r of [2.2, 4.2, 6.2]) g.lineStyle(0.3, 0xffffff, a).strokeCircle(pos.x, pos.y, r);
  }

  /** What skills look like to everyone: a roar ring, a charging brute's dust, dizzy stars over a stunned tank. */
  private drawSkillCues(g: Phaser.GameObjects.Graphics, t: number, players: BattlePlayer[]) {
    for (const p of players) {
      if (p.respawnSec > 0) continue;
      const { x, y } = p.pos;
      if (p.role === 'attacker' && p.look && p.skillSec > 0) {
        const skill = SKILL_OF[p.look];
        if (skill === 'roar') {
          const k = 1 - p.skillSec / SKILL_CUE_SEC;
          g.lineStyle(1.2, 0xffffff, 0.8 * (1 - k)).strokeCircle(x, y, 4 + k * (ROAR_M - 4));
          g.lineStyle(0.6, 0xff7043, 0.7 * (1 - k)).strokeCircle(x, y, 2 + k * (ROAR_M - 6));
        } else if (skill === 'charge') {
          for (let i = 0; i < 6; i++) {
            const a = t * 6 + (i / 6) * Math.PI * 2, r = 6 + Math.sin(t * 20 + i) * 0.8;
            g.fillStyle(0xd7ccc8, 0.7).fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.3);
          }
          g.lineStyle(0.6, 0xff9800, 0.8).strokeCircle(x, y, 6.5);
        }
      }
      if (p.role === 'defender' && p.stuckSec > 0) this.drawStuck(g, p.pos, p.stuckSec);
      if (p.role === 'defender' && p.stunSec > 0) {
        const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
        const cx = x + up.x * 7, cy = y + up.y * 7;
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + (i / 3) * Math.PI * 2;
          const sx = cx + Math.cos(a) * 3, sy = cy + Math.sin(a) * 1.4;
          const star = Array.from({ length: 10 }, (_, j) => {
            const b = -Math.PI / 2 + (j * Math.PI) / 5, r = j % 2 ? 0.45 : 1.1;
            return { x: sx + Math.cos(b) * r, y: sy + Math.sin(b) * r };
          });
          g.fillStyle(0xffeb3b, 1).fillPoints(star, true);
        }
      }
    }
  }

  private drawFight(g: Phaser.GameObjects.Graphics, t: number, f: FightView, weapon: number) {
    this.drawCastle(g, f.castle, f.monsters, t);
    this.syncMonsterSprites(f.monsters, t);
    for (const m of f.monsters) {
      // Level pips above tougher monsters show how strong your blaster must be (red ring = too tough right now).
      const tier = MONSTERS[m.kind].tier, size = MONSTERS[m.kind].size, { x } = m.pos, y = m.pos.y;
      if (tier < 2) continue;
      if (weapon < tier) g.lineStyle(0.6, 0xe53935, 0.9).strokeCircle(x, y, 5.8 * size);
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
    this.drawShotsAndPoofs(g, f.shots, f.poofs);
  }

  /** Goo blobs in flight, and the sparkly poof a zapped monster leaves. */
  private drawShotsAndPoofs(g: Phaser.GameObjects.Graphics, shots: readonly { pos: { x: number; y: number }; big?: boolean }[], poofs: FightView['poofs']) {
    for (const s of shots) {
      const r = s.big ? 1.9 : 1.3;
      g.fillStyle(0xb6ff3b, 1).lineStyle(0.3, 0x4c7a00, 1).fillCircle(s.pos.x, s.pos.y, r).strokeCircle(s.pos.x, s.pos.y, r);
    }
    for (const p of poofs) {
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
    let coins = res.coins;
    if (q.kind === 'survival') {
      const rec = recordSurvival(ctx.save, ctx.city.id, q.counters.sec);
      ctx.save = rec.save;
      lines = [...res.lines, STRINGS.survivalBest(fmtTime(rec.best)), ...(rec.isNewBest ? [STRINGS.newBest] : [])];
      if (rec.isNewBest) coins += SURVIVAL_BEST_COINS;
    }
    if (q.kind === 'race' && q.race && res.success) {
      const rec = recordRace(ctx.save, ctx.city.id, q.race.course, q.race.raceSec, q.race.path);
      ctx.save = rec.save;
      lines = [...res.lines, STRINGS.raceBest(fmtTime(rec.best)), ...(rec.isNewBest ? [STRINGS.newBest] : [])];
      if (rec.isNewBest) coins += NEW_BEST_COINS;
    }
    const wk = this.state.weather.kind, braved = weatherCoins(coins, wk);
    if (braved > coins) lines = [...lines, STRINGS.weatherBonus(STRINGS.weatherName[wk], braved - coins)];
    coins = braved;
    const lastCity = ctx.save.lastCity;
    ctx.save = applyRun(ctx.save, ctx.city.id, coins, revealedKeys(ctx.fog), percentRevealed(ctx.fog));
    // Breakthrough: cleared = on to a new city with what you carry; knocked out = the run is over (keep the best).
    let breakthrough: ResultData['breakthrough'];
    let title = '';
    const run = ctx.breakthrough ? ctx.save.breakthrough : undefined;
    if (run && q.breakthrough) {
      ctx.save = { ...ctx.save, lastCity };   // Continue isn't for a Breakthrough stage
      const r = afterStage(run, carryOn(q.breakthrough), res.success, createRng((Date.now() ^ (Math.random() * 1e9)) >>> 0), CITIES.map(c => c.id));
      if (r.over) {
        const { breakthrough: _gone, ...rest } = ctx.save;
        const rec = recordBreakthrough(rest, r.reached - 1, r.zaps);
        ctx.save = rec.save;
        const best = ctx.save.breakthroughBest!;
        lines = [...lines, STRINGS.btBest(best.stages, best.zaps), ...(rec.isNewBest ? [STRINGS.newBest] : [])];
        breakthrough = { outcome: 'over' };
        title = STRINGS.btOver;
      } else {
        const next = nextName(r.trip.next, id => CITIES.find(c => c.id === id)?.name ?? id);
        ctx.save = { ...ctx.save, breakthrough: r.trip };
        lines = [...lines, STRINGS.btNext(next)];
        breakthrough = { outcome: 'next', next };
        title = STRINGS.btStageCleared(q.breakthrough.stage);
      }
    }
    // Travel the world: a win unlocks the next level, or (after the last) flies you on to the next city.
    let travel: ResultData['travel'];
    const trip = ctx.travel ? ctx.save.travel : undefined;
    if (trip) {
      const r = afterLevel(trip, res.success, createRng((Date.now() ^ (Math.random() * 1e9)) >>> 0));
      ctx.save = { ...ctx.save, travel: r.travel };
      const city = trip.place.name.split(' · ')[0];
      const head = r.outcome === 'city' ? [STRINGS.travelCityDone(city), STRINGS.travelNextStop(r.next!.name), STRINGS.travelCitiesDone(r.travel.cities)]
        : r.outcome === 'next' ? [STRINGS.travelCleared(trip.level, LEVELS_PER_CITY)] : [STRINGS.travelRetry(trip.level, LEVELS_PER_CITY)];
      lines = [...head, ...lines];
      travel = { outcome: r.outcome, next: r.next?.name.split(' · ')[0] };
    }
    writeSave(ctx.storage, ctx.save);
    const fact = res.factPoiId ? ctx.facts[res.factPoiId] : undefined;
    const data: ResultData = {
      delivered: res.success, title: title || (q.kind === 'combo' ? STRINGS.chainOver : q.kind === 'fight' ? STRINGS.questFight : q.kind === 'taxi' ? STRINGS.taxiTitle : q.kind === 'pup' ? STRINGS.pupTitle : q.kind === 'survival' ? STRINGS.survivalTitle : q.kind === 'race' ? (res.success ? STRINGS.raceTitle : STRINGS.raceDnfTitle) : res.success ? STRINGS.delivered : STRINGS.failed), lines, stars: res.stars, coins, totalCoins: ctx.save.coins,
      explored: percentRevealed(ctx.fog), areaName: ctx.city.areaName, fact, travel, breakthrough,
    };
    this.scene.stop('hud');
    this.scene.pause();
    this.scene.launch('result', data);
  }

  /** The round is over: results count as a run for everyone; if the host left, only what you explored is kept. */
  private finishMatch(m: MatchRun, e: MatchEnd) {
    this.done = true;
    const ctx = getCtx();
    const explored = percentRevealed(ctx.fog);
    let data: ResultData;
    if (e.kind === 'results') {
      const coins = e.results.players.find(p => p.id === m.me)?.coins ?? 0;
      ctx.save = matchSaveEffect(ctx.save, ctx.city.id, coins, revealedKeys(ctx.fog), explored, m.place);
      const { title, won } = resultTitle(e.results, m.me);
      data = { delivered: won, title, lines: rankLines(e.results, m.me), stars: 0, coins, totalCoins: ctx.save.coins, explored, areaName: ctx.city.areaName, match: true };
    } else {
      ctx.save = { ...ctx.save, fog: { ...ctx.save.fog, [ctx.city.id]: revealedKeys(ctx.fog) }, explored: { ...ctx.save.explored, [ctx.city.id]: explored } };
      data = { delivered: false, title: STRINGS.mpHostLeft, lines: [], stars: 0, coins: 0, totalCoins: ctx.save.coins, explored, areaName: ctx.city.areaName, match: true, noCoins: true };
    }
    writeSave(ctx.storage, ctx.save);
    this.scene.stop('hud');
    this.scene.pause();
    this.scene.launch('result', data);
  }
}
