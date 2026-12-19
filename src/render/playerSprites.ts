import Phaser from 'phaser';
import { AIR_SCALE, SHOTS_AT, VANISH_ALPHA, leaping, vanished } from '../game/battle/battle';
import type { BattlePlayer } from '../game/battle/types';
import type { MonsterKind } from '../game/quests/types';
import type { Vec2 } from '../map/types';
import { monsterPose, monsterTexture } from './monsterArt';
import { PX_PER_UNIT, TURRET_X, barrelOffsets } from './tankArt';

/** Same size as the player's own vehicle. */
export const VEHICLE_SCALE = 2.2;
/** Attacker players are tinted so they stand out from the AI monsters. */
export const ATTACKER_TINT = 0xff8a80;
const MONSTER_M = 11;          // drawn size of a size-1 monster, metres
const TAG_LIFT_M = 10;

/** Put a monster sprite at `pos`: upright on screen, facing its way (`flip`), wobbling in its kind's walk. */
export function poseMonster(img: Phaser.GameObjects.Image, kind: MonsterKind, pos: Vec2, t: number, phase: number, camRot: number, flip: boolean): void {
  const pose = monsterPose(kind, t, phase), D = MONSTER_M / 256;
  const up = { x: -Math.sin(camRot), y: -Math.cos(camRot) };
  img.setPosition(pos.x + up.x * pose.dy, pos.y + up.y * pose.dy)
    .setScale(D * pose.sx * (flip ? -1 : 1), D * pose.sy)
    .setRotation(-camRot + pose.rot).setAlpha(pose.alpha);
}

/** A tank in layers (hull, up to 3 barrels, turret), in vehicle units, for a container scaled by VEHICLE_SCALE. */
export function tankParts(scene: Phaser.Scene): { parts: Phaser.GameObjects.Image[]; barrels: Phaser.GameObjects.Image[] } {
  const u = (px: number) => px / PX_PER_UNIT;
  const hull = scene.add.image(0, 0, 'tank-hull').setDisplaySize(u(128), u(128));
  const barrels = Array.from({ length: 3 }, () => scene.add.image(TURRET_X, 0, 'tank-barrel').setOrigin(0, 0.5).setDisplaySize(u(62), u(16)));
  const turret = scene.add.image(TURRET_X, 0, 'tank-turret').setDisplaySize(u(64), u(64));
  return { parts: [hull, ...barrels, turret], barrels };
}

/** One barrel per goo blob at this blaster level, pulled back by `back` units (recoil). */
export function poseBarrels(barrels: Phaser.GameObjects.Image[], weapon: number, back: number): void {
  const offs = barrelOffsets(SHOTS_AT[weapon] ?? 1);
  barrels.forEach((b, i) => b.setVisible(i < offs.length).setPosition(TURRET_X - back, offs[i] ?? 0));
}

type Sprite = {
  tank: Phaser.GameObjects.Container; barrels: Phaser.GameObjects.Image[]; monster: Phaser.GameObjects.Image | null;
  tag: Phaser.GameObjects.Text; lastX: number; lastY: number; flip: boolean; phase: number;
};

/** The other players in a match: defenders as tanks, attackers as tinted monsters, each with a name tag. */
export class PlayerSprites {
  private sprites = new Map<string, Sprite>();

  constructor(private scene: Phaser.Scene) {}

  /** Draw `players` except `me` (driven and drawn by the scene itself); knocked-out players are hidden. */
  sync(players: BattlePlayer[], me: string, camRot: number, t: number): void {
    const live = new Set<string>();
    const up = { x: -Math.sin(camRot), y: -Math.cos(camRot) };
    for (const p of players) {
      if (p.id === me) continue;
      live.add(p.id);
      const sp = this.sprites.get(p.id) ?? this.make(p);
      const out = p.respawnSec > 0;
      // A hit player blinks while protected, like the solo tank.
      const blink = p.invulnSec > 0 && Math.floor(t * 10) % 2 === 0 ? 0.35 : 1;
      if (sp.monster && p.look) {
        const dx = (p.pos.x - sp.lastX) * Math.cos(camRot) - (p.pos.y - sp.lastY) * Math.sin(camRot);
        if (Math.abs(dx) > 0.01) sp.flip = dx < 0;
        poseMonster(sp.monster, p.look, p.pos, t, sp.phase, camRot, sp.flip);
        sp.monster.setVisible(!out).setAlpha(sp.monster.alpha * blink * (vanished(p) ? VANISH_ALPHA : 1));
        if (leaping(p)) sp.monster.setScale(sp.monster.scaleX * AIR_SCALE, sp.monster.scaleY * AIR_SCALE);
      } else {
        poseBarrels(sp.barrels, p.weapon, 0);
        sp.tank.setVisible(!out).setPosition(p.pos.x, p.pos.y).setRotation(p.heading).setAlpha(blink);
      }
      sp.lastX = p.pos.x; sp.lastY = p.pos.y;
      sp.tag.setVisible(!out).setPosition(p.pos.x + up.x * TAG_LIFT_M, p.pos.y + up.y * TAG_LIFT_M).setRotation(-camRot);
    }
    for (const [id, sp] of this.sprites) {
      if (live.has(id)) continue;
      sp.tank.destroy(); sp.monster?.destroy(); sp.tag.destroy();
      this.sprites.delete(id);
    }
  }

  private make(p: BattlePlayer): Sprite {
    const s = this.scene;
    const { parts, barrels } = tankParts(s);
    const tank = s.add.container(p.pos.x, p.pos.y, parts).setDepth(5.8).setScale(VEHICLE_SCALE);
    const monster = p.role === 'attacker' && p.look
      ? s.add.image(p.pos.x, p.pos.y, monsterTexture(p.look)).setDepth(5.8).setOrigin(0.5, 0.62).setTint(ATTACKER_TINT)
      : null;
    tank.setVisible(!monster);
    const tag = s.add.text(0, 0, p.name, {
      fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#fff', fontStyle: 'bold',
      backgroundColor: p.role === 'attacker' ? '#c62828cc' : '#1565c0cc', padding: { x: 12, y: 4 },
    }).setOrigin(0.5, 1).setScale(0.12).setDepth(6.5);
    const sp: Sprite = { tank, barrels, monster, tag, lastX: p.pos.x, lastY: p.pos.y, flip: false, phase: this.sprites.size * 1.3 };
    this.sprites.set(p.id, sp);
    return sp;
  }
}
