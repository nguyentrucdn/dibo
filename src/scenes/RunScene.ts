import Phaser from 'phaser';
import { revealedKeys, percentRevealed } from '../game/fog';
import { goalArrows, isOver, startRun, stepRun, type RunState } from '../game/run';
import { QUESTS, type QuestEnv } from '../game/quests';
import type { Castle, Monster, MonsterKind, QuestKind } from '../game/quests/types';
import { lookOf, skinOf, type Skin } from '../game/looks';
import { paintMachine } from '../render/recolor';
import { MONSTER_SVG, monsterColor, monsterDataUri, monsterPose, monsterTexture } from '../render/monsterArt';
import { RIDER_SVG, TAXI_SVG, riderTexture } from '../render/taxiArt';
import { SCOOTER_SVG } from '../render/scooterArt';
import { pickWeather, weatherCoins } from '../game/weather';
import { PUP_SVG, pupPose, pupScale } from '../render/pupArt';
import { SEE_M } from '../game/quests/pup';
import type { RiderKind } from '../game/quests/types';
import { BARREL_SVG, HULL_SVG, FIT, PX_PER_UNIT, TURRET_SVG, VEHICLE_SCALE, recoilAt, svgDataUri } from '../render/tankArt';
import { MONSTERS, WALL_M } from '../game/quests/fight';
import { AIM_LOCK_SEC, ENEMY, MELON_R, MELON_SEC, ZAP_HALF_W, type EnemyField, type EnemyKind } from '../game/enemies';
import { SHOOTER_ART, shooterTexture } from '../render/shooterArt';
import { Effects } from '../render/effects';
import { distanceGain, sfx } from '../audio/sfx';
import { music, trackFor } from '../audio/music';
import { cueSnap, cues, type CueSnap } from '../audio/cues';
import { svgDataUri as svgUri } from '../render/tankArt';
import { SURVIVAL_BEST_COINS, survivalScore } from '../game/quests/survival';
import { applyRun, bestRaceFor, recordRaid, recordSurvival, loadSettings, recordChain, recordRace, resolveQuest, writeSave, writeSettings } from '../game/save';
import { NEW_BEST_COINS, fmtTime } from '../game/quests/race';
import { createRng } from '../game/rng';
import { STRINGS } from '../strings';
import { buildMapTiles, mapPxPerM, worldBounds } from '../render/drawMap';
import { ChunkTiles } from '../render/chunkTiles';
import { ChunkLoader } from '../map/chunkLoader';
import { cellRect } from '../map/chunks';
import { realHouses } from '../map/overture';
import { fetchOverpass } from '../map/places';
import { createWorld, type World } from '../map/world';
import type { MapData, Vec2 } from '../map/types';
import { addStreetLabels, type StreetLabel } from '../render/streetLabels';
import { followRotation, smoothAngle, uprightAngle, worldToScreen, type ViewMode } from '../render/view';
import { streetNameAt, surfaceAt } from '../map/spatial';
import { FogLayer } from '../render/fogLayer';
import type { HudArrow, HudScene } from '../ui/hud';
import { PlayerSprites, poseBarrels, poseMonster, tankParts } from '../render/playerSprites';
import { clearMatch, getMatch } from '../net/matchContext';
import { matchSaveEffect } from '../net/match';
import { matchClock, matchHud, rankLines, resultTitle, skillButton } from '../net/matchView';
import type { DrawnBattle } from '../net/protocol';
import { drawPuddles, drawSkillCues, drawStuck } from '../render/fight/groundArt';
import { AIR_SCALE, VANISH_ALPHA, WAVES, leaping, vanished } from '../game/battle/battle';
import type { Web } from '../game/battle/types';
import { ITEM_COLOR, ITEM_ICON } from './itemLook';
import { getCtx } from './context';
import { ABILITY, dashing, rechargeShare, type Decoy } from '../game/abilities';
import { Blasts } from '../render/fight/blasts';
import { disc } from '../render/fight/disc';
import { drawBigWarnings, drawLegs } from '../render/fight/bossArt';
import { BIG, flies, isBig, isBossKind as isBoss, tookOff, type BossKind } from '../game/bosses';
import { hqAt, isHq } from '../game/bossKinds';
import { drawMonsterTricks, drawNewEnemies } from '../render/fight/enemyArt';
import { FrameDiff } from '../render/fight/frameDiff';
import { FpsGuard, KingEntrance, Streak, TimeWarp, menuNow } from '../render/fight/fxRules';
import { Gunfire } from '../render/fight/gunfire';
import { MonsterFx } from '../render/fight/monsterFx';
import { Popups } from '../render/fight/popups';
import { VehicleFx } from '../render/fight/vehicleFx';
import { drawAbilities } from '../render/abilityArt';
import { Meetings, isTipKind } from '../game/firstMeeting';
import { carryOn, type BMonster, type BreakState } from '../game/breakthrough';
import { afterStage, nextName, recordBreakthrough, retryRun } from '../game/breakthroughTrip';
import { CITIES } from '../map/cities';
import { COPTER_TEXTURE, CRAFT_TEXTURE, ROTOR_TEXTURE, VEHICLE_TEXTURE, loadVehicleArt, rideTexture } from './vehicleTextures';
import { FLIGHT, STOMP } from '../game/flight';
import { TIERS, craftOf, rideAt, spent, tierDef, type Arsenal } from '../game/arsenal';
import type { ResultData } from './ResultScene';
import { squaresOf } from '../render/sky/cityMesh';
import { firstQuality, has3d, QualityGuard } from '../render/sky/street/quality';
import type { StreetView } from '../render/sky/street/streetView';
import type * as Worlds from '../render/sky/street/battleWorld';
import { place3d } from './place3d';
import { isBattle } from './menuModel';
import { camOf, nextCam, withCam, type CamId } from '../render/cams';
import { gaveUp3d, in3d, matchLook } from './look3d';
import { marksOver, threatsTo } from './threats';

import { MatchRun, type MatchEnd } from './runMatch';
import { RaidRun } from './runRaid';
import { TeamSprites } from '../render/teamSprites';
import { ARC_SEC, drawArc, drawBalls, drawCraft, drawHoles, drawRide, jumpScale, drawPower, type Arc } from '../render/fight/weaponArt';
import { pushCapped } from '../render/fight/fxRules';
import { loadedSpecial } from '../game/weaponData';
import { raidLines } from '../net/raidSnap';

type FightView = Pick<DrawnBattle, 'castle' | 'monsters' | 'items' | 'shots' | 'poofs'>;

/** Pixels per metre on screen: bigger screens see the same ~250 m, phones stay readable. */
const zoomFor = (w: number, h: number) => Phaser.Math.Clamp(Math.min(w, h) / 150, 3.5, 5.5);
/** The delivery scooter: cartoon art, top-down, at the taxi's size (in container units). */
function scooterImage(scene: Phaser.Scene, armed: boolean): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, armed ? VEHICLE_TEXTURE.scooter : 'scooter').setDisplaySize(128 / PX_PER_UNIT, 128 / PX_PER_UNIT);
}
/** Shooter machines are drawn this wide (metres): big enough to tell apart at a glance; hits don't change. */
const SHOOTER_SIZE_M = 13;
/** Breakthrough's and Survival's shots start inside the drawn vehicle: the flash goes this much farther out, at its nose. */
const MUZZLE_AHEAD_M = 2;
const BLUE_FLASH = 0x2979ff;
const SOLO_FIGHTS: readonly string[] = ['fight', 'breakthrough', 'survival', 'raid'];
const SKINS: Skin[] = [0, 1, 2, 'gold'];
/** How long an ordinary banner is up, fade included. */
const BANNER_HOLD_SEC = 1.5;
/** Machines whose body never turns (their gun may). */
const FIXED_BASE: ReadonlySet<EnemyKind> = new Set(['turret', 'zapper', 'rocketTruck', 'shieldTower', 'fortress', 'outpost', 'hq', 'hive', 'silo', 'eggSac', 'siloHatch']);
const SIZE_M: Partial<Record<EnemyKind, number>> = { fortress: 27, hq: 38, hive: 38, silo: 38, carrier: 32, outpost: 18, airship: 30, helicopter: 17, walker: 22, mothership: 26, driller: 22, eggSac: 12, siloHatch: 12 };
/** The pad a Sky carrier leaves behind (m across). */
const YARD_M = 38;
/** How big a machine is drawn (m). */
const machineSize = (e: { kind: EnemyKind; giant?: true }) => (SIZE_M[e.kind] ?? SHOOTER_SIZE_M * (e.giant ? BIG.giant.size : 1));
/** The last moments of a fight before the results screen. */
const ENDING_SEC = 0.9, HQ_ENDING_SEC = 2.4;
const LOOK_MOST = 28;               // m/s
const LOOK_AHEAD_S = 1.6;           // camera leads the scooter by this many seconds of travel

export class RunScene extends Phaser.Scene {
  private state!: RunState;
  private fogLayer!: FogLayer;
  private scooter!: Phaser.GameObjects.Container;
  private dyn!: Phaser.GameObjects.Graphics;
  private shooterG!: Phaser.GameObjects.Graphics;
  /** Glowing things (shots, lasers, arcs), drawn additively over the machines. */
  private glowG!: Phaser.GameObjects.Graphics;
  private fx!: Effects;
  private guns!: Gunfire;
  private blasts!: Blasts;
  private monsterFx!: MonsterFx;
  private popups!: Popups;
  private rideFx!: VehicleFx;
  /** Freeze and slow motion (solo only), kill streaks, and the watch for slow phones. */
  private warp!: TimeWarp;
  private streak!: Streak;
  private guard!: FpsGuard;
  private king!: KingEntrance;
  private seenMonsters!: FrameDiff<MonsterKind>;
  private seenShooters!: FrameDiff<EnemyKind>;
  private lastKills = 0;
  private lastWave = 0;
  /** Seconds left of a fight's last moments (the tower blowing up, the winning kill) before the results. */
  private ending: number | null = null;
  private shooterSprites = new Map<number, { base: Phaser.GameObjects.Image; gun: Phaser.GameObjects.Image | null; yard: Phaser.GameObjects.Image | null; kick: number; flash: number; lastHp: number; maxHp: number; smoke: number }>();
  /** Per shooter: 0 idle, 1 railgun aiming, 2 pylon charging (to start their sounds once). */
  private charging = new Map<number, number>();
  private pickedAt: { x: number; y: number }[] = [];
  private honked = false;
  /** Monster mayhem: the tank's hearts last frame (a drop is a hit). */
  private fightHearts = -1;
  /** Last frame's state, for the sounds of what changed (pick-ups, countdown, woofs, crashes). */
  private cueLast: CueSnap | null = null;
  private hud!: HudScene;
  private done = false;
  private look = { x: 0, y: 0 };
  private view: ViewMode = 'map';
  private labels: StreetLabel[] = [];
  private labelRot = 0;
  private camRot = 0;
  private env!: QuestEnv;
  /** Survival's endless map: the run's own growing copy of the city, what fetches it and what draws it. */
  /** The 3D street, once it is ready: then the flat map is the mini-map in the corner. `making`: the run waits for it. */
  private street: StreetView | null = null;
  private making = false;
  /** What turns a battle's state into a 3D picture (loaded with the street), damage numbers over that picture, and what was last shown of a match. */
  private worlds: typeof Worlds | null = null;
  private popups3d: Popups | null = null;
  private quality!: QualityGuard;
  private endless: { world: World; loader: ChunkLoader; tiles: ChunkTiles; cells: number } | null = null;
  private markerNums: Phaser.GameObjects.Text[] = [];

  /** One sprite per live monster, with what it needs for facing and the hit flash. */
  private barrels: Phaser.GameObjects.Image[] = [];
  private riderFace!: Phaser.GameObjects.Image;
  private pupImg!: Phaser.GameObjects.Image;
  private woofText!: Phaser.GameObjects.Text;
  private pupLastX = 0;
  private pupLastY = 0;
  private pupFlip = false;
  private bubble!: Phaser.GameObjects.Text;
  private lastCooldown = 0;
  /** The vehicle art layers, and Survival's tier they show (−1 = not set) and the last banner shown. */
  private rideParts: { body: Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown }; tank: Phaser.GameObjects.Container; cab: Phaser.GameObjects.Image; other: Phaser.GameObjects.Image } | null = null;
  private rideTier = -1;
  /** The fake of your vehicle (Decoy), and whose it is. */
  private decoyImg: { of: Decoy; img: Phaser.GameObjects.Container } | null = null;
  private lastBanner: Arsenal['banner'] = null;
  /** Missile smoke: puffs left behind, fading. */
  private trail: { x: number; y: number; ttl: number }[] = [];
  private sinceFire = 1;
  private monsterSprites = new Map<number, { img: Phaser.GameObjects.Image; skin: Skin; scale: number; lastX: number; lastY: number; lastHp: number; flash: number; flip: boolean }>();
  /** Playing with friends (null in single player): the round, the other players' sprites, and how it ended. */
  private match: MatchRun | null = null;
  /** Destroy the HQ with friends: runs or follows the raid; the rest of this scene plays it like a solo one. */
  private raid: RaidRun | null = null;
  private team: TeamSprites | null = null;
  private others: PlayerSprites | null = null;
  private meMonster: Phaser.GameObjects.Image | null = null;
  private meFlip = false;
  private matchEnd: MatchEnd | null = null;

  constructor() { super('run'); }

  preload() {
    loadVehicleArt(this);
    // The road shooters: a base and a gun each, rasterised at 2× for crisp zoom.
    // Other colours and paints, for the solo fights only.
    const ctx = getCtx(), looks = !!ctx.breakthrough || SOLO_FIGHTS.includes(loadSettings(ctx.storage).quest);
    for (const [kind, art] of Object.entries(SHOOTER_ART) as [EnemyKind, { base: string; gun?: string; yard?: string }][]) {
      for (const p of looks ? [0, 1, 2] : [0]) {
        if (!this.textures.exists(shooterTexture(kind, 'base', p))) this.load.svg(shooterTexture(kind, 'base', p), svgUri(paintMachine(art.base, p)), { width: 256, height: 256 });
        if (art.yard && p === 0 && !this.textures.exists(shooterTexture(kind, 'yard'))) this.load.svg(shooterTexture(kind, 'yard'), svgUri(art.yard), { width: 256, height: 256 });
        if (art.gun && !this.textures.exists(shooterTexture(kind, 'gun', p))) this.load.svg(shooterTexture(kind, 'gun', p), svgUri(paintMachine(art.gun, p)), { width: 256, height: 64 });
      }
    }
    // The monster art is SVG, rasterised once into crisp 256 px textures.
    for (const k of Object.keys(MONSTER_SVG) as MonsterKind[]) {
      for (const s of looks && k !== 'king' ? SKINS : [0 as const]) if (!this.textures.exists(monsterTexture(k, s))) this.load.svg(monsterTexture(k, s), monsterDataUri(k, s), { width: 256, height: 256 });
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
    // Warnings and shots sit above the machines (5.3) and the smoke and fire (5.45–5.5), below your vehicle (6):
    // dodging depends on seeing them.
    this.shooterG = this.add.graphics().setDepth(5.6);
    this.glowG = this.add.graphics().setDepth(5.65).setBlendMode(Phaser.BlendModes.ADD);
    this.fx = new Effects(this);
    this.fx.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.guns = new Gunfire(this, this.fx); this.blasts = new Blasts(this, this.fx);
    this.monsterFx = new MonsterFx(this, this.fx, this.blasts, () => sfx.play('slam'));
    this.popups = new Popups(this, this.fx); this.rideFx = new VehicleFx(this, this.fx, this.blasts);
    this.streak = new Streak(); this.guard = new FpsGuard(); this.king = new KingEntrance(); this.seenShooters = new FrameDiff();
    this.lastKills = -1; this.lastWave = 0; this.ending = null;
    this.shooterSprites = new Map(); this.charging = new Map(); this.honked = false; this.fightHearts = -1; this.cueLast = null;
    this.fogLayer = new FogLayer(this, ctx.map, ctx.fog);

    // Breakthrough: the stage, and what you carried into it (vehicle, hearts, upgrades), come from the saved run.
    const bt = ctx.breakthrough ? ctx.save.breakthrough : undefined;
    this.env = { map: ctx.map, index: ctx.index, featured: new Set(Object.keys(ctx.facts)), level: bt ? bt.stage : ctx.save.level };
    if (bt) this.env.carry = { vehicle: bt.vehicle, stage: bt.stage, hearts: bt.hearts, weapon: bt.weapon, engine: bt.engine, shield: bt.shield, zaps: bt.zaps };
    this.env.skill = bt ? bt.skill : loadSettings(ctx.storage).skill;
    // A match with friends is handed over once: a later solo run never sees it.
    const mctx = getMatch();
    clearMatch();
    const raiding = mctx?.start.mode === 'raid';
    this.raid = mctx && raiding ? new RaidRun(this.env, ctx.fog, mctx) : null;
    this.team = this.raid ? new TeamSprites(this) : null;
    this.match = mctx && !raiding ? new MatchRun(this.env, ctx.fog, mctx) : null;
    this.matchEnd = null;
    this.seenMonsters = new FrameDiff(!this.match);
    this.meetings = new Meetings(loadSettings(ctx.storage).met ?? []); this.bannerSec = 0; this.humIn = 0;
    this.warp = new TimeWarp(!this.match && !this.raid && !this.fx.reduced);
    this.endless = null;
    this.env.raidLevel = ctx.save.raidLevel ?? 1;
    if (this.match) this.state = this.match.initialRunState();
    else if (this.raid) this.state = this.raid.state;
    else {
      const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
      // Surprise me is resolved per run, so Next run can bring a different quest.
      const kind = bt ? 'breakthrough' : resolveQuest(loadSettings(ctx.storage).quest, createRng(seed ^ 0x9e3779b9), this.lastKind);
      this.lastKind = kind;
      // Weather gets wilder as you level up; races stay sunny so times are fair.
      const weather = kind === 'race' || kind === 'breakthrough' ? 'sunny' : pickWeather(createRng(seed ^ 0x5bd1e995), ctx.save.level - 1);
      if (kind === 'survival') this.startEndless(ctx.map);
      this.state = startRun(this.env, ctx.fog, seed, kind, weather);
      // The score to beat.
      if (kind === 'survival') this.state.quest.counters.high = ctx.save.survivalHigh?.[ctx.city.id] ?? 0;
    }
    // Music to match: a match with friends is a battle; solo, it depends on the quest.
    music.play(this.match ? 'battle' : trackFor(this.state.quest.kind));
    this.markerNums = Array.from({ length: 4 }, () => this.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#fff', fontStyle: 'bold' })
      .setStroke('#000', 6).setOrigin(0.5).setScale(0.12).setDepth(4.5).setVisible(false));

    const body = scooterImage(this, !!this.state.quest.arsenal || !!this.state.quest.breakthrough);
    // Street race: the time to beat on this course.
    const race = this.state.quest.race;
    const best = race ? bestRaceFor(ctx.save, ctx.city.id, race.course) : null;
    if (race && best) race.bestSec = best.timeSec;
    // Monster mayhem drives a cartoon tank instead: hull, then barrels (they recoil and multiply with the
    // blaster level), then the turret on top. Art is PX_PER_UNIT px per vehicle unit.
    const u = (px: number) => px / PX_PER_UNIT;
    const tankArt = tankParts(this);
    this.barrels = tankArt.barrels;
    const tank = this.add.container(0, 0, tankArt.parts);
    this.lastCooldown = 0; this.sinceFire = 1; this.decoyImg = null;
    // An attacker in a match drives a monster instead (drawn upright like the others, outside the turning container).
    const look = this.match?.role === 'attacker' ? this.match.look : null;
    this.meMonster = look ? this.add.image(0, 0, monsterTexture(look)).setOrigin(0.5, 0.62).setDepth(6) : null;
    this.meFlip = false;
    const ride = this.state.quest.breakthrough?.vehicle;
    const isTank = (this.state.quest.kind === 'fight' && !look) || ride === 'tank';
    // Taxi! drives a yellow cab, drawn at the same scale as the tank.
    const cab = this.add.image(0, 0, ride === 'taxi' ? VEHICLE_TEXTURE.taxi : 'taxi').setDisplaySize(u(128), u(128));
    const isTaxi = this.state.quest.kind === 'taxi' || ride === 'taxi';
    // Breakthrough's other vehicles (sports car, ambulance, ice-cream van, monster truck) have their own art.
    const other = this.add.image(0, 0, ride ? VEHICLE_TEXTURE[ride] : 'scooter').setDisplaySize(u(128), u(128));
    const isOther = !!ride && !['scooter', 'taxi', 'tank'].includes(ride);
    body.setVisible(!isTank && !isTaxi && !isOther && !look); tank.setVisible(isTank); cab.setVisible(isTaxi); other.setVisible(isOther);
    // Survival climbs the ladder mid-run: scooter → car → IFV → MBT.
    this.rideParts = { body, tank, cab, other }; this.rideTier = -1; this.aloft = false; this.lastBanner = null; this.trail = []; this.itemIcons = new Map();
    // Survival's helicopter, over whatever you were driving.
    const rotor = this.add.image(u(4), 0, ROTOR_TEXTURE).setDisplaySize(u(150), u(150));
    const craft = this.add.image(0, 0, COPTER_TEXTURE).setDisplaySize(u(140), u(140));
    this.copter = { box: this.add.container(0, 0, [craft, rotor]).setVisible(false), rotor, craft };
    if (this.state.quest.arsenal) this.setRide(this.state.quest.arsenal);
    // A waiting passenger's face floats over their pickup; what they say pops up over the cab.
    this.riderFace = this.add.image(0, 0, riderTexture('hurry')).setDepth(5.5).setVisible(false);
    this.bubble = this.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#222', backgroundColor: '#ffffff', padding: { x: 14, y: 8 } })
      .setOrigin(0.5, 1).setScale(0.12).setDepth(7).setVisible(false);
    // Runaway pup: the dog (only when it's close) and its woofs, both above the fog so they can be found.
    this.pupImg = this.add.image(0, 0, 'pup').setOrigin(0.5, 0.75).setDepth(5.4).setVisible(false);
    this.woofText = this.add.text(0, 0, STRINGS.woof, { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#5d3412', fontStyle: 'bold', backgroundColor: '#fff8e1', padding: { x: 14, y: 8 } })
      .setOrigin(0.5).setScale(0.14).setDepth(5.6).setVisible(false);
    this.pupLastX = 0; this.pupFlip = false;
    this.scooter = this.add.container(this.state.vehicle.pos.x, this.state.vehicle.pos.y, [body, tank, cab, other, this.copter.box]).setDepth(6).setScale(VEHICLE_SCALE);

    const cam = this.cameras.main;
    this.look = { x: 0, y: 0 };
    cam.setZoom(zoomFor(this.scale.width, this.scale.height));
    const onResize = (size: Phaser.Structs.Size) => { if (this.street) { this.street.resize(size.width, size.height); if (!this.battling) this.placeMiniMap(); if (this.done) this.street.frame(this.state, 0, 0, this.lastWorld ?? undefined); } else cam.setZoom(zoomFor(size.width, size.height)); };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    cam.setBackgroundColor('#e9e1c9');

    this.scene.launch('hud');
    this.hud = this.scene.get('hud') as HudScene;
    this.hud.mapBy = ctx.map.houses?.length ? STRINGS.overtureCredit : STRINGS.osmCredit;
    this.hud.mates = []; this.hud.wait = null;
    const raidLevel = this.state.quest.raid?.level ?? 1;
    this.hud.setStage(raidLevel > 1 ? `💥 ${STRINGS.raidLevel(raidLevel)} · ${STRINGS.hqName[hqAt(raidLevel)]}` : bt ? `🚩 ${STRINGS.btStage(bt.stage)} · ${ctx.city.name.split(' · ')[0]}` : null);
    this.applyView(loadSettings(ctx.storage).view);
    this.hud.setCam(null); this.street = null; this.making = false; this.popups3d = null; this.hud.threats = []; this.hud.marks = [];
    if (in3d(this.state.quest.kind, matchLook(mctx?.flat, loadSettings(ctx.storage))) && has3d()) this.startStreet();
    // In 3D a hit counts on what you see. With friends: for all of them alike, as the room was made.
    this.env.trueSize = mctx ? !mctx.flatRoom : this.making;
    this.others = this.match ? new PlayerSprites(this) : null;
    // The round can end from the network at any moment: note it, and finish on the next frame.
    this.match?.whenOver(e => { this.matchEnd = e; });
    this.events.once('shutdown', () => { this.match?.dispose(); this.raid?.dispose(); });
    this.events.once('shutdown', () => { this.endless?.loader.dispose(); this.endless?.tiles.destroy(); this.endless = null; this.hud.setNotice(null); });
    // Leaving mid-run keeps what you explored but doesn't count as a run (a match: you leave it, or end it if hosting).
    const toMenu = () => {
      if (this.done) return;
      if (menuNow(this.ending, this.state.quest.over) === 'results') { this.finish(); return; }
      this.done = true;
      this.match?.leave(); this.raid?.leave();
      const c = getCtx();
      c.save = { ...c.save, fog: { ...c.save.fog, [c.city.id]: revealedKeys(c.fog) }, explored: { ...c.save.explored, [c.city.id]: percentRevealed(c.fog) }, lastCity: c.breakthrough ? c.save.lastCity : c.city.id };
      writeSave(c.storage, c.save);
      this.scene.stop('hud');
      this.scene.start('menu');
    };
    const pickCam = (cam: CamId) => { if (!this.street) return; this.street.view = cam; this.hud.setCam(cam); writeSettings(getCtx().storage, withCam(loadSettings(getCtx().storage), this.battling ? 'battle' : 'drive', cam)); };
    const toggleView = () => {
      if (this.street) { pickCam(nextCam(this.street.view)); return; }
      this.applyView(this.view === 'map' ? 'follow' : 'map');
      writeSettings(getCtx().storage, { ...loadSettings(getCtx().storage), view: this.view });
    };
    this.hud.events.on('menu', toMenu);
    this.hud.events.on('view', toggleView); this.hud.events.on('cam', pickCam);
    this.events.once('shutdown', () => { this.hud.events.off('menu', toMenu); this.hud.events.off('view', toggleView); this.hud.events.off('cam', pickCam); });
  }

  /** In a battle the picture is taken from higher up, and there is a radar instead of a mini-map. */
  private get battling() { return isBattle(this.state.quest.kind); }
  private lastWorld: Worlds.World | null = null;
  /** Where houses make way in 3D: the castle, the outposts, the headquarters and what guards it. */
  private rooms(roomOf: (k: EnemyKind) => number | undefined): (Vec2 & { r: number })[] {
    const q = this.state.quest, castle = this.match ? this.match.site : q.fight?.castle;
    return [...(castle ? [{ ...castle.pos, r: castle.r * 0.8 + 3 }] : []), ...(q.enemies?.enemies ?? []).flatMap(e => { const r = roomOf(e.kind); return r ? [{ ...e.pos, r }] : []; })];
  }
  /** Makes the 3D street behind the game; the run starts when it is there. If it can't be made, the run is flat. */
  private startStreet() {
    let gone = false; this.making = true; this.hud.setNotice(STRINGS.skyLoading); this.cameras.main.setVisible(false);
    this.events.once('shutdown', () => { gone = true; this.street?.dispose(); this.street = null; this.hud.setCam(null); this.hud.setMiniMap(false); this.hud.threats = []; this.hud.marks = []; this.hud.setNotice(null); });
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.quality = new QualityGuard(firstQuality({ touch: matchMedia('(pointer: coarse)').matches, cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory }));
    Promise.all([import('../render/sky/street/streetView'), import('../render/sky/street/battleWorld'), import('../render/sky/street/machines')]).then(([{ StreetView }, worlds, { ROOM_M }]) => {
      if (gone) return;
      this.worlds = worlds;
      const { style, place, level } = place3d(this.env), v = this.state.vehicle, b = worldBounds(this.env.map), q = this.quality.now;
      const view = new StreetView(this.game.canvas.parentElement!, v.heading, 'day', style, place, level, q === 'flat' ? 'light' : q, this.battling ? { rooms: this.rooms(k => ROOM_M[k]) } : undefined);
      this.street = view; view.view = camOf(loadSettings(getCtx().storage), this.battling ? 'battle' : 'drive'); this.hud.setCam(view.view); view.calm = this.fx.reduced; view.resize(this.scale.width, this.scale.height);
      view.add(squaresOf(this.env.map, { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h })); view.grow(v.pos, true);
      this.applyView('follow'); if (this.battling) { this.hud.setMiniMap(false); this.popups3d = new Popups(this.hud, this.fx); } else { this.placeMiniMap(); this.hud.setMiniMap(true); }
      for (const l of this.labels) l.text.setVisible(false);
    }).catch((e: unknown) => { console.error(e); if (!gone) this.goFlat(); })
      .finally(() => { if (gone) return; this.making = false; this.cameras.main.setVisible(!this.street || !this.battling); this.hud.setNotice(null); });
  }
  /** The flat map, small, in its corner. */
  private placeMiniMap() {
    const { x, y, size } = this.hud.miniMap(); this.cameras.main.setViewport(x, y, size, size).setZoom(size / 190); this.scooter.setScale(VEHICLE_SCALE * 2.6);
  }
  /** 3D is too much here: on with the flat map, from where you are. */
  private goFlat() {
    if (!getMatch()) this.env.trueSize = false;
    this.street?.dispose(); this.street = null; this.hud.setCam(null); gaveUp3d(); this.hud.setMiniMap(false); this.hud.threats = []; this.hud.marks = []; this.popups3d = null; this.cameras.main.setVisible(true);
    const W = this.scale.width, H = this.scale.height; this.cameras.main.setViewport(0, 0, W, H).setZoom(zoomFor(W, H)); this.scooter.setScale(VEHICLE_SCALE);
    for (const l of this.labels) l.text.setVisible(true);
    this.applyView(loadSettings(getCtx().storage).view);
  }
  private showStreet(dt: number, realDt: number, world?: Worlds.World) {
    const st = this.street!, q = this.quality.step(realDt); if (q === 'flat') { this.goFlat(); return; }
    const v = this.state.vehicle; this.lastWorld = world ??= this.battling ? this.worlds!.worldOf(this.state, { icon: ITEM_ICON, color: ITEM_COLOR }, this.raid?.mates, !!this.raid && this.raid.self.outSec > 0) : undefined!;
    st.setQuality(q); st.grow(v.pos); st.frame(this.state, dt, realDt, world);
    if (!world) return;
    this.popups3d?.updateOver(dt, v.pos, (p, up) => st.place(p, up));
    // (Attacking a friends' castle, you are one of the monsters: they are no danger to you.)
    const foes = world.fighters[0]?.monster ? [] : world.monsters;
    this.hud.threats = threatsTo(v.pos, world.field?.enemies ?? [], foes, p => st.sees(p), !!world.castle).map(d => ({ ...d, angle: d.angle + followRotation(st.heading) }));
    this.hud.marks = marksOver(v.pos, world.field?.enemies ?? [], foes, (who, monster) => st.over(who, monster), !!world.castle);
  }

  /** Survival: the run plays on its own copy of the city, which grows as squares of map arrive. */
  private startEndless(base: MapData) {
    const world = createWorld(base);
    this.env.map = world.map;
    this.env.index = world.index;
    const loader = new ChunkLoader(world, b => fetchOverpass(b, { maxAttempts: 1 }), () => this.time.now / 1000, undefined, async (rect, ms) => (this.street ? realHouses.near(base.center, rect, ms) : []));   // (the flat map doesn't show them)
    this.endless = { world, loader, tiles: new ChunkTiles(this, world.map, mapPxPerM(base)), cells: world.loaded.size };
  }

  /** Fetch the squares you're heading for, draw the near ones, and say so while you wait at the edge. */
  private growMap(pos: Vec2, heading: number) {
    const e = this.endless!;
    e.loader.update(pos);
    for (const a of e.loader.takeApplied()) {
      e.tiles.add(a.key, a.rect, a.part);
      if (a.part.houses) this.hud.mapBy = STRINGS.overtureCredit;
      // (Houses from the exact cut, so none stands twice where squares meet; the ground from the wider one, so it has no seams.)
      this.street?.add(squaresOf({ roads: a.part.draw.roads, trees: a.part.draw.trees, houses: a.part.houses, pois: a.part.pois, areas: [...a.part.areas.filter(x => x.kind === 'building'), ...a.part.draw.areas.filter(x => x.kind !== 'building')] }, a.rect, `${a.key}:`));
    }
    const added = e.tiles.step(pos);
    if (added.length) this.labels = [...this.labels.filter(l => l.text.active), ...added];
    const status = e.loader.edgeStatus(pos, heading);
    this.hud.setNotice(status === 'loading' ? STRINGS.mapLoading : status === 'retrying' ? STRINGS.mapRetrying : null);
    if (e.world.loaded.size !== e.cells) {
      e.cells = e.world.loaded.size;
      if (this.view === 'map') { const wb = this.camBounds(); this.cameras.main.setBounds(wb.x, wb.y, wb.w, wb.h); }
    }
  }

  /** What the north-up camera may show: the city, or every square loaded so far. */
  private camBounds() {
    const e = this.endless;
    if (!e) return worldBounds(getCtx().map);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of e.world.loaded) {
      const [cx, cy] = k.split(',').map(Number), r = cellRect(e.world.grid, cx, cy);
      x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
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
      const wb = this.camBounds();
      this.camRot = 0;
      cam.setRotation(0).setBounds(wb.x, wb.y, wb.w, wb.h);
      cam.startFollow(this.scooter, false, 0.12, 0.12);
    }
    this.hud.setView(view);
  }

  update(_t: number, deltaMs: number) {
    if (this.done || !this.hud.controls || this.making) return;
    if (this.match) { this.updateMatch(this.match, deltaMs); return; }
    const s = this.state;
    const cam = this.cameras.main;
    const shooting = s.quest.kind === 'fight' || s.quest.kind === 'breakthrough' || s.quest.kind === 'survival' || s.quest.kind === 'raid';
    this.hud.controls.setActionLabel(shooting ? STRINGS.fire : 'BEEP');
    const input = this.hud.controls.read(s.vehicle.heading, this.view, this.street ? followRotation(this.street.heading) : this.camRot, shooting, deltaMs / 1000);
    if (this.guard.step(deltaMs / 1000)) this.fx.light = true;
    // Game time: slower during a freeze or slow motion (fights only ask for those).
    const dt = this.warp.step(deltaMs / 1000);
    this.fx.setRate(this.warp.rate);
    if (this.ending !== null) { this.playEnding(deltaMs / 1000, dt); return; }
    if (this.raid) { this.raid.step(dt, input, performance.now()); this.state = this.raid.state; } else this.state = stepRun(s, input, dt, this.env);
    const v = this.state.vehicle;
    this.fogLayer.revealAt(v.pos);
    if (this.endless) this.growMap(v.pos, v.heading);
    this.poseBarrels(dt);
    if (shooting) this.watchFight(dt);
    if (this.state.quest.arsenal) this.syncArsenal(this.state.quest.arsenal);
    const ab = this.state.quest.abilities;
    this.hud.controls.setAbilities(ab ? { icon: ab.uses === undefined ? STRINGS.skillIcon[ab.skill] : ab.uses > 0 ? STRINGS.special(STRINGS.skillIcon[ab.skill], ab.uses) : null, ...rechargeShare(ab) } : null);
    // Just shot: blink while you can't be hit again.
    const hitBlink = (this.state.quest.enemies?.invulnSec ?? 0) > 0 && Math.floor(this.time.now / 100) % 2 === 0;
    this.scooter.setPosition(v.pos.x, v.pos.y).setRotation(v.heading + (v.wobbleSec > 0 ? Math.sin(v.wobbleSec * 40) * 0.25 : 0)).setAlpha(this.raid && this.raid.self.outSec > 0 ? 0 : hitBlink ? 0.35 : 1);
    this.drawDynamic();
    this.playFx(dt);
    const snap = cueSnap(this.state.quest, this.state.vehicle);
    for (const c of cues(this.cueLast, snap)) sfx.play(c);
    this.cueLast = snap;
    // The beep (outside the modes where Space fires).
    const honk = input.honk;
    if (honk && !this.honked && !shooting) sfx.play('beep');
    this.honked = honk;
    this.moveCamera(deltaMs);
    if (this.street) this.showStreet(dt, deltaMs / 1000);
    // (Asked again: the street may just have been given up.)
    const st = this.street, turn = st ? followRotation(st.heading) : this.camRot;
    const screen = st ? st.me(v.pos) : worldToScreen(v.pos, cam.midPoint, this.camRot, cam.zoom, this.scale.width, this.scale.height);
    const arrows: HudArrow[] = goalArrows(this.state).map(a => ({ ...a, angle: a.angle + turn }));
    // A giant or boss out of sight (the Fortress is at the flag, which has its own arrow; so has the headquarters).
    const big = this.state.quest.enemies?.enemies.find(e => isBig(e) && !e.idle && e.kind !== 'fortress' && !isHq(e.kind));
    if (big && !this.onScreen(big.pos)) arrows.push({ angle: Math.atan2(big.pos.y - v.pos.y, big.pos.x - v.pos.x) + turn, distM: Math.hypot(big.pos.x - v.pos.x, big.pos.y - v.pos.y), role: 'boss', num: 0 });
    if (this.raid) this.showTeam(this.raid, arrows, turn);
    // (In 3D the mist is in the street itself, so the HUD's is pushed out of sight.)
    this.hud.render(this.state, screen, arrows, streetNameAt(this.env.index, v.pos), turn, st ? 1000 : cam.zoom);

    if (this.raid?.ended?.kind === 'hostLeft') { this.finish(); return; }
    if (isOver(this.state)) this.endOrFinish();
  }

  /** Teammates: their vehicles, what they've thrown up around them, arrows to those out of sight, and what we're waiting for. */
  private showTeam(r: RaidRun, arrows: HudArrow[], turn: number) {
    const v = this.state.vehicle, t = this.time.now / 1000;
    this.team!.sync(r.mates, this.camRot, t);
    for (const m of r.mates) {
      if (m.outSec > 0) continue;
      drawAbilities(this.shooterG, t, m.ab, m);
      if (m.own.stuckSec > 0) drawStuck(this.dyn, m.pos, m.own.stuckSec);
      if (!this.onScreen(m.pos)) arrows.push({ angle: Math.atan2(m.pos.y - v.pos.y, m.pos.x - v.pos.x) + turn, distM: Math.hypot(m.pos.x - v.pos.x, m.pos.y - v.pos.y), role: 'friend', num: 0, name: m.name });
    }
    this.hud.mates = r.mates;
    this.hud.wait = (r.waiting ? (r.isHost ? STRINGS.mpWaitingFriends : STRINGS.mpGetReady) : r.lost ? STRINGS.mpReconnecting : r.self.outSec > 0 ? STRINGS.mpBackIn(Math.ceil(r.self.outSec)) : null);
  }

  /** The castle falling, or the last monster of the last wave, gets a moment before the results. */
  private endOrFinish() {
    const q = this.state.quest, f = q.fight;
    // The headquarters blows up before your eyes.
    if (q.raid && q.over === 'complete') { this.ending = HQ_ENDING_SEC; return; }
    if (!f || (q.over !== 'overrun' && q.over !== 'complete')) { this.finish(); return; }
    if (q.over === 'overrun') {
      const by = [...f.monsters].sort((a, b) => Math.hypot(a.pos.x - f.castle.pos.x, a.pos.y - f.castle.pos.y) - Math.hypot(b.pos.x - f.castle.pos.x, b.pos.y - f.castle.pos.y))[0];
      this.street?.castleFalls();
      this.monsterFx.towerFalls(f.castle, by?.pos ?? f.castle.pos);
      sfx.play('boom');
    }
    this.ending = ENDING_SEC;
  }

  private playEnding(realDt: number, dt: number) {
    this.drawDynamic();
    this.updateFx(dt);
    this.moveCamera(realDt * 1000);
    if (this.street) this.showStreet(dt, realDt);
    this.ending! -= realDt;
    if (this.ending! <= 0) this.finish();
  }

  /** On screen, or nearly (things far off arrive without a show). */
  private inView(p: { x: number; y: number }) {
    if (this.street) return this.street.sees(p);
    const c = this.cameras.main;
    return Math.hypot(p.x - c.midPoint.x, p.y - c.midPoint.y) < Math.hypot(this.scale.width, this.scale.height) / 2 / c.zoom + 8;
  }

  private onScreen(p: { x: number; y: number }) {
    if (this.street) return this.street.sees(p);
    const c = this.cameras.main, W = this.scale.width, H = this.scale.height, q = worldToScreen(p, c.midPoint, this.camRot, c.zoom, W, H);
    return q.x > 0 && q.x < W && q.y > 0 && q.y < H;
  }

  /** Who arrived, was hit or burst since the last frame. Returns the kinds of monster that went. */
  private watchMonsters(monsters: readonly Monster[]) {
    const d = this.seenMonsters.step(monsters);
    for (const m of d.arrived) {
      // The King is announced wherever he is; his fall waits until you can see it.
      if (m.kind === 'king') { this.king.arrive(m.id); this.hud.showBanner(STRINGS.kingBanner); this.bannerSec = BANNER_HOLD_SEC; this.tipCut(); }
      // A Splitter's small ones come out of it, not out of a portal.
      else if (m.kind !== 'mini' && m.kind !== 'mole' && !monsters.find(x => x.id === m.id)?.back && this.inView(m.pos)) this.monsterFx.arrive(`m${m.id}`, m.kind, m.pos);
    }
    const kings = monsters.filter(m => m.kind === 'king').map(m => ({ id: m.id, pos: m.pos, onScreen: this.onScreen(m.pos) }));
    for (const id of this.king.step(kings)) this.monsterFx.arrive(`m${id}`, 'king', kings.find(k => k.id === id)!.pos);
    for (const m of d.hit) this.monsterFx.hit(`m${m.id}`);
    for (const m of d.gone) this.monsterFx.burst(m.kind, m.pos, monsterColor(m.kind, this.monsterSprites.get(m.id)?.skin ?? 0));
    this.burstAt = d.gone.map(m => m.pos);
    return d;
  }
  private humIn = 0;
  /** The game played before this one (Surprise me picks another). */
  private lastKind: QuestKind | undefined;
  private meetings = new Meetings([]);
  /** Seconds another banner is still up. */
  private bannerSec = 0;
  private burstAt: { x: number; y: number }[] = [];

  /** A solo fight: bursts and arrivals, plus damage numbers, streaks, freezes and slow motion. Before anything is drawn. */
  private watchFight(dt: number) {
    const q = this.state.quest, f = q.fight, b = q.breakthrough;
    const m = this.watchMonsters(f?.monsters ?? b?.monsters ?? q.arsenal?.monsters ?? []), s = this.seenShooters.step(q.enemies?.enemies ?? []);
    for (const e of s.arrived) if (this.inView(e.pos)) this.monsterFx.arrive(`s${e.id}`, 'shooter', e.pos);
    const total = f?.players[0].zaps ?? b?.zaps ?? q.arsenal?.kills ?? 0, kills = this.lastKills < 0 ? 0 : total - this.lastKills;
    this.lastKills = total;
    for (const [key, list] of [['m', m.hit], ['s', s.hit]] as const) for (const x of list) this.number(`${key}${x.id}`, x.pos, x.dmg);
    this.streak.tick(dt);
    if (kills > 0) {
      // Only your own kills: a monster that popped against you isn't one.
      for (const [key, list] of [['m', m.gone], ['s', s.gone]] as const) for (const x of list) if (x.dmg > 0) this.number(`${key}${x.id}`, x.pos, x.dmg);
      (this.popups3d ?? this.popups).streak(this.streak.add(kills));
      if (s.gone.length || m.gone.some(x => x.kind === 'brute')) this.warp.freeze();
    }
    // Someone new: a tip, once ever.
    this.bannerSec = Math.max(0, this.bannerSec - dt);
    if (q.arsenal?.banner) { this.bannerSec = BANNER_HOLD_SEC; this.tipCut(); }
    // (The headquarters' tip is about its dome.)
    const shown = [...(q.enemies?.enemies ?? []).filter(e => (!isHq(e.kind) || e.idle) && !(e.kind === 'driller' && e.locked)), ...(f?.monsters ?? b?.monsters ?? q.arsenal?.monsters ?? [])].filter(x => isTipKind(x.kind) && !this.meetings.met.includes(x.kind) && this.onScreen(x.pos)).map(x => x.kind);
    const tip = this.meetings.step(dt, shown, this.bannerSec > 0 || (f?.bannerSec ?? 0) > 0);
    if (tip) {
      this.hud.showTip(STRINGS.enemyTip[tip]);
      const { storage } = getCtx();
      writeSettings(storage, { ...loadSettings(storage), met: this.meetings.met });
    }
    if (q.arsenal?.fx.some(e => e.k === 'blast' && e.r >= 10)) this.warp.freeze();
    // The wave's last monster is gone (the game moves on to the next wave at once).
    if (f && m.gone.length && (f.wave !== this.lastWave || q.over === 'complete')) this.warp.slow();
    this.lastWave = f?.wave ?? 0;
  }

  private number(key: string, p: Vec2, n: number) { (this.popups3d ?? this.popups).number(key, p, n); }

  /** Another banner took a tip's place: if you hadn't had time to read it, it comes again. */
  private tipCut() {
    if (!this.meetings.cutShort()) return;
    const { storage } = getCtx();
    writeSettings(storage, { ...loadSettings(storage), met: this.meetings.met });
  }

  /** A round with friends: drive, talk to the others (MatchRun), draw everyone, and finish when it's over. */
  private updateMatch(m: MatchRun, deltaMs: number) {
    if (this.matchEnd) { this.finishMatch(m, this.matchEnd); return; }
    const dt = deltaMs / 1000, t = this.time.now / 1000;
    const attacker = m.role === 'attacker';
    const f = m.step(dt, this.hud.controls.read(this.state.vehicle.heading, this.view, this.street ? followRotation(this.street.heading) : this.camRot, !attacker, dt), performance.now());
    const v = (this.state.vehicle = f.vehicle), me = f.me;
    this.hud.controls.setActionLabel(attacker ? skillButton(me, m.look) : STRINGS.fire);
    this.fogLayer.revealAt(v.pos);
    if (f.fired) {
      this.sinceFire = 0; this.street?.fired(m.me);
      this.guns.muzzle({ x: v.pos.x + Math.cos(v.heading) * 6 * FIT, y: v.pos.y + Math.sin(v.heading) * 6 * FIT }, v.heading, me?.weapon ?? 1, true);
      sfx.play('plasma');
    }
    if (this.guard.step(dt)) this.fx.light = true;
    this.burstAt = [];
    if (f.view) this.watchMonsters(f.view.monsters);
    // Sounds and effects with friends too: monsters zapped, you hit, crashes.
    for (const p of f.view?.poofs ?? []) {
      if (p.ttl < 0.5 - 1e-6) continue;
      const g = distanceGain(Math.hypot(p.pos.x - v.pos.x, p.pos.y - v.pos.y));
      this.street?.popped(p.pos, !!p.bonk);
      if (p.bonk) { this.fx.sparks(p.pos, 0xb0bec5, 6); sfx.play('ding', g); } else { this.popAt(p.pos); sfx.play('pop', g); }
    }
    if (me && this.fightHearts >= 0 && me.hearts < this.fightHearts) { this.fx.sparks(v.pos, 0xffd180, 14); this.hud.flashHurt(); sfx.play('clank'); this.fx.shake(5, 160); this.street?.happened([{ k: 'hurt', pos: { ...v.pos } }], v.pos); }
    this.fightHearts = me?.hearts ?? -1;
    const bumped = v.wobbleSec > 0;
    if (bumped && !this.cueLast?.bumped) sfx.play('bump');
    this.cueLast = { done: new Map(), over: false, race: false, count: 0, woofTtl: -1, bumped };
    this.updateFx(dt);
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
    this.dyn.clear(); this.shooterG.clear(); this.glowG.clear();
    if (f.view) {
      drawPuddles(this.dyn, t, f.view.puddles);
      this.drawFight(this.dyn, t, f.view, me?.weapon ?? 1);
      this.drawWebs(this.shooterG, f.view.webs);
      drawSkillCues(this.dyn, t, f.view.players.map(p => (p.id === m.me ? { ...p, pos: v.pos } : p)), { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) });
      this.others?.sync(f.view.players, m.me, this.camRot, t);
    }
    this.moveCamera(deltaMs);
    if (this.street) this.showStreet(dt, dt, f.view ? this.worlds!.worldOfMatch(f.view, m.me, v) : this.beforeMatch(m));
    const hud = f.view ? matchHud(f.view, m.me) : { task: '', badge: '' };
    const waitText = m.isHost ? STRINGS.mpWaitingFriends : STRINGS.mpGetReady;
    const banner = f.waiting ? { text: waitText, alpha: 1 }
      : f.view && f.view.bannerSec > 0 ? { text: STRINGS.waveBanner(f.view.wave + 1, WAVES.length), alpha: Math.min(1, f.view.bannerSec) } : null;
    this.hud.renderMatch({
      clock: matchClock(f.view), task: hud.task, badge: hud.badge, banner, attacker, view: f.view, me: m.me,
      pos: v.pos, heading: v.heading,
    }, streetNameAt(getCtx().index, v.pos), this.street ? followRotation(this.street.heading) : this.camRot);
  }

  /** Waiting for the others: only you, in what you'll drive (or as the monster you'll be). */
  private beforeMatch(m: MatchRun): Worlds.World { const w = this.worlds!.worldOf(this.state, { icon: ITEM_ICON, color: ITEM_COLOR }); if (m.look && m.role === 'attacker') w.fighters[0].monster = m.look; return { ...w, castle: { ...m.site, gates: [] } }; }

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
      // A dash is over too fast to lead by its speed: that would push you to the screen's edge.
      if (!dashing(this.state.quest.abilities)) {
        // (A jet is so fast that its full lead would do the same.)
        const speed = Math.min(v.speed, LOOK_MOST);
        this.look.x += (Math.cos(v.heading) * speed * LOOK_AHEAD_S - this.look.x) * k;
        this.look.y += (Math.sin(v.heading) * speed * LOOK_AHEAD_S - this.look.y) * k;
      }
      cam.setFollowOffset(-this.look.x, -this.look.y);
    }
    this.keepLabelsUpright(this.camRot);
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

  /** Survival: show the tier's vehicle (fanfare up, sad note down), the banner, the SPECIAL button and the boosts. */
  private syncArsenal(a: Arsenal) {
    const up = craftOf(a) !== null, ab = this.state.quest.abilities, ride = rideTexture(a);
    if (up !== this.aloft || ride !== this.rideShown) { this.aloft = up; this.setRide(a); }
    // The Mech's dash is a jump.
    this.scooter.setScale(VEHICLE_SCALE * (!up && dashing(ab) && tierDef(a).stomps ? jumpScale(ab!.dashSec, ABILITY.dash.sec) : 1));
    if (up) {
      // About to come down: it blinks.
      const last = a.air.sec > 0 && a.air.sec < FLIGHT.blinkSec && TIERS[a.tier] !== 'gunship';
      const craft = craftOf(a) ?? 'heli', size = 140 / PX_PER_UNIT;
      if (this.copter.craft.texture.key !== CRAFT_TEXTURE[craft]) this.copter.craft.setTexture(CRAFT_TEXTURE[craft]).setDisplaySize(size, size);
      this.copter.rotor.setVisible(craft === 'heli').setRotation(this.time.now * 0.03);
      // A dash is a barrel roll.
      this.copter.box.setScale(1, dashing(ab) && craft !== 'heli' ? Math.cos((1 - ab!.dashSec / ABILITY.dash.sec) * Math.PI * 2) : 1);
      this.copter.box.setAlpha(last && Math.floor(a.air.sec * 6) % 2 ? 0.45 : 1);
    }
    if (a.tier !== this.rideTier) {
      if (this.rideTier >= 0) {
        const up = a.tier > this.rideTier, at = this.state.vehicle.pos;
        sfx.play(up ? 'fanfare' : 'sad');
        this.fx.shockwave(at, 12, up ? 0xffd54f : 0xff5252, 2); this.fx.sparks(at, up ? 0xffd54f : 0xff8a80, 16);
        this.street?.changed(up);
        if (up) this.rideFx.upgrade(at); else this.rideFx.lost(at);
      }
      this.setRide(a);
    }
    if (a.banner && a.banner !== this.lastBanner) this.hud.showBanner(a.banner.text);
    this.lastBanner = a.banner;
    // The loaded special, or the other kind if it's empty; dimmed when there's none of either.
    const kind = loadedSpecial(a);
    this.hud.controls.setSpecial(STRINGS.special(STRINGS.specialIcon[kind], a[kind]), a[kind] > 0);
    this.hud.setBoosts((['armour', 'speed', 'rapid'] as const).filter(k => a.boosts[k] > 0).map(k => ({ icon: ITEM_ICON[k], sec: a.boosts[k] })).concat(a.air.sec > 0 && TIERS[a.tier] !== 'gunship' ? [{ icon: ITEM_ICON[a.air.craft === 'heli' ? 'fly' : a.air.craft], sec: a.air.sec }] : [], a.power ? [{ icon: ITEM_ICON[a.power.kind], sec: a.power.sec }] : []));
  }

  /** The decoy: a see-through copy of what you're driving, flickering in its last second. */
  private syncDecoy(d: Decoy | null, t: number) {
    if (this.decoyImg && this.decoyImg.of !== d) { this.decoyImg.img.destroy(); this.decoyImg = null; }
    if (!d) return;
    if (!this.decoyImg) {
      const q = this.state.quest, ride = q.breakthrough?.vehicle, size = 128 / PX_PER_UNIT;
      const texture = q.arsenal && craftOf(q.arsenal) ? CRAFT_TEXTURE[craftOf(q.arsenal)!] : q.arsenal ? rideTexture(q.arsenal) ?? VEHICLE_TEXTURE.scooter : ride ? VEHICLE_TEXTURE[ride] : 'scooter';
      const parts = q.fight || ride === 'tank' || (!!q.arsenal && !rideTexture(q.arsenal) && !craftOf(q.arsenal)) ? tankParts(this).parts : [this.add.image(0, 0, texture).setDisplaySize(size, size)];
      this.decoyImg = { of: d, img: this.add.container(d.pos.x, d.pos.y, parts).setScale(VEHICLE_SCALE).setRotation(d.heading).setDepth(5.2) };
    }
    this.decoyImg.img.setAlpha(d.leftSec < 1 && Math.floor(t * 10) % 2 ? 0.2 : 0.65);
  }

  /** Survival: the visible art for a tier (scooter, the sports car, the IFV, the tank). */
  private rideShown: string | null = null;
  private setRide(a: Arsenal) {
    const p = this.rideParts;
    if (!p) return;
    const up = this.aloft, ride = rideTexture(a), scooter = ride === VEHICLE_TEXTURE.scooter;
    this.copter.box.setVisible(up);
    p.body.setVisible(!up && scooter); p.tank.setVisible(!up && !ride); p.cab.setVisible(false);
    p.other.setVisible(!up && !!ride && !scooter);
    if (ride && !scooter) p.other.setTexture(ride);
    this.rideTier = a.tier; this.rideShown = ride;
  }

  /** One barrel per goo blob at the current blaster level; they kick back each time the tank fires. */
  private poseBarrels(dt: number) {
    const f = this.state.quest.fight, b = this.state.quest.breakthrough, ar = this.state.quest.arsenal;
    if (!f && !b && !ar) return;
    const cooldown = f ? f.players[0].cooldownSec : b ? b.fireCd : ar!.fireCd;
    if (cooldown > this.lastCooldown + 1e-6) {
      this.sinceFire = 0;   // the cooldown just restarted: a shot
      // Monster mayhem's tank (Breakthrough says so itself): muzzle flash and the plasma sound.
      if (f) { this.street?.fired(); const v = this.state.vehicle; this.guns.muzzle({ x: v.pos.x + Math.cos(v.heading) * 6 * FIT, y: v.pos.y + Math.sin(v.heading) * 6 * FIT }, v.heading, f.players[0].weapon, true); sfx.play('plasma'); }
    }
    this.lastCooldown = cooldown;
    this.sinceFire += dt;
    poseBarrels(this.barrels, b ? b.weapon : ar ? ar.gun : this.state.quest.counters.weapon ?? 1, recoilAt(this.sinceFire));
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
    this.glowG.clear();
    if (s.quest.enemies) this.drawEnemies(this.shooterG, t, s.quest.enemies, s.vehicle.pos, this.game.loop.delta / 1000);
    const f = this.state.quest.fight;
    if (f) {
      this.drawFight(g, t, f, this.state.quest.counters.weapon ?? 1);
      this.drawWebs(this.shooterG, f.webs);   // like every enemy shot: above the smoke and fire
      // Solo: a webbed tank is wrapped up until it wears off.
      const me = f.players[0];
      if (me?.stuckSec > 0) drawStuck(g, this.state.vehicle.pos, me.stuckSec);
    }
    if (s.quest.breakthrough) this.drawBreakthrough(g, t, s.quest.breakthrough);
    if (s.quest.arsenal?.air.up) { const p = s.vehicle.pos; disc(g.fillStyle(0x000000, 0.25), p.x - this.fx.up.x * 6, p.y - this.fx.up.y * 6, 5.5 * FIT); }
    if (s.quest.arsenal) { this.syncMonsterSprites(s.quest.arsenal.monsters, t); this.drawArsenal(g, t, s.quest.arsenal); }
    const street = s.quest.breakthrough ?? s.quest.arsenal, monsters = f?.monsters ?? street?.monsters;
    if (monsters) drawMonsterTricks(this.shooterG, t, monsters, this.fx.up);
    if (street) {
      this.drawWebs(this.shooterG, street.webs);
      if (street.stuckSec > 0) drawStuck(g, s.vehicle.pos, street.stuckSec);
    }
    if (s.quest.abilities) {
      drawAbilities(this.shooterG, t, s.quest.abilities, s.vehicle);
      this.syncDecoy(s.quest.abilities.decoy, t);
    }
    this.drawTaxi(t);
    this.drawPup(t);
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
        const skin = this.match ? 0 : skinOf(m), key = monsterTexture(m.kind, skin);
        sp = { skin, scale: this.match || m.kind === 'king' ? 1 : lookOf(m.id).scale, img: this.add.image(m.pos.x, m.pos.y, this.textures.exists(key) ? key : monsterTexture(m.kind)).setDepth(4.2).setOrigin(0.5, 0.62), lastX: m.pos.x, lastY: m.pos.y, lastHp: m.hp, flash: 0, flip: false };
        this.monsterSprites.set(m.id, sp);
      }
      // Face the way it is walking (as seen on screen).
      const dx = (m.pos.x - sp.lastX) * Math.cos(this.camRot) - (m.pos.y - sp.lastY) * Math.sin(this.camRot);
      if (Math.abs(dx) > 0.01) sp.flip = dx < 0;
      sp.lastX = m.pos.x; sp.lastY = m.pos.y;
      if (m.hp < sp.lastHp) sp.flash = this.hitFlashSec();
      sp.lastHp = m.hp;
      sp.flash = Math.max(0, sp.flash - dt);
      // A frog in the air is drawn bigger (closer to the camera), lifted off its shadow.
      const pose = monsterPose(m.kind, t, m.id * 1.7), D = 11 * MONSTERS[m.kind].size * sp.scale / 256 * (m.hop ? AIR_SCALE : 1);
      if (m.hop) pose.dy += 3;
      if (m.wings) { pose.dy += 3; disc(this.dyn.fillStyle(0x000000, 0.2), m.pos.x, m.pos.y, 2.6 * MONSTERS[m.kind].size, 0.7); }
      const extra = this.monsterFx.pose(`m${m.id}`);
      pose.dy += extra.lift; pose.sx *= extra.sx; pose.sy *= extra.sy; pose.alpha *= this.king.waiting(m.id) ? 0 : extra.alpha;
      const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
      sp.img.setPosition(m.pos.x + up.x * pose.dy, m.pos.y + up.y * pose.dy)
        .setScale(D * pose.sx * (sp.flip ? -1 : 1), D * pose.sy)
        .setRotation(-this.camRot + pose.rot).setAlpha(pose.alpha);
      // Frozen (an EMP, or the ice-cream van's shots): a cold tint.
      const under = m.kind === 'mole' && m.dig?.state !== 'up';
      if (under) sp.img.setAlpha(0);
      if (m.golden && !under) {
        const p = m.pos, r = 5.4 * MONSTERS[m.kind].size;
        // Rays turning behind it, so it stands out on any map.
        this.dyn.fillStyle(0xff9800, 0.75);
        for (let i = 0; i < 8; i++) { const a = t * 0.9 + (i * Math.PI) / 4, far = r * 1.75; this.dyn.fillTriangle(p.x + Math.cos(a) * far, p.y + Math.sin(a) * far, p.x + Math.cos(a + 0.24) * r * 0.6, p.y + Math.sin(a + 0.24) * r * 0.6, p.x + Math.cos(a - 0.24) * r * 0.6, p.y + Math.sin(a - 0.24) * r * 0.6); }
        disc(this.dyn.fillStyle(0xffeb3b, 0.55 + 0.15 * Math.sin(t * 5)), p.x, p.y, r);
        if (Math.random() < dt * 5) this.fx.sparks({ x: p.x + (Math.random() - 0.5) * r * 1.6, y: p.y + (Math.random() - 0.5) * r * 1.6 }, 0xffe082, 2);
      }
      const cold = (m.stunSec ?? 0) > 0 || ((m as Partial<BMonster>).frozenSec ?? 0) > 0;
      if (sp.flash > 0) sp.img.setTintFill(0xffffff); else if (cold) sp.img.setTint(0x9be7ff); else sp.img.clearTint();
      if (cold) this.dyn.fillStyle(0xb3e5fc, 0.35).fillCircle(m.pos.x, m.pos.y, 5 * MONSTERS[m.kind].size).lineStyle(0.6, 0x81d4fa, 0.95).strokeCircle(m.pos.x, m.pos.y, 5 * MONSTERS[m.kind].size);
    }
    for (const [id, sp] of this.monsterSprites) if (!live.has(id)) { sp.img.destroy(); this.monsterSprites.delete(id); }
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
    this.drawShotsAndPoofs(g, b.shots, b.poofs, b.weapon);
  }

  /**
   * Road shooters as war machines (sprites), their warnings (on `g`, under the machines, always visible) and their
   * shots (glowing, on the additive layer above).
   */
  private drawEnemies(g: Phaser.GameObjects.Graphics, t: number, f: EnemyField, me: { x: number; y: number }, dt: number) {
    const up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) }, glow = this.glowG;
    // Mortar shells: a red targeting reticle where it lands, its inner ring closing as the shell comes down.
    for (const m of f.melons) {
      const k = 1 - m.leftSec / MELON_SEC, pulse = 0.5 + 0.5 * Math.sin(t * 14), { x, y } = m.to;
      g.fillStyle(0xff1744, 0.1 + 0.25 * k).fillCircle(x, y, MELON_R);
      g.lineStyle(0.5, 0xff1744, 0.7 + 0.3 * pulse).strokeCircle(x, y, MELON_R);
      g.lineStyle(0.35, 0xff5252, 0.9).strokeCircle(x, y, Math.max(0.4, MELON_R * (1 - k)));
      for (let i = 0; i < 4; i++) {
        const a = t * 1.5 + (i * Math.PI) / 2, c = Math.cos(a), sn = Math.sin(a);
        g.lineStyle(0.35, 0xff1744, 1).lineBetween(x + c * (MELON_R + 0.4), y + sn * (MELON_R + 0.4), x + c * (MELON_R + 1.6), y + sn * (MELON_R + 1.6));
      }
    }
    for (const e of f.enemies) {
      // Railgun: a red laser sight that thickens and locks.
      if (e.aim) {
        const locked = e.aim.leftSec <= AIM_LOCK_SEC, a = e.aim.dir, ex = e.pos.x + Math.cos(a) * 80, ey = e.pos.y + Math.sin(a) * 80;
        // A solid line under the glow, or it would vanish over a white-hot blast.
        g.lineStyle(locked ? 0.6 : 0.35, 0xd50000, locked ? 0.9 : 0.55).lineBetween(e.pos.x, e.pos.y, ex, ey);
        glow.lineStyle(locked ? 1.2 : 0.6, 0xff1744, locked ? 0.45 : 0.2).lineBetween(e.pos.x, e.pos.y, ex, ey);
        glow.lineStyle(locked ? 0.4 : 0.2, 0xff8a80, locked ? 1 : 0.6 + 0.3 * Math.sin(t * 20)).lineBetween(e.pos.x, e.pos.y, ex, ey);
      }
      if (e.zap) {
        const z = e.zap;
        if (z.warnSec > 0) {
          // The danger band, with sparks crawling along it as the pylon charges.
          g.lineStyle(ZAP_HALF_W * 2, 0xffeb3b, 0.18 + 0.15 * Math.sin(t * 18)).lineBetween(z.a.x, z.a.y, z.b.x, z.b.y);
          g.lineStyle(0.2, 0xffc107, 0.9).lineBetween(z.a.x, z.a.y, z.b.x, z.b.y);
          this.lightning(glow, z.a, z.b, 0.5, 0xb388ff, 0.35 + 0.3 * Math.random(), 0.35);
        } else {
          glow.lineStyle(ZAP_HALF_W * 2, 0x7c4dff, 0.3).lineBetween(z.a.x, z.a.y, z.b.x, z.b.y);
          this.lightning(glow, z.a, z.b, 1.4, 0x40c4ff, 0.9, 0.9);
          this.lightning(glow, z.a, z.b, 1.0, 0xffffff, 1, 0.35);
        }
      }
      // Breakthrough: shooters can be destroyed (pips = hits left) and frozen by the ice-cream van.
      if ((e.frozenSec ?? 0) > 0) g.lineStyle(0.6, 0x81d4fa, 0.9).strokeCircle(e.pos.x, e.pos.y, machineSize(e) * 0.55);
      if (e.hp !== undefined && e.maxHp === undefined && !e.boss) {
        const side = { x: Math.cos(this.camRot), y: -Math.sin(this.camRot) }, lift = SHOOTER_SIZE_M * 0.62;
        for (let i = 0; i < e.hp; i++) {
          const o = (i - (Math.ceil(e.hp) - 1) / 2) * 1.6, px = e.pos.x + up.x * lift + side.x * o, py = e.pos.y + up.y * lift + side.y * o;
          disc(disc(g.fillStyle(0x7f0000, 1), px, py, 0.75).fillStyle(0xff5252, 1), px, py, 0.48);
        }
      }
    }
    this.syncShooters(f, me, t, dt);
    drawNewEnemies(g, t, f, up, !!this.state.quest.arsenal?.air.up);
    drawBigWarnings(g, glow, t, f, up);
    for (const r of f.rockets) if (Math.random() < dt * 30) this.fx.smokeAt({ x: r.pos.x - Math.cos(r.dir) * 4, y: r.pos.y - Math.sin(r.dir) * 4 });
    // Shots in flight: orange tracers, cyan plasma orbs, white-blue rail slugs.
    for (const b of f.bullets) {
      const { x, y } = b.pos, sp = Math.hypot(b.vel.x, b.vel.y) || 1, dx = b.vel.x / sp, dy = b.vel.y / sp;
      // A solid dark body under the glow, so it still shows over a white-hot blast.
      if (b.kind === 'snipe') g.lineStyle(1.1, 0x01579b, 0.9).lineBetween(x, y, x - dx * 8, y - dy * 8);
      else if (b.kind === 'bolt') { g.lineStyle(1.2, 0xbf360c, 0.9).lineBetween(x, y, x - dx * 3.2, y - dy * 3.2); disc(g.fillStyle(0xbf360c, 1), x, y, 1); }
      else disc(g.fillStyle(0x006064, 1), x, y, 0.95);
      if (b.kind === 'snipe') {
        glow.lineStyle(1.1, 0x40c4ff, 0.5).lineBetween(x, y, x - dx * 9, y - dy * 9);
        glow.lineStyle(0.4, 0xffffff, 1).lineBetween(x, y, x - dx * 7, y - dy * 7);
      } else if (b.kind === 'bolt') {
        disc(glow.fillStyle(0xff6d00, 0.35), x, y, 1.6);
        glow.lineStyle(0.9, 0xff9100, 0.8).lineBetween(x, y, x - dx * 3.5, y - dy * 3.5);
        glow.lineStyle(0.35, 0xfff3e0, 1).lineBetween(x, y, x - dx * 2.2, y - dy * 2.2);
      } else if (b.look) {
        // A boss's own: slime, sparks or fire.
        const c = b.look === 'slime' ? 0x76ff03 : b.look === 'spark' ? 0xe040fb : 0xff6d00;
        disc(g.fillStyle(b.look === 'slime' ? 0x33691e : b.look === 'spark' ? 0x4a148c : 0xbf360c, 1), x, y, 1.25); disc(g.fillStyle(c, 1), x, y, 0.85); disc(glow.fillStyle(c, 0.35), x, y, 1.9); disc(glow.fillStyle(0xffffff, 0.9), x, y, 0.4);
      } else {
        disc(glow.fillStyle(0x00e5ff, 0.3), x, y, 1.3);
        disc(glow.fillStyle(0xe0ffff, 1), x, y, 0.5);
      }
    }
    // Shells in the air: a shadow on the ground, the shell high above on its arc, trailing smoke.
    for (const m of f.melons) {
      const k = 1 - m.leftSec / MELON_SEC, gx = m.from.x + (m.to.x - m.from.x) * k, gy = m.from.y + (m.to.y - m.from.y) * k, h = 14 * 4 * k * (1 - k);
      g.fillStyle(0x000000, 0.15 + 0.2 * k).fillCircle(gx, gy, 0.8 + 0.8 * k);
      const mx = gx + up.x * h, my = gy + up.y * h;
      if (Math.random() < dt * 14) this.fx.smokeAt({ x: mx, y: my });
      g.fillStyle(0x4e5b31, 1).lineStyle(0.3, 0x1d2410, 1).fillCircle(mx, my, 1).strokeCircle(mx, my, 1);
      glow.fillStyle(0xff9100, 0.5 + 0.3 * Math.sin(t * 30)).fillCircle(mx - up.x * 0.9, my - up.y * 0.9, 0.6);
    }
  }

  /** A jagged electric arc from a to b, redrawn every frame so it crackles. */
  private lightning(g: Phaser.GameObjects.Graphics, a: { x: number; y: number }, b: { x: number; y: number }, jitter: number, color: number, alpha: number, width: number) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, n = Math.max(4, Math.round(L / 2.5));
    const pts = [a];
    for (let i = 1; i < n; i++) { const k = i / n, o = (Math.random() - 0.5) * 2 * jitter; pts.push({ x: a.x + dx * k + nx * o, y: a.y + dy * k + ny * o }); }
    pts.push(b);
    g.lineStyle(width, color, alpha).strokePoints(pts, false);
  }

  /** One base (and gun) sprite per shooter: guns turn to aim and kick back on firing; hit ones flash and smoke. */
  private syncShooters(f: EnemyField, me: { x: number; y: number }, t: number, dt: number) {
    const live = new Set<number>();
    for (const e of f.enemies) {
      const D = machineSize(e);
      live.add(e.id);
      let sp = this.shooterSprites.get(e.id);
      if (!sp) {
        const paint = lookOf(e.id).skin, skin = !e.boss && SOLO_FIGHTS.includes(this.state.quest.kind) && this.textures.exists(shooterTexture(e.kind, 'base', paint)) ? paint : 0;
        const base = this.add.image(e.pos.x, e.pos.y, shooterTexture(e.kind, 'base', skin)).setDepth(flies(e) || e.kind === 'walker' || e.kind === 'carrier' ? 5.4 : 5.3).setDisplaySize(D, D);
        const gun = SHOOTER_ART[e.kind].gun ? this.add.image(e.pos.x, e.pos.y, shooterTexture(e.kind, 'gun', skin)).setDepth(flies(e) ? 5.41 : 5.31).setOrigin(e.kind === 'helicopter' ? 0.5 : 16 / 128, 0.5).setDisplaySize(D, D / 4) : null;
        const yard = SHOOTER_ART[e.kind].yard && !tookOff(e) ? this.add.image(e.pos.x, e.pos.y, shooterTexture(e.kind, 'yard')).setDepth(5.29).setDisplaySize(YARD_M, YARD_M) : null;
        sp = { base, gun, yard, kick: 0, flash: 0, lastHp: e.hp ?? 0, maxHp: e.hp ?? 0, smoke: 0 };
        this.shooterSprites.set(e.id, sp);
      }
      if ((e.hp ?? 0) < sp.lastHp) { sp.flash = this.hitFlashSec(); }
      sp.lastHp = e.hp ?? 0;
      sp.flash = Math.max(0, sp.flash - dt);
      sp.kick = Math.max(0, sp.kick - dt * 6);
      const shake = sp.flash > 0 ? (Math.random() - 0.5) * 0.8 : 0;
      // Guns follow what they're shooting at: you, or the decoy if it's in range.
      const decoy = this.state.quest.abilities?.decoy, at = decoy && Math.hypot(decoy.pos.x - e.pos.x, decoy.pos.y - e.pos.y) <= ENEMY[e.kind].rangeM ? decoy.pos : me;
      const face = Math.atan2(at.y - e.pos.y, at.x - e.pos.x);
      const aim = e.kind === 'sniper' && e.aim ? e.aim.dir : e.kind === 'helicopter' ? ((e.frozenSec ?? 0) > 0 ? e.id : t * 27) : e.kind === 'spinner' ? t * 3 + e.phase : face;
      const hover = e.kind === 'spinner' ? 1 + 0.04 * Math.sin(t * 5 + e.id) : 1;
      const drop = this.monsterFx.pose(`s${e.id}`), ox = this.fx.up.x * drop.lift, oy = this.fx.up.y * drop.lift;
      sp.base.setPosition(e.pos.x + shake + ox, e.pos.y + oy).setAlpha(drop.alpha).setDisplaySize(D * hover, D * hover)
        .setRotation(e.kind === 'spinner' ? t * 0.6 : e.kind === 'airship' || e.kind === 'walker' || e.kind === 'mothership' || e.kind === 'driller' || e.kind === 'carrier' ? e.boss?.heading ?? 0 : e.kind === 'helicopter' ? e.heli?.heading ?? face : e.kind === 'rammer' || e.kind === 'minelayer' ? smoothAngle(sp.base.rotation, e.ram?.dir ?? e.lay?.dir ?? 0, dt * 14) : FIXED_BASE.has(e.kind) ? 0 : face);
      if (e.kind === 'driller') sp.base.setAlpha(e.locked ? 0 : drop.alpha);
      if (e.boss) this.lastBossRot = sp.base.rotation;
      const frozen = (e.frozenSec ?? 0) > 0;
      // A charging pylon glows.
      const charging = e.kind === 'zapper' && e.zap && e.zap.warnSec > 0;
      if (sp.flash > 0) sp.base.setTintFill(0xffffff); else if (frozen) sp.base.setTint(0x9be7ff); else if (e.idle && !e.locked) sp.base.setTint(0xa9a9a9); else if (charging && Math.floor(t * 12) % 2 === 0) sp.base.setTint(0xe1bee7); else sp.base.clearTint();
      if (sp.gun) {
        const back = sp.kick * 1.2;
        sp.gun.setPosition(e.pos.x - Math.cos(aim) * back + shake + ox, e.pos.y - Math.sin(aim) * back + oy).setAlpha(drop.alpha).setRotation(aim);
        if (sp.flash > 0) sp.gun.setTintFill(0xffffff); else if (frozen) sp.gun.setTint(0x9be7ff); else sp.gun.clearTint();
      }
      // The Airship's shadow, and a boss on its last legs burning.
      if (e.kind === 'walker') drawLegs(this.dyn, e.pos, e.boss?.heading ?? 0, e.boss?.stride ?? 0);
      if (e.kind === 'mothership' || tookOff(e)) disc(this.dyn.fillStyle(0x000000, 0.22), e.pos.x - this.fx.up.x * 6, e.pos.y - this.fx.up.y * 6, 12);
      if (e.kind === 'airship') this.dyn.fillStyle(0x000000, 0.22).fillEllipse(e.pos.x - this.fx.up.x * 5, e.pos.y - this.fx.up.y * 5, 26, 14);
      if (e.kind === 'rammer' && this.state.quest.arsenal?.air.up) disc(this.dyn.fillStyle(0x000000, 0.22), e.pos.x - this.fx.up.x * 5, e.pos.y - this.fx.up.y * 5, 5);
      if (e.kind === 'helicopter') disc(this.dyn.fillStyle(0x000000, 0.22), e.pos.x - this.fx.up.x * 5, e.pos.y - this.fx.up.y * 5, 5);
      if (e.boss && e.boss.phase > 1) { this.blasts.flicker(e.pos, dt, e.boss.phase === 3 ? 3 : 1); if (Math.random() < dt * (e.boss.phase === 3 ? 14 : 5)) this.fx.smokeAt({ x: e.pos.x + (Math.random() - 0.5) * 12, y: e.pos.y + (Math.random() - 0.5) * 8 }); }
      // Down to its last hit: smoking and sparking.
      if (sp.maxHp > 1 && e.hp === 1 && (sp.smoke -= dt) <= 0) { sp.smoke = 0.12; this.fx.smokeAt(e.pos); }
      if (sp.maxHp > 1 && e.hp === 1) this.blasts.flicker(e.pos, dt, 1);
    }
    for (const [id, sp] of this.shooterSprites) if (!live.has(id)) { sp.base.destroy(); sp.gun?.destroy(); sp.yard?.destroy(); this.shooterSprites.delete(id); }
  }

  /** How far a shooter's gun reaches from its centre, as a share of its size (for the muzzle flash). */
  private static readonly MUZZLE: Record<EnemyKind, number> = { turret: 0.8, catapult: 0.6, spinner: 0.82, sniper: 0.85, zapper: 0, rammer: 0, rocketTruck: 0.6, shieldTower: 0, helicopter: 0, minelayer: 0, outpost: 0.4, hq: 0, fortress: 0, airship: 0, hive: 0, silo: 0, carrier: 0, walker: 0, mothership: 0, driller: 0, eggSac: 0, siloHatch: 0 };

  /** Turn what happened this frame into effects and sounds; then forget it. */
  private playFx(dt: number) {
    const q = this.state.quest, me = this.state.vehicle.pos;
    const list = [...(q.enemies?.fx ?? []), ...(q.breakthrough?.fx ?? []), ...(q.arsenal?.fx ?? []), ...(q.abilities?.fx ?? [])];
    this.street?.happened(list, me);
    if (q.enemies) q.enemies.fx.length = 0;
    if (q.breakthrough) q.breakthrough.fx.length = 0;
    if (q.arsenal) q.arsenal.fx.length = 0;
    if (q.abilities) q.abilities.fx.length = 0;
    const near = (p: { x: number; y: number }) => distanceGain(Math.hypot(p.x - me.x, p.y - me.y));
    const blocked = list.some(e => e.k === 'block');
    // Poofs that a pickup or a big boom already shows and sounds don't also pop.
    this.pickedAt = list.flatMap(e => (e.k === 'boom' ? [e.pos] : []));
    this.pickedAt.push(...list.flatMap(e => (e.k === 'bugBlast' ? [e.pos] : [])));
    for (const e of list) {
      switch (e.k) {
        case 'fire': {
          const sp = [...this.shooterSprites.entries()].find(([id]) => q.enemies?.enemies.find(x => x.id === id && x.pos.x === e.pos.x && x.pos.y === e.pos.y));
          if (sp) sp[1].kick = 1;
          const reach = RunScene.MUZZLE[e.kind] * SHOOTER_SIZE_M, tip = { x: e.pos.x + Math.cos(e.dir) * reach, y: e.pos.y + Math.sin(e.dir) * reach };
          if (e.kind === 'turret') { this.fx.muzzle(tip, e.dir, 0xffab40); sfx.play('turret', near(e.pos)); }
          if (e.kind === 'catapult' || e.kind === 'outpost' || e.kind === 'siloHatch') { this.fx.muzzle(tip, e.dir, 0xffe082); this.fx.smokeAt(tip); this.fx.smokeAt(tip); sfx.play('mortar', near(e.pos)); sfx.play('whistle', near(e.pos)); }
          if (e.kind === 'spinner') { this.fx.shockwave(e.pos, 6, 0x18ffff, 0.8); sfx.play('pew', near(e.pos)); }
          // A Helicopter's fire: `pos` is where it hits the ground.
          if (e.kind === 'helicopter') { this.fx.sparks(e.pos, 0xffab40, 7); this.fx.smokeAt(e.pos); sfx.play('turret', near(e.pos) * 0.7); }
          if (e.kind === 'sniper') { this.fx.muzzle(tip, e.dir, 0x80d8ff); sfx.play('rail', near(e.pos)); }
          break;
        }
        case 'land': {
          this.blasts.small(e.pos); this.fx.scorch(e.pos, 9);
          sfx.play('blast', near(e.pos));
          if (Math.hypot(e.pos.x - me.x, e.pos.y - me.y) < 12) this.fx.shake(7, 200);
          break;
        }
        case 'zap': this.fx.sparks(e.b, 0x80d8ff, 10); sfx.play('zap', near(e.a)); break;
        case 'hurt':
          if (blocked) break;
          this.fx.sparks(e.pos, 0xffd180, 14); this.hud.flashHurt(); sfx.play('clank'); this.fx.shake(5, 160);
          break;
        case 'block': this.fx.shockwave(e.pos, 9, 0x40c4ff, 1.6); this.fx.sparks(e.pos, 0x80d8ff, 10); sfx.play('shield'); break;
        case 'shoot': this.guns.muzzle({ x: e.pos.x + Math.cos(e.dir) * MUZZLE_AHEAD_M, y: e.pos.y + Math.sin(e.dir) * MUZZLE_AHEAD_M }, e.dir, q.breakthrough?.weapon ?? q.arsenal?.gun ?? 1, q.breakthrough?.vehicle === 'tank' || (q.arsenal?.tier ?? 0) >= 2); sfx.play('plasma'); break;
        case 'beam': this.fx.sparks(e.pos, 0xff80ab, 3); sfx.play('laser', near(e.pos)); break;
        case 'arc': pushCapped(this.arcs, { pts: e.pts, age: 0 }, 12); if (e.hit) this.fx.sparks(e.pts[e.pts.length - 1], 0x80d8ff, 5); sfx.play('tesla', near(e.pos) * (e.hit ? 1 : 0.4)); break;
        case 'droneShot': sfx.play('pew', near(e.pos) * 0.5); break;
        case 'stomp': this.fx.shockwave(e.pos, STOMP.r, 0xffb300, 2.6); for (let i = 0; i < 4; i++) this.fx.smokeAt(e.pos); sfx.play('slam', near(e.pos) * 0.8); if (near(e.pos) === 1) this.fx.shake(7, 220); break;
        case 'lift': this.fx.shockwave(e.pos, 8, 0x76ff03, 1.6); sfx.play('decoy', near(e.pos)); break;
        case 'holeOpen': this.fx.shockwave(e.pos, 18, 0x7c4dff, 2.4); sfx.play('hole', near(e.pos)); this.fx.shake(4, 900); break;
        case 'splash': this.guns.splash(e.pos, e.dir); break;
        case 'boom': this.blasts.medium(e.pos); this.blasts.burn(e.pos); this.fx.scorch(e.pos, 13); sfx.play('boom', near(e.pos)); this.fx.shake(10, 260); break;
        case 'ding': this.fx.sparks(e.pos, 0xb2ff59, 6); sfx.play('ding', near(e.pos)); break;
        case 'pickup': this.pickedAt.push(e.pos); sfx.play('pickup'); break;
        case 'pop': break;   // the poof below shows and sounds it
        case 'blast':
          if (e.r >= 10) this.blasts.huge(e.pos, e.r); else this.blasts.small(e.pos);
          this.fx.scorch(e.pos, e.r * 1.5);
          sfx.play('boom', near(e.pos)); this.fx.shake(e.r >= 10 ? 12 : 8, 280);
          break;
        case 'launch': this.fx.muzzle(e.pos, e.dir, 0xffab40); this.fx.smokeAt(e.pos); sfx.play('launch'); break;
        case 'bigIn':
          this.hud.showBanner(isBoss(e.kind) ? STRINGS.bossName[e.kind] : STRINGS.giantName(e.kind)); this.bannerSec = BANNER_HOLD_SEC; this.tipCut();
          sfx.play('slam', 0.8); this.fx.shake(8, 350);
          break;
        case 'bossPhase':
          this.blasts.medium(e.pos); this.fx.shockwave(e.pos, 30, 0xff9100, 3); sfx.play('boom', near(e.pos)); this.fx.shake(10, 300); this.warp.freeze();
          break;
        case 'domeDown':
          this.fx.shockwave(e.pos, 46, BLUE_FLASH, 4); this.fx.sparks(e.pos, 0x80d8ff, 24); sfx.play('slam', 0.9); this.fx.shake(10, 500); this.warp.slow();
          break;
        case 'bigDown': this.bigFalls(e.kind, e.pos, e.boss); break;
        case 'rev': this.fx.smokeAt(e.pos); this.fx.smokeAt(e.pos); sfx.play('rev', near(e.pos)); break;
        case 'spit': this.fx.sparks(e.pos, 0xaeea00, 18); this.fx.shockwave(e.pos, 12, 0x76ff03, 1.2); sfx.play('pew', near(e.pos)); break;
        case 'crunch': this.fx.sparks(e.pos, 0xffd180, 16); this.fx.smokeAt(e.pos); this.fx.shockwave(e.pos, 7, 0xd7ccc8, 1.4); sfx.play('bump', near(e.pos)); if (near(e.pos) === 1) this.fx.shake(6, 180); break;
        case 'rocket': {
          const truck = q.enemies?.enemies.find(x => x.kind === 'rocketTruck' && Math.hypot(x.pos.x - e.pos.x, x.pos.y - e.pos.y) < SHOOTER_SIZE_M), sp = truck && this.shooterSprites.get(truck.id);
          if (sp) sp.kick = 1;
          this.fx.muzzle(e.pos, e.dir, 0xffab40); this.fx.smokeAt(e.pos); this.fx.smokeAt(e.pos); sfx.play('hiss', near(e.pos));
          break;
        }
        case 'rocketDown': this.blasts.small(e.pos); sfx.play('blast', near(e.pos) * 0.7); break;
        case 'takeOff':
          // (The Gunship has its own banner.)
          if ((q.arsenal?.air.sec ?? 0) > 0) { this.hud.showBanner(STRINGS.flying[q.arsenal!.air.craft], 1400, 0.7); this.bannerSec = BANNER_HOLD_SEC; this.tipCut(); }
          for (let i = 0; i < 5; i++) this.fx.smokeAt(e.pos); this.fx.shockwave(e.pos, 14, 0xffffff, 1.6); sfx.play('launch'); break;
        case 'touchDown': for (let i = 0; i < 4; i++) this.fx.smokeAt(e.pos); this.fx.shockwave(e.pos, 9, 0xd7ccc8, 1.4); sfx.play('bump', 0.6); break;
        case 'rumble': this.fx.smokeAt(e.pos); sfx.play('bump', near(e.pos) * 0.8); if (near(e.pos) === 1) this.fx.shake(3, 500); break;
        case 'burstOut': for (let i = 0; i < 4; i++) this.fx.smokeAt(e.pos); this.fx.sparks(e.pos, 0x8d6e63, 14); this.fx.shockwave(e.pos, 7, 0xbcaaa4, 1.6); sfx.play('blast', near(e.pos) * 0.7); break;
        case 'brewed': this.fx.shockwave(e.pos, 7, 0x76ff03, 1.8); this.fx.sparks(e.pos, 0xc6ff00, 14); sfx.play('decoy', near(e.pos)); break;
        case 'mineDown': this.fx.smokeAt(e.pos); sfx.play('clonk', near(e.pos) * 0.5); break;
        case 'shielded': this.fx.shockwave(e.pos, 7, BLUE_FLASH, 2); this.fx.sparks(e.pos, 0x80d8ff, 6); sfx.play('shield', near(e.pos) * 0.6); break;
        case 'clonk': this.fx.sparks(e.pos, 0xbbd2ff, 8); sfx.play('clonk', near(e.pos)); break;
        case 'bugBlast':
          this.blasts.small(e.pos); this.fx.shockwave(e.pos, 6, 0xff5252, 1.6); this.fx.scorch(e.pos, 9);
          sfx.play('blast', near(e.pos)); if (near(e.pos) === 1) this.fx.shake(6, 200);
          break;
        case 'dash': this.fx.sparks(e.pos, 0x80d8ff, 10); this.fx.smokeAt(e.pos); sfx.play('dash'); break;
        case 'deflect': this.fx.shockwave(e.pos, 9, 0x40c4ff, 1.6); sfx.play('shield'); break;
        case 'bounce': this.fx.shockwave(e.pos, 11, 0x00b0ff, 2.4); this.fx.sparks(e.pos, 0xe1f5fe, 12); sfx.play('shield'); break;
        case 'emp': this.fx.shockwave(e.pos, e.r, 0x2979ff, 4); this.fx.shockwave(e.pos, e.r * 0.7, 0x80d8ff, 2); sfx.play('emp'); this.fx.shake(5, 160); break;
        case 'decoy': this.fx.shockwave(e.pos, 7, 0xffd54f, 1.6); sfx.play('decoy'); break;
        case 'decoyPop': this.fx.smokeAt(e.pos); this.fx.smokeAt(e.pos); this.fx.sparks(e.pos, 0xffd54f, 12); sfx.play('pop'); break;
      }
    }
    // Charging up: the railgun's whine and the pylon's hum start with their warnings.
    const ids = new Set((q.enemies?.enemies ?? []).map(x => x.id));
    for (const id of this.charging.keys()) if (!ids.has(id)) this.charging.delete(id);
    for (const x of q.enemies?.enemies ?? []) {
      const was = this.charging.get(x.id) ?? 0, now = x.aim || x.heli?.state === 'mark' ? 1 : x.zap && x.zap.warnSec > 0 ? 2 : 0;
      if (now && now !== was) sfx.play(now === 1 ? 'railCharge' : 'zapCharge', near(x.pos));
      this.charging.set(x.id, now);
    }
    // A working Shield tower hums while you're near.
    this.humIn -= dt;
    if (this.humIn <= 0) {
      const tower = (q.enemies?.enemies ?? []).filter(x => x.kind === 'shieldTower' && !((x.frozenSec ?? 0) > 0)).map(x => near(x.pos)).sort((a, b) => b - a)[0];
      if (tower && tower > 0.5) { sfx.play('hum', tower); this.humIn = 1.7; }
    }
    // Monster mayhem: a monster reaching the tank is felt like a shot.
    const tank = q.fight?.players[0];
    if (tank) {
      if (this.fightHearts >= 0 && tank.hearts < this.fightHearts) { this.fx.sparks(me, 0xffd180, 14); this.hud.flashHurt(); sfx.play('clank'); this.fx.shake(5, 160); this.street?.happened([{ k: 'hurt', pos: { ...me } }], me); }
      this.fightHearts = tank.hearts;
    }
    // Monsters zapped (any mode): a green energy pop; too tough for your blaster: a ding.
    const poofs = q.breakthrough?.poofs ?? q.fight?.poofs ?? q.arsenal?.poofs ?? [];
    for (const p of poofs) {
      if (p.ttl < 0.5 - 1e-6 || this.pickedAt.some(a => Math.hypot(a.x - p.pos.x, a.y - p.pos.y) < 1)) continue;
      this.street?.popped(p.pos, !!p.bonk);
      if (p.bonk) { this.fx.sparks(p.pos, 0xb0bec5, 6); sfx.play('ding', near(p.pos)); }
      else { this.popAt(p.pos); sfx.play('pop', near(p.pos)); }
    }
    this.updateFx(dt);
  }

  /** A giant blows up; a boss comes apart in a string of explosions (the Airship drifting off as it goes down). */
  private bigFalls(kind: EnemyKind, p: { x: number; y: number }, boss: boolean) {
    const falling = kind === 'airship' || kind === 'mothership' || kind === 'carrier', me = this.state.vehicle.pos, a = Math.atan2(p.y - me.y, p.x - me.x), drift = falling ? 26 : 0, at = (k: number) => ({ x: p.x + Math.cos(a) * drift * k, y: p.y + Math.sin(a) * drift * k });
    const end = (q: { x: number; y: number }) => { this.blasts.huge(q, boss ? 24 : 15); this.blasts.wreck(q, boss ? 18 : 10); this.blasts.burn(q); this.fx.scorch(q, boss ? 30 : 18); this.fx.shake(boss ? 18 : 12, boss ? 600 : 350); sfx.play('boom'); };
    this.warp.slow();
    if (!boss) { end(p); return; }
    this.hud.showBanner(STRINGS.bossDown(STRINGS.bossName[kind as BossKind])); this.bannerSec = BANNER_HOLD_SEC; this.tipCut(); sfx.play('fanfare');
    const size = machineSize({ kind }), img = this.add.image(p.x, p.y, shooterTexture(kind, 'base')).setDepth(5.4).setDisplaySize(size, size).setRotation(this.lastBossRot);
    const k0 = img.scaleX;
    this.tweens.addCounter({
      from: 0, to: 1, duration: 1500,
      onUpdate: tw => {
        const k = tw.getValue() ?? 0, q = at(k);
        img.setPosition(q.x, q.y).setScale(k0 * (1 - 0.3 * k)).setRotation(this.lastBossRot + (falling ? k * 0.9 : 0)).setTint(Math.floor(k * 14) % 2 ? 0xff8a65 : 0xffffff);
        if (Math.random() < 0.25) this.blasts.small({ x: q.x + (Math.random() - 0.5) * 18, y: q.y + (Math.random() - 0.5) * 12 });
      },
      onComplete: () => { img.destroy(); end(at(1)); },
    });
  }
  private lastBossRot = 0;
  private aloft = false;
  private copter!: { box: Phaser.GameObjects.Container; rotor: Phaser.GameObjects.Image; craft: Phaser.GameObjects.Image };

  /** The green pop, unless a monster's own burst already shows there. */
  private popAt(p: { x: number; y: number }) {
    if (!this.burstAt.some(b => Math.hypot(b.x - p.x, b.y - p.y) < 4)) this.fx.plasmaPop(p);
  }

  /** Everything that lives on between frames: particles, flashes, fires, bursts, numbers and your vehicle's marks. */
  private updateFx(dt: number) {
    const v = this.state.vehicle, q = this.state.quest, b = q.breakthrough, a = q.arsenal, m = this.match;
    this.fx.up = { x: -Math.sin(this.camRot), y: -Math.cos(this.camRot) };
    if (m || q.fight || b || a) {
      const hearts = m ? this.fightHearts : a?.hearts ?? b?.hearts ?? q.counters.hearts;
      this.rideFx.update(dt, v, {
        offroad: !a?.air.up && surfaceAt(this.env.index, v.pos) === 'offroad',
        tracks: !!m || !!q.fight || b?.vehicle === 'tank' || ((a?.tier ?? 0) >= 2 && !a!.scifi[a!.tier]),
        dashing: dashing(q.abilities), lastHeart: hearts === 1 && !b?.shield,
        visible: m ? !this.meMonster && this.scooter.alpha > 0 : !a?.air.up,
      });
    }
    this.fx.update(dt); this.guns.update(dt); this.monsterFx.update(dt); this.blasts.update(dt);
    this.popups.update(dt, this.camRot, v.pos);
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

  private drawFight(g: Phaser.GameObjects.Graphics, t: number, f: FightView, weapon: number) {
    this.drawCastle(g, f.castle, f.monsters, t);
    const wall = f.castle.r + WALL_M;
    this.monsterFx.castle(f.castle, Math.min(...f.monsters.map(m => Math.hypot(m.pos.x - f.castle.pos.x, m.pos.y - f.castle.pos.y) - wall)), this.game.loop.delta / 1000);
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
  /**
   * Survival's arsenal: items on discs (a 🔧 crate pulses bigger), missiles as orange rockets with a smoke trail,
   * bombs as dark balls with a blinking fuse, an aura while the armour lasts, then your goo and the poofs.
   */
  private drawArsenal(g: Phaser.GameObjects.Graphics, t: number, a: Arsenal) {
    const dt = this.game.loop.delta / 1000, labels: { id: number }[] = [], items = a.items.filter(it => !spent(a, it));
    for (const it of items) {
      const c = it.pos, crate = it.kind === 'upgrade' || it.kind === 'scifi', pulse = 1 + (crate ? 0.2 : 0.12) * Math.sin(t * 5 + it.id), r = (crate ? 5 : 3.6) * pulse;
      const color = ITEM_COLOR[it.kind];
      g.fillStyle(color, 0.25).fillCircle(c.x, c.y, r * 1.7);
      g.fillStyle(color, 1).lineStyle(0.6, 0xffffff, 1).fillCircle(c.x, c.y, r).strokeCircle(c.x, c.y, r);
      this.itemIcon(it.id, c, ITEM_ICON[it.kind], r);
      // Which ride a disc gives, where there's a choice.
      const name = it.pair !== undefined ? rideAt(a.tier + 1, it.kind === 'scifi') : it.kind === 'swap' ? rideAt(a.tier, !a.scifi[a.tier]) : null;
      if (name) { labels.push({ id: -1 - it.id }); this.itemIcon(-1 - it.id, { x: c.x - this.fx.up.x * 8.5, y: c.y - this.fx.up.y * 8.5 }, name.name, 2.2); }
    }
    this.hideUnusedItemIcons([...items, ...labels]);
    for (const m of a.missileList) {
      this.trail.push({ x: m.pos.x - m.dir.x * 1.6, y: m.pos.y - m.dir.y * 1.6, ttl: 0.6 });
      const { x, y } = m.pos, d = m.dir, n = { x: -d.y, y: d.x };
      const tip = { x: x + d.x * 2.4, y: y + d.y * 2.4 }, l = { x: x - d.x * 1.4 + n.x * 0.9, y: y - d.y * 1.4 + n.y * 0.9 }, r2 = { x: x - d.x * 1.4 - n.x * 0.9, y: y - d.y * 1.4 - n.y * 0.9 };
      // The tail flame, flickering, and thick smoke.
      const len = 4 + 1.2 * Math.sin(t * 45), back = (o: number, w: number) => ({ x: x - d.x * o + n.x * w, y: y - d.y * o + n.y * w });
      for (const [k, color] of [[1, 0xff6d00], [0.6, 0xffeb3b], [0.3, 0xffffff]] as const) g.fillStyle(color, 0.95).fillPoints([back(1.2, 0.9 * k), back(1.2, -0.9 * k), back(1.2 + len * k, 0)], true);
      if (Math.random() < dt * 30) this.fx.smokeAt(back(3, 0));
      g.fillStyle(0xff6d00, 1).lineStyle(0.3, 0x5d2a00, 1).fillTriangle(tip.x, tip.y, l.x, l.y, r2.x, r2.y).strokeTriangle(tip.x, tip.y, l.x, l.y, r2.x, r2.y);
    }
    this.trail = this.trail.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0).slice(-80);
    for (const p of this.trail) g.fillStyle(0x9e9e9e, 0.5 * (p.ttl / 0.6)).fillCircle(p.x, p.y, 0.6 + (0.6 - p.ttl) * 1.6);
    for (const b of a.bombList) {
      const { x, y } = b.pos, blink = Math.floor(t * (b.fuse < 0.6 ? 14 : 6)) % 2 === 0;
      g.fillStyle(0x000000, 0.25).fillCircle(x + 0.4, y + 0.4, 1.9);
      g.fillStyle(0x263238, 1).lineStyle(0.3, 0x000000, 1).fillCircle(x, y, 1.8).strokeCircle(x, y, 1.8);
      g.fillStyle(0xffffff, 0.5).fillCircle(x - 0.6, y - 0.6, 0.45);
      g.lineStyle(0.35, 0x8d6e63, 1).lineBetween(x + 1.1, y - 1.1, x + 1.9, y - 1.9);
      if (blink) this.glowG.fillStyle(0xff3d00, 0.9).fillCircle(x + 2, y - 2, 0.7);
    }
    if (a.boosts.armour > 0) {
      const v = this.state.vehicle.pos, fade = a.boosts.armour < 2 && Math.floor(t * 8) % 2 === 0 ? 0.3 : 1;
      this.glowG.lineStyle(1.2, 0x40c4ff, 0.8 * fade).strokeCircle(v.x, v.y, 6.5 * FIT + 0.4 * Math.sin(t * 6));
      this.glowG.fillStyle(0x40c4ff, 0.12 * fade).fillCircle(v.x, v.y, 6.5);
    }
    drawHoles(this.shooterG, this.glowG, t, a.holeList);
    const v = this.state.vehicle, me = this.raid?.self;
    if (!me || me.outSec === 0) drawCraft(this.dyn, this.glowG, t, v.pos, v.heading, craftOf(a), v.speed, a.grab);
    for (const m of this.raid?.mates ?? []) if (m.outSec === 0) drawCraft(this.dyn, this.glowG, t, m.pos, m.heading, craftOf(m.own), m.speed, m.own.grab);
    if (!me || me.outSec === 0) drawPower(this.shooterG, this.glowG, t, v.pos, v.heading, a.power, a.beam);
    for (const m of this.raid?.mates ?? []) if (m.outSec === 0) drawPower(this.shooterG, this.glowG, t, m.pos, m.heading, m.own.power, m.own.beam);
    for (const arc of this.arcs) { drawArc(this.shooterG, this.glowG, arc); arc.age += dt; }
    this.arcs = this.arcs.filter(x => x.age < ARC_SEC);
    drawRide(this.dyn, this.glowG, t, v.pos, v.heading, a, a.air.up);
    for (const m of this.raid?.mates ?? []) if (m.outSec === 0) drawRide(this.dyn, this.glowG, t, m.pos, m.heading, m.own, m.air);
    drawBalls(this.shooterG, this.glowG, t, a.shots);
    this.drawShotsAndPoofs(g, a.shots.filter(x => !x.ball), a.poofs, a.gun);
  }

  /** How long a hit shows white: only a flicker under a laser, which hits all the time and would hide its target. */
  private hitFlashSec() { return (this.state.quest.arsenal?.beam ?? 0) > 0 || this.raid?.mates.some(m => m.own.beam > 0) ? 0.03 : 0.12; }

  /** Tesla's lightning, still fading. */
  private arcs: Arc[] = [];

  /** Emoji item icons, one text per item id, kept upright in the follow view. */
  private itemIcons = new Map<number, Phaser.GameObjects.Text>();
  private itemIcon(id: number, c: { x: number; y: number }, icon: string, r: number) {
    let txt = this.itemIcons.get(id);
    if (!txt) {
      txt = this.add.text(0, 0, icon, { fontFamily: 'system-ui, sans-serif', fontSize: '48px', ...(id < 0 ? { color: '#ffffff', fontStyle: 'bold', backgroundColor: '#263238dd', padding: { x: 14, y: 4 } } : {}) }).setOrigin(0.5).setDepth(4.6);
      this.itemIcons.set(id, txt);
    }
    if (txt.text !== icon) txt.setText(icon);
    txt.setPosition(c.x, c.y).setRotation(-this.camRot).setScale((r * 1.5) / 48);
  }
  private hideUnusedItemIcons(items: readonly { id: number }[]) {
    const live = new Set(items.map(i => i.id));
    for (const [id, txt] of this.itemIcons) if (!live.has(id)) { txt.destroy(); this.itemIcons.delete(id); }
  }

  private drawShotsAndPoofs(g: Phaser.GameObjects.Graphics, shots: readonly { pos: { x: number; y: number }; dir?: { x: number; y: number }; power?: number }[], poofs: FightView['poofs'], level?: number) {
    this.guns.drawShots(this.shooterG, this.glowG, this.time.now / 1000, shots, level);
    for (const p of poofs) {
      const k = 1 - p.ttl / 0.5;
      g.lineStyle(0.5, p.bonk ? 0xb0bec5 : 0xb2ff59, 1 - k);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, r = 2 + k * 6;
        g.lineBetween(p.pos.x + Math.cos(a) * r * 0.5, p.pos.y + Math.sin(a) * r * 0.5, p.pos.x + Math.cos(a) * r, p.pos.y + Math.sin(a) * r);
      }
    }
  }

  private finish() {
    if (this.raid) { this.finishRaid(this.raid); return; }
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
      const rec = recordSurvival(ctx.save, ctx.city.id, q.counters.sec, survivalScore(q));
      ctx.save = rec.save;
      lines = [res.lines[0], rec.isNewHigh ? `🏆 ${STRINGS.newHighScore}` : STRINGS.survivalHigh(rec.high), ...res.lines.slice(1)];
      if (rec.isNewHigh) coins += SURVIVAL_BEST_COINS;
    }
    if (q.kind === 'raid' && res.success) {
      const rec = recordRaid(ctx.save, ctx.city.id, q.counters.sec);
      ctx.save = rec.save;
      lines = [...res.lines, STRINGS.raidBest(fmtTime(rec.best)), ...(rec.isNewBest ? [STRINGS.newBest] : []), STRINGS.raidUnlocked(rec.level, STRINGS.hqName[hqAt(rec.level)])];
    }
    if (q.kind === 'race' && q.race && res.success) {
      const rec = recordRace(ctx.save, ctx.city.id, q.race.course, q.race.raceSec);
      ctx.save = rec.save;
      lines = [...res.lines, STRINGS.raceBest(fmtTime(rec.best)), ...(rec.isNewBest ? [STRINGS.newBest] : [])];
      if (rec.isNewBest) coins += NEW_BEST_COINS;
    }
    const wk = this.state.weather.kind, braved = weatherCoins(coins, wk);
    if (braved > coins) lines = [...lines, STRINGS.weatherBonus(STRINGS.weatherName[wk], braved - coins)];
    coins = braved;
    // Shot too many times on a delivery: say so.
    if (q.over === 'defeated' && q.counters.lives !== undefined) lines = [STRINGS.shotDown, ...lines];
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
        // Knocked out: the best run so far is kept, and the saved run stays as it was when this stage began, so
        // the stage can be tried again (New run starts over).
        const rec = recordBreakthrough({ ...ctx.save, breakthrough: retryRun(run) }, r.reached - 1, r.zaps);
        ctx.save = rec.save;
        const best = ctx.save.breakthroughBest!;
        lines = [...lines, STRINGS.btBest(best.stages, best.zaps), ...(rec.isNewBest ? [STRINGS.newBest] : [])];
        breakthrough = { outcome: 'over', stage: q.breakthrough.stage };
        title = STRINGS.btOver;
      } else {
        const next = nextName(r.trip.next, id => CITIES.find(c => c.id === id)?.name ?? id);
        ctx.save = { ...ctx.save, breakthrough: r.trip };
        lines = [...lines, STRINGS.btNext(next)];
        breakthrough = { outcome: 'next', next };
        title = STRINGS.btStageCleared(q.breakthrough.stage);
      }
    }
    writeSave(ctx.storage, ctx.save);
    const fact = res.factPoiId ? ctx.facts[res.factPoiId] : undefined;
    const data: ResultData = {
      delivered: res.success, title: title || (q.over === 'defeated' && q.counters.lives !== undefined ? STRINGS.btOver : q.kind === 'combo' ? STRINGS.chainOver : q.kind === 'fight' ? STRINGS.questFight : q.kind === 'taxi' ? STRINGS.taxiTitle : q.kind === 'pup' ? STRINGS.pupTitle : q.kind === 'survival' ? STRINGS.survivalTitle : q.kind === 'raid' ? (res.success ? STRINGS.raidWinTitle : STRINGS.btOver) : q.kind === 'race' ? (res.success ? STRINGS.raceTitle : STRINGS.raceDnfTitle) : res.success ? STRINGS.delivered : STRINGS.failed), lines, stars: res.stars, coins, totalCoins: ctx.save.coins,
      explored: percentRevealed(ctx.fog), areaName: ctx.city.areaName, fact, breakthrough,
    };
    sfx.play(res.success ? 'fanfare' : 'sad');
    this.scene.stop('hud');
    this.scene.pause();
    this.scene.launch('result', data);
  }

  /** A raid with friends is over: it counts as a run for everyone; if the host left, only what you explored is kept. */
  private finishRaid(r: RaidRun) {
    this.done = true;
    const ctx = getCtx(), explored = percentRevealed(ctx.fog), e = r.ended;
    let data: ResultData;
    if (e?.kind === 'results') {
      const x = e.results, coins = x.players.find(p => p.id === r.me)?.coins ?? 0;
      ctx.save = matchSaveEffect(ctx.save, ctx.city.id, coins, revealedKeys(ctx.fog), explored, r.place);
      data = { delivered: x.won, title: x.won ? STRINGS.raidWinTitle : STRINGS.btOver, lines: raidLines(x, r.me), stars: 0, coins, totalCoins: ctx.save.coins, explored, areaName: ctx.city.areaName, match: true };
    } else {
      ctx.save = { ...ctx.save, fog: { ...ctx.save.fog, [ctx.city.id]: revealedKeys(ctx.fog) }, explored: { ...ctx.save.explored, [ctx.city.id]: explored } };
      data = { delivered: false, title: STRINGS.mpHostLeft, lines: [], stars: 0, coins: 0, totalCoins: ctx.save.coins, explored, areaName: ctx.city.areaName, match: true, noCoins: true };
    }
    writeSave(ctx.storage, ctx.save);
    sfx.play(data.delivered ? 'fanfare' : 'sad');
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
    sfx.play(data.delivered ? 'fanfare' : 'sad');
    this.scene.stop('hud');
    this.scene.pause();
    this.scene.launch('result', data);
  }
}
