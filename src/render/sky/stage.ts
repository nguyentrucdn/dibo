import * as THREE from 'three';
import type { Vec2 } from '../../map/types';
import { MAP_COLORS } from '../mapStyle';
import { DETAIL, picture } from './bits';
import { City, type Place, type StreetLevel } from './city';
import type { Square } from './cityMesh';
import type { CityStyle } from './cityStyle';
import { Sights } from './landmarks';
import { LIGHT, hills, skyBall, type Hour, type Light } from './look';

/** What every 3D view stands on: the canvas behind the game, sky, sun and clouds, and the city. */
export abstract class Stage {
  protected gl: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  protected cam = new THREE.PerspectiveCamera(60, 1, 0.5, 1500);
  protected light0: Light;
  protected sun: THREE.DirectionalLight;
  protected time = { value: 0 };
  protected city: City;
  protected W = 1; protected H = 1;
  /** No shaking (people who asked for less movement). */
  calm = false;
  constructor(host: HTMLElement, hour: Hour, protected style: CityStyle, place: Place, /** Shadows are drawn this far round you (m). */ shadeM: number, street: StreetLevel | null = null) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // Street level comes close to walls and signs, so their pictures are finer.
    DETAIL.k = street ? street.detail : 1;
    const el = this.gl.domElement;
    el.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none'; el.dataset.sky = '1';
    host.prepend(el);
    const light = this.light0 = LIGHT[hour];
    this.skyBall = skyBall(light); this.mirrorSky(light); this.scene.add(this.skyBall);
    this.scene.fog = new THREE.Fog(light.haze, 170, light.far);
    this.scene.add(new THREE.HemisphereLight(light.air, light.ground, light.airK));
    this.sun = new THREE.DirectionalLight(light.sun, light.sunK); this.scene.add(this.sun, this.sun.target);
    // Real shadows; a slow device does without (see `resize`).
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -shadeM, right: shadeM, top: shadeM, bottom: -shadeM, near: 10, far: 700 }); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.6;
    const land = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: style.ground ?? MAP_COLORS.ground }));
    land.position.y = -0.4; this.scene.add(land);
    this.city = new City(this.scene, style, place, light, this.time, street);
    this.addClouds();
    if (style.hills) this.scene.add((this.range = hills(light, ...style.hills)));
    if (place.sights.length) { this.sights = new Sights(place.sights, place.center, light); this.scene.add(this.sights.root); }
  }
  /** Fewer sparks, trees and dots (slow phones). */
  get light() { return this.city.light; }
  set light(on: boolean) { this.city.light = on; }
  add(squares: Square[]) { this.city.add(squares); }
  grow(pos: Vec2, all = false) { this.city.grow(pos, all); }

  protected skyBall: THREE.Group;
  protected range: THREE.Group | null = null;
  protected sights: Sights | null = null;
  protected mirror: THREE.WebGLRenderTarget | null = null;
  /** The jets' paint and glass mirror this run's sky, and the ground's colour below. */
  protected mirrorSky(light: Light) {
    const s = new THREE.Scene(), land = new THREE.Mesh(new THREE.CircleGeometry(1250, 24).rotateX(-Math.PI / 2).translate(0, -60, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.style.ground ?? MAP_COLORS.ground).multiplyScalar(light.lit ? 0.35 : 0.75) })), pm = new THREE.PMREMGenerator(this.gl);
    s.add(this.skyBall, land); this.mirror = pm.fromScene(s, 0.02, 1, 3000);
    pm.dispose(); land.geometry.dispose(); land.material.dispose();
  }
  protected clouds: THREE.Sprite[] = [];
  protected addClouds() {
    const map = picture(256, 128, c => { for (const [x, y, r] of [[70, 80, 34], [110, 60, 44], [160, 66, 40], [195, 84, 28]]) { const g = c.createRadialGradient(x, y, 4, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 128); } });
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: 0.85, color: this.light0.cloud });
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(mat); s.scale.set(190 + (i % 4) * 50, 85 + (i % 3) * 20, 1); this.clouds.push(s); this.scene.add(s); }
  }

  resize(w: number, h: number) {
    this.W = w; this.H = h;
    this.gl.setPixelRatio(this.light ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    if (this.light) this.sun.castShadow = false;
    this.gl.setSize(w, h);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  /** Upright phones see less to the sides, so they get a taller view. */
  protected fov() { const a = this.W / this.H; return a >= 1.1 ? 60 : Math.min(86, (2 * Math.atan(Math.tan(0.52) / Math.max(0.4, a) * 0.8) * 180) / Math.PI); }
  /** The far things (sky, hills, landmarks, clouds) come along. */
  protected faraway(pos: Vec2) {
    this.skyBall.position.copy(this.cam.position); this.range?.position.set(pos.x, 0, pos.y); this.sights?.follow(pos);
    this.clouds.forEach((s, i) => { const at = i * 0.4488 + 0.2, far = 760 + (i % 3) * 90; s.position.set(pos.x + Math.cos(at) * far, 135 + (i % 5) * 38, pos.y + Math.sin(at) * far); });
  }
  /** How many pixels a metre is, one metre away: for round dots. */
  protected dotPx() { return this.H * this.gl.getPixelRatio() / (2 * Math.tan((this.cam.fov * Math.PI) / 360)); }
  protected disposeStage() { this.city.dispose(); this.sights?.dispose(); this.mirror?.dispose(); this.gl.dispose(); this.gl.forceContextLoss(); this.gl.domElement.remove(); }
}
