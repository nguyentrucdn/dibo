import Phaser from 'phaser';
import { craftOf, tierDef } from '../game/arsenal';
import { ABILITY, dashing } from '../game/abilities';
import type { Vec2 } from '../map/types';
import type { ViewPlayer } from '../net/raidSnap';
import { COPTER_TEXTURE, CRAFT_TEXTURE, ROTOR_TEXTURE, VEHICLE_TEXTURE, rideTexture } from '../scenes/vehicleTextures';
import { VEHICLE_SCALE, poseBarrels, tankParts } from './playerSprites';
import { jumpScale } from './fight/weaponArt';
import { PX_PER_UNIT } from './tankArt';

type Sprite = { box: Phaser.GameObjects.Container; car: Phaser.GameObjects.Image; tank: Phaser.GameObjects.Container; barrels: Phaser.GameObjects.Image[]; copter: Phaser.GameObjects.Container; craft: Phaser.GameObjects.Image; rotor: Phaser.GameObjects.Image; decoy: Phaser.GameObjects.Image; tag: Phaser.GameObjects.Text };
const TAG_LIFT_M = 10;

/** Your teammates in Destroy the HQ: whatever each is driving or flying, with their name, and their decoy. */
export class TeamSprites {
  private sprites = new Map<string, Sprite>();
  constructor(private scene: Phaser.Scene) {}

  sync(mates: readonly ViewPlayer[], camRot: number, t: number): void {
    const up = { x: -Math.sin(camRot), y: -Math.cos(camRot) }, live = new Set<string>();
    for (const p of mates) {
      live.add(p.id);
      const sp = this.sprites.get(p.id) ?? this.make(p.id, p.pos, p.name), out = p.outSec > 0, blink = p.invuln > 0 && Math.floor(t * 10) % 2 === 0 ? 0.35 : 1;
      const ride = rideTexture(p.own), tank = !p.air && !ride;
      sp.copter.setVisible(p.air); sp.tank.setVisible(tank); sp.car.setVisible(!p.air && !tank);
      const key = ride ?? VEHICLE_TEXTURE.scooter;
      if (sp.car.texture.key !== key) { sp.car.setTexture(key); this.size(sp.car, 128); }
      const craft = craftOf(p.own) ?? 'heli';
      if (sp.craft.texture.key !== CRAFT_TEXTURE[craft]) this.size(sp.craft.setTexture(CRAFT_TEXTURE[craft]), 140);
      sp.copter.setScale(1, dashing(p.ab) && craft !== 'heli' ? Math.cos(t * 18) : 1);
      sp.rotor.setVisible(craft === 'heli').setRotation(t * 30); poseBarrels(sp.barrels, p.gun, 0);
      sp.box.setVisible(!out).setPosition(p.pos.x, p.pos.y).setRotation(p.heading).setAlpha(blink).setScale(VEHICLE_SCALE * (dashing(p.ab) && !p.air && tierDef(p.own).stomps ? jumpScale(p.ab.dashSec, ABILITY.dash.sec) : 1));
      sp.tag.setVisible(!out).setPosition(p.pos.x + up.x * TAG_LIFT_M, p.pos.y + up.y * TAG_LIFT_M).setRotation(-camRot);
      const d = p.ab.decoy;
      sp.decoy.setVisible(!!d);
      if (d) sp.decoy.setPosition(d.pos.x, d.pos.y).setRotation(d.heading).setAlpha(d.leftSec < 1 && Math.floor(t * 12) % 2 ? 0.2 : 0.5);
    }
    for (const [id, sp] of this.sprites) if (!live.has(id)) { sp.box.destroy(); sp.tag.destroy(); sp.decoy.destroy(); this.sprites.delete(id); }
  }

  private size(img: Phaser.GameObjects.Image, px: number) { return img.setDisplaySize(px / PX_PER_UNIT, px / PX_PER_UNIT); }
  private make(id: string, pos: Vec2, name: string): Sprite {
    const s = this.scene, car = this.size(s.add.image(0, 0, VEHICLE_TEXTURE.scooter), 128), { parts, barrels } = tankParts(s), tank = s.add.container(0, 0, parts);
    const rotor = this.size(s.add.image(4 / PX_PER_UNIT, 0, ROTOR_TEXTURE), 150), craft = this.size(s.add.image(0, 0, COPTER_TEXTURE), 140), copter = s.add.container(0, 0, [craft, rotor]);
    const box = s.add.container(pos.x, pos.y, [car, tank, copter]).setDepth(5.8).setScale(VEHICLE_SCALE);
    const decoy = s.add.image(0, 0, VEHICLE_TEXTURE.scooter).setDepth(5.7).setTint(0xb39ddb).setVisible(false);
    decoy.setDisplaySize((128 / PX_PER_UNIT) * VEHICLE_SCALE, (128 / PX_PER_UNIT) * VEHICLE_SCALE);
    const tag = s.add.text(0, 0, name, { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#fff', fontStyle: 'bold', backgroundColor: '#1565c0cc', padding: { x: 12, y: 4 } }).setOrigin(0.5, 1).setScale(0.12).setDepth(6.5);
    const sp: Sprite = { box, car, tank, barrels, copter, craft, rotor, decoy, tag };
    this.sprites.set(id, sp);
    return sp;
  }
}
