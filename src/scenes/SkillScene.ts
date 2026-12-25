import Phaser from 'phaser';
import { DEFAULT_SKILL, SKILL_IDS, type SkillId } from '../game/abilities';
import { startBtTrip } from '../game/breakthroughTrip';
import { createRng } from '../game/rng';
import { loadSave, loadSettings, writeSave, writeSettings } from '../game/save';
import type { VehicleId } from '../game/vehicles';
import { CITIES } from '../map/cities';
import { STRINGS } from '../strings';
import { safeStorage } from './context';
import { useList } from './look3d';
import type { GroupId } from './menuModel';
import { pickerLayout } from './pickerLayout';
import { tapGuard } from './tapGuard';

const FONT = 'system-ui, -apple-system, sans-serif';

/** Where you came from: Defend the castle (then the city, or right here again), or Breakthrough's vehicle (then the trip). */
export type SkillData = { quest: 'fight'; group: GroupId; target?: 'current' } | { vehicle: VehicleId };

/** Pick the skill you'll fight with. Nothing is saved until you pick, so Back changes nothing. */
export class SkillScene extends Phaser.Scene {
  constructor() { super('skill'); }

  create(data: SkillData) {
    const storage = safeStorage();
    const last = loadSettings(storage).skill ?? DEFAULT_SKILL;

    const go = (skill: SkillId) => {
      const settings = { ...loadSettings(storage), skill };
      if ('vehicle' in data) {
        writeSettings(storage, settings);
        const rng = createRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
        writeSave(storage, { ...loadSave(storage), breakthrough: startBtTrip(data.vehicle, rng, CITIES.map(c => c.id), skill) });
        this.scene.start('breakthrough', {});
        return;
      }
      writeSettings(storage, { ...settings, quest: data.quest });
      useList(storage, data.group, data.quest);
      this.scene.start(data.target === 'current' ? 'run' : 'cities');
    };
    const goBack = () => {
      if ('vehicle' in data) this.scene.start('breakthrough', { pick: true });
      else this.scene.start('quest', { group: data.group, target: data.target });
    };

    const W = this.scale.width, H = this.scale.height, cx = W / 2, panelW = Math.min(440, W - 32);
    const { tap } = tapGuard(this.input);
    const { cardH, gap, top, headerH, compact, blurbLines } = pickerLayout(H, SKILL_IDS.length);
    const slim = headerH < 82, sub = 'vehicle' in data ? STRINGS.vehicleName[data.vehicle] : STRINGS.questTitle[data.quest];
    let y = top - headerH;
    this.add.text(cx, y, STRINGS.skillPick, { fontFamily: FONT, fontSize: slim ? '22px' : '28px', color: '#ff7a1a', fontStyle: 'bold' }).setOrigin(0.5, 0).setStroke('#7a3200', 5);
    this.add.text(cx, y + (slim ? 28 : 42), sub, { fontFamily: FONT, fontSize: slim ? '13px' : '16px', color: '#5d4037' }).setOrigin(0.5, 0);
    y = top;
    for (const id of SKILL_IDS) {
      const picked = id === last, left = cx - panelW / 2 + 16;
      const card = this.add.rectangle(cx, y + cardH / 2, panelW, cardH, picked ? 0xfff3e0 : 0xffffff, 0.97)
        .setStrokeStyle(picked ? 3 : 2, picked ? 0xff7a1a : 0xd7c4a3).setInteractive({ useHandCursor: true });
      this.add.text(left, y + (compact ? 5 : 12), STRINGS.skillName[id], { fontFamily: FONT, fontSize: compact ? '16px' : '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + (compact ? 23 : 40), STRINGS.skillBlurb[id], { fontFamily: FONT, fontSize: compact ? '11.5px' : '13px', color: '#6d6d6d', wordWrap: { width: panelW - 32 }, maxLines: blurbLines });
      tap(card, () => go(id));
      y += cardH + gap;
    }
    const back = this.add.text(cx, y + (slim ? 4 : 10), STRINGS.back, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    tap(back, goBack);
    this.input.keyboard?.once('keydown-ENTER', () => go(last));
    this.input.keyboard?.once('keydown-ESC', goBack);
    const relayout = () => this.scene.restart(data);
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }
}
