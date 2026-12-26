import { isBossKind } from '../game/bosses';
import Phaser from 'phaser';
import { distanceGain, sfx, type SfxName } from '../audio/sfx';
import { music, trackFor } from '../audio/music';
import { rechargeShare } from '../game/abilities';
import type { Arsenal } from '../game/arsenal';
import { isBig } from '../game/bosses';
import { percentRevealed, revealedKeys } from '../game/fog';
import type { Fx } from '../game/fx';
import { QUESTS, type QuestEnv } from '../game/quests';
import { SURVIVAL_BEST_COINS, survivalScore } from '../game/quests/survival';
import type { SkyMonsterKind } from '../game/quests/types';
import { isSkyKind } from '../game/skyMonsters';
import { applyRun, loadSettings, recordSurvival, writeSave, writeSettings } from '../game/save';
import { camOf, nextCam, withCam, type CamId } from '../render/cams';
import { isOver, startRun, stepRun, type RunState } from '../game/run';
import { loadedSpecial } from '../game/weaponData';
import { ChunkLoader } from '../map/chunkLoader';
import { SKY_PREFETCH_M } from '../map/chunks';
import { realHouses } from '../map/overture';
import { fetchOverpass } from '../map/places';
import { streetNameAt } from '../map/spatial';
import { createWorld } from '../map/world';
import type { Vec2 } from '../map/types';
import { worldBounds } from '../render/drawMap';
import { FpsGuard, TimeWarp } from '../render/fight/fxRules';
import { squaresOf } from '../render/sky/cityMesh';
import type { Hour } from '../render/sky/look';
import type { SkyView } from '../render/sky/skyView';
import { followRotation } from '../render/view';
import { STRINGS } from '../strings';
import type { HudArrow, HudScene } from '../ui/hud';
import { getCtx } from './context';
import { place3d } from './place3d';
import { ITEM_COLOR, ITEM_ICON } from './itemLook';
import type { ResultData } from './ResultScene';

/** You spin down for this long before the results. */
const FALL_SEC = 1.6;
/** The sound of each thing that happens; the ones with a number get quieter with distance, times that. */
const SOUND: Partial<Record<Fx['k'], [SfxName, number?]>> = {
  land: ['blast', 1], zap: ['zap', 1], hurt: ['clank'], block: ['shield'], shoot: ['plasma'], beam: ['laser', 1], arc: ['tesla', 0.7], droneShot: ['pew', 0.5], holeOpen: ['hole', 1], boom: ['boom', 1], ding: ['ding', 1],
  pickup: ['pickup'], blast: ['boom', 1], launch: ['launch'], bigIn: ['slam'], bossPhase: ['boom', 1], bigDown: ['boom'], rev: ['rev', 1], crunch: ['bump', 1], rocket: ['hiss', 1], rocketDown: ['blast', 0.7],
  shielded: ['shield', 0.6], clonk: ['clonk', 1], bugBlast: ['blast', 1], dash: ['dash'], deflect: ['shield'], bounce: ['shield'], emp: ['emp'], decoy: ['decoy'], decoyPop: ['pop'], lift: ['decoy', 1], brewed: ['decoy', 1], burstOut: ['blast', 0.7],
};
const FIRE: Partial<Record<string, SfxName>> = { turret: 'turret', helicopter: 'turret', catapult: 'mortar', spinner: 'pew', sniper: 'rail' };

/** Flight Survival: Survival's rules, seen from behind your aircraft. The 3D picture (its own canvas, under this one) is loaded the first time you play it. */
export class SkyScene extends Phaser.Scene {
  private state!: RunState;
  private env!: QuestEnv;
  private view: SkyView | null = null;
  private hud!: HudScene;
  private loader: ChunkLoader | null = null;
  private guard = new FpsGuard();
  private warp = new TimeWarp(true);
  private hour: Hour | null = null;
  private done = false;
  private falling: number | null = null;
  private lastBanner: Arsenal['banner'] = null;
  private tier = 0;
  /** Those you've been told about since you opened the game; seconds until the next tip may show. */
  private static met = new Set<SkyMonsterKind>();
  private tipIn = 0;
  private charging = new Map<number, number>();

  constructor() { super('sky'); }

  create() {
    const ctx = getCtx();
    this.done = false; this.falling = null; this.lastBanner = null; this.tier = 0; this.view = null; this.charging.clear(); this.guard = new FpsGuard();
    const world = createWorld(ctx.map), calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.warp = new TimeWarp(!calm);
    this.env = { map: world.map, index: world.index, featured: new Set(), level: ctx.save.level };
    this.loader = new ChunkLoader(world, b => fetchOverpass(b, { maxAttempts: 1 }), () => this.time.now / 1000, SKY_PREFETCH_M, (rect, ms) => realHouses.near(world.map.center, rect, ms));
    this.state = startRun(this.env, ctx.fog, (Date.now() ^ (Math.random() * 1e9)) >>> 0, 'sky');
    this.state.quest.counters.high = ctx.save.skyHigh?.[ctx.city.id] ?? 0;
    music.play(trackFor('sky'));

    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    this.scene.launch('hud');
    this.hud = this.scene.get('hud') as HudScene;
    this.hud.mates = []; this.hud.wait = null;
    this.hud.mapBy = getCtx().map.houses?.length ? STRINGS.overtureCredit : STRINGS.osmCredit;
    this.hud.setStage(null); this.hud.setView('follow'); const cam = () => camOf(loadSettings(getCtx().storage), 'sky'); this.hud.setCam(cam());
    const pickCam = (c: CamId) => { if (this.view) this.view.view = c; this.hud.setCam(c); writeSettings(getCtx().storage, withCam(loadSettings(getCtx().storage), 'sky', c)); }, next = () => pickCam(nextCam(cam()));
    this.hud.setNotice(STRINGS.skyLoading);

    let gone = false;
    const onResize = (size: Phaser.Structs.Size) => { this.view?.resize(size.width, size.height); if (this.done) this.view?.frame(this.state, 0, 0); };
    this.scale.on('resize', onResize);
    const toMenu = () => {
      if (this.done) return;
      if (this.falling !== null) { this.finish(); return; }
      this.done = true;
      const c = getCtx();
      c.save = { ...c.save, fog: { ...c.save.fog, [c.city.id]: revealedKeys(c.fog) }, explored: { ...c.save.explored, [c.city.id]: percentRevealed(c.fog) }, lastCity: c.city.id };
      writeSave(c.storage, c.save);
      this.scene.stop('hud'); this.scene.start('menu');
    };
    this.hud.events.on('menu', toMenu); this.hud.events.on('cam', pickCam); this.hud.events.on('view', next);
    this.events.once('shutdown', () => {
      gone = true;
      this.scale.off('resize', onResize); this.hud.events.off('menu', toMenu); this.hud.events.off('cam', pickCam); this.hud.events.off('view', next); this.hud.setCam(null); this.hud.setNight(false); this.hud.setNotice(null);
      this.loader?.dispose(); this.loader = null; this.view?.dispose(); this.view = null;
    });

    // Another time of day than last time.
    const hours = (['day', 'sunset', 'night'] as const).filter(h => h !== this.hour), hour = this.hour = this.hour === null ? 'day' : hours[Math.floor(Math.random() * hours.length)];
    import('../render/sky/skyView').then(({ SkyView }) => {
      if (gone) return;
      const { style, place } = place3d(this.env), view = new SkyView(this.game.canvas.parentElement!, this.state.vehicle.heading, k => ({ icon: ITEM_ICON[k], color: ITEM_COLOR[k] }), hour, style, place);
      view.calm = calm; view.view = cam();
      const b = worldBounds(ctx.map);
      view.add(squaresOf(ctx.map, { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }));
      view.resize(this.scale.width, this.scale.height);
      view.grow(this.state.vehicle.pos, true);
      view.warmUp();
      this.view = view;
      this.hud.setNight(hour === 'night');
      this.hud.setNotice(null);
    }).catch((e: unknown) => { console.error(e); if (!gone) this.hud.setNotice(STRINGS.skyNo3d); });
  }

  update(_t: number, deltaMs: number) {
    const view = this.view, real = deltaMs / 1000;
    if (this.done || !view || !this.hud.controls) return;
    if (this.guard.step(real) && !view.light) { view.light = true; view.resize(this.scale.width, this.scale.height); }
    const dt = Math.min(0.1, this.warp.step(real));
    if (this.falling !== null) {
      this.falling += real;
      view.fall(Math.min(1, this.falling / FALL_SEC), this.state.vehicle.pos);
      view.frame(this.state, Math.min(0.05, real), real);
      if (this.falling >= FALL_SEC) this.finish();
      return;
    }
    this.tipIn -= real;
    const s = this.state, rot = followRotation(view.heading);
    this.hud.controls.setActionLabel(STRINGS.fire);
    const input = this.hud.controls.read(s.vehicle.heading, 'follow', rot, true, real);
    this.state = stepRun(s, input, dt, this.env);
    const q = this.state.quest, v = this.state.vehicle;
    this.growMap(view, v.pos, v.heading);
    this.playFx(view);
    view.frame(this.state, dt, real);
    this.showHud(view, followRotation(view.heading));
    if (isOver(this.state)) { this.falling = 0; sfx.play('boom'); if (q.enemies) { q.enemies.bullets = []; q.enemies.melons = []; } }
  }

  /** The city goes on past its edge, as in Survival. */
  private growMap(view: SkyView, pos: Vec2, heading: number) {
    const l = this.loader!;
    l.update(pos);
    // Houses from the exact cut, so none stands twice where squares meet; the ground from the wider one, so it has no seams.
    for (const { key, rect, part } of l.takeApplied()) {
      if (part.houses) this.hud.mapBy = STRINGS.overtureCredit;
      view.add(squaresOf({ roads: part.draw.roads, trees: part.draw.trees, houses: part.houses, pois: part.pois, areas: [...part.areas.filter(a => a.kind === 'building'), ...part.draw.areas.filter(a => a.kind !== 'building')] }, rect, `${key}:`));
    }
    view.grow(pos);
    const at = l.edgeStatus(pos, heading);
    this.hud.setNotice(at === 'loading' ? STRINGS.mapLoading : at === 'retrying' ? STRINGS.mapRetrying : null);
  }

  private showHud(view: SkyView, rot: number) {
    const q = this.state.quest, a = q.arsenal!, ab = q.abilities!, v = this.state.vehicle, kind = loadedSpecial(a), c = this.hud.controls;
    if (a.banner && a.banner !== this.lastBanner) this.hud.showBanner(a.banner.text);
    this.lastBanner = a.banner;
    // The first time you meet each of the sky's own monsters: what to watch for.
    if (!a.banner) { const m = a.monsters.find(x => isSkyKind(x.kind) && !SkyScene.met.has(x.kind) && Math.hypot(x.pos.x - v.pos.x, x.pos.y - v.pos.y) < 75); if (m && isSkyKind(m.kind) && this.tipIn <= 0) { SkyScene.met.add(m.kind); this.tipIn = 4; this.hud.showTip(STRINGS.skyMonster[m.kind]); } }
    if (a.tier !== this.tier) { view.change(v.pos, a.tier > this.tier); sfx.play(a.tier > this.tier ? 'fanfare' : 'sad'); if (a.tier > this.tier) this.warp.slow(); this.tier = a.tier; }
    c.setSpecial(STRINGS.special(STRINGS.specialIcon[kind], a[kind]), a[kind] > 0);
    c.setAbilities({ icon: (ab.uses ?? 0) > 0 ? STRINGS.special(STRINGS.skillIcon[ab.skill], ab.uses!) : null, ...rechargeShare(ab) });
    this.hud.setBoosts([...(['armour', 'speed', 'rapid'] as const).filter(k => a.boosts[k] > 0).map(k => ({ icon: ITEM_ICON[k], sec: a.boosts[k] })), ...(a.power ? [{ icon: ITEM_ICON[a.power.kind], sec: a.power.sec }] : [])]);
    const big = q.enemies!.enemies.find(e => isBig(e)), arrows: HudArrow[] = [];
    if (big && !view.onScreen(big.pos)) arrows.push({ angle: Math.atan2(big.pos.y - v.pos.y, big.pos.x - v.pos.x) + rot, distM: Math.hypot(big.pos.x - v.pos.x, big.pos.y - v.pos.y), role: 'boss', num: 0 });
    // The way to the nearest upgrade.
    const far = (p: Vec2) => Math.hypot(p.x - v.pos.x, p.y - v.pos.y), up = a.items.filter(i => i.kind === 'upgrade' || i.kind === 'scifi').sort((x, y) => far(x.pos) - far(y.pos))[0];
    if (up && (far(up.pos) > 60 || !view.onScreen(up.pos))) arrows.push({ angle: Math.atan2(up.pos.y - v.pos.y, up.pos.x - v.pos.x) + rot, distM: far(up.pos), role: 'upgrade', num: 0 });
    this.hud.render(this.state, view.screen(), arrows, streetNameAt(this.env.index, v.pos), rot, 4);
  }

  private playFx(view: SkyView) {
    const q = this.state.quest, me = this.state.vehicle.pos, lists = [q.enemies!.fx, q.arsenal!.fx, q.abilities!.fx], list = lists.flatMap(l => l.splice(0));
    const near = (p: Vec2) => distanceGain(Math.hypot(p.x - me.x, p.y - me.y));
    const blocked = list.some(e => e.k === 'block');
    for (const e of list) {
      if (e.k === 'hurt' && blocked) continue;
      view.event(e, this.state);
      const at = 'pos' in e ? e.pos : e.a, sound = e.k === 'fire' ? ([FIRE[e.kind] ?? 'turret', 1] as [SfxName, number]) : SOUND[e.k];
      if (sound) { if (sound[1] === undefined) sfx.play(sound[0]); else sfx.play(sound[0], near(at) * sound[1]); }
      if (e.k === 'hurt') this.hud.flashHurt();
      if (e.k === 'bigIn') this.hud.showBanner(isBossKind(e.kind) ? STRINGS.bossName[e.kind] : STRINGS.giantName(e.kind));
      if (e.k === 'bossPhase') this.warp.freeze();
      if (e.k === 'bigDown') this.warp.slow();
    }
    // Monsters popping leave a poof (so do pick-ups and booms, which have shown themselves).
    const seen = list.flatMap(e => (e.k === 'pickup' || e.k === 'boom' || e.k === 'bugBlast' ? [e.pos] : []));
    for (const p of q.arsenal!.poofs) if (p.ttl >= 0.5 - 1e-6 && !seen.some(x => Math.hypot(x.x - p.pos.x, x.y - p.pos.y) < 1)) { view.pop(p.pos); sfx.play('pop', near(p.pos)); }
    // A Railgun's whine and a Tesla pylon's hum start with their warnings.
    for (const x of q.enemies!.enemies) {
      const now = x.aim || x.heli?.state === 'mark' ? 1 : x.zap && x.zap.warnSec > 0 ? 2 : 0;
      if (now && now !== (this.charging.get(x.id) ?? 0)) sfx.play(now === 1 ? 'railCharge' : 'zapCharge', near(x.pos));
      if (now) this.charging.set(x.id, now); else this.charging.delete(x.id);
    }
  }

  private finish() {
    this.done = true;
    const ctx = getCtx(), q = this.state.quest, res = QUESTS.sky.result(q, 100), rec = recordSurvival(ctx.save, ctx.city.id, q.counters.sec, survivalScore(q), 'sky');
    const coins = res.coins + (rec.isNewHigh ? SURVIVAL_BEST_COINS : 0), explored = percentRevealed(ctx.fog);
    ctx.save = applyRun(rec.save, ctx.city.id, coins, revealedKeys(ctx.fog), explored);
    writeSave(ctx.storage, ctx.save);
    const data: ResultData = {
      delivered: res.success, title: STRINGS.questSky, lines: [res.lines[0], rec.isNewHigh ? `🏆 ${STRINGS.newHighScore}` : STRINGS.survivalHigh(rec.high), ...res.lines.slice(1)],
      stars: res.stars, coins, totalCoins: ctx.save.coins, explored, areaName: ctx.city.areaName, play: 'sky',
    };
    sfx.play(res.success ? 'fanfare' : 'sad');
    this.scene.stop('hud'); this.scene.pause(); this.scene.launch('result', data);
  }
}
