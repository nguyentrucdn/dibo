import Phaser from 'phaser';
import { loadSave, loadSettings, writeSettings, type QuestChoice, type SavedPlace } from '../game/save';
import { CITIES } from '../map/cities';
import { STRINGS } from '../strings';
import { getCtx, safeStorage } from './context';

const FONT = 'system-ui, -apple-system, sans-serif';
export type QuestTarget = { cityId: string } | { place: SavedPlace } | 'current';

/** Pick the kind of run before playing a city or place (or from the results screen). */
export class QuestScene extends Phaser.Scene {
  constructor() { super('quest'); }

  create(data: { target: QuestTarget }) {
    const target = data.target;
    const storage = safeStorage();
    const settings = loadSettings(storage);
    const save = loadSave(storage);
    const where = target === 'current' ? { id: getCtx().city.id, name: getCtx().city.name }
      : 'cityId' in target ? { id: target.cityId, name: CITIES.find(c => c.id === target.cityId)?.name ?? '' }
      : { id: target.place.id, name: target.place.name };
    const best = save.bestChain?.[where.id];

    const go = (choice: QuestChoice) => {
      writeSettings(storage, { ...loadSettings(storage), quest: choice });
      if (target === 'current') this.scene.start('run');
      else if ('cityId' in target) this.scene.start('boot', { cityId: target.cityId });
      else this.scene.start('place', { place: target.place });
    };

    const cards: { choice: QuestChoice; title: string; blurb: string }[] = [
      { choice: 'classic', title: STRINGS.questClassic, blurb: STRINGS.questClassicBlurb },
      { choice: 'batch', title: STRINGS.questBatch, blurb: STRINGS.questBatchBlurb },
      { choice: 'combo', title: STRINGS.questCombo, blurb: best ? `${STRINGS.questComboBlurb} ${STRINGS.bestChain(best)}` : STRINGS.questComboBlurb },
      { choice: 'fight', title: STRINGS.questFight, blurb: STRINGS.questFightBlurb },
      { choice: 'surprise', title: STRINGS.questSurprise, blurb: STRINGS.questSurpriseBlurb },
    ];
    const W = this.scale.width, H = this.scale.height, cx = W / 2;
    const panelW = Math.min(440, W - 32);
    const cardH = 72;
    let y = Math.max(20, (H - (90 + cards.length * (cardH + 12) + 40)) / 2);
    this.add.text(cx, y, STRINGS.chooseQuest, { fontFamily: FONT, fontSize: '28px', color: '#ff7a1a', fontStyle: 'bold' }).setOrigin(0.5, 0).setStroke('#7a3200', 5);
    y += 42;
    this.add.text(cx, y, where.name, { fontFamily: FONT, fontSize: '16px', color: '#5d4037' }).setOrigin(0.5, 0);
    y += 40;
    for (const c of cards) {
      const picked = c.choice === settings.quest;
      const card = this.add.rectangle(cx, y + cardH / 2, panelW, cardH, picked ? 0xfff3e0 : 0xffffff, 0.97)
        .setStrokeStyle(picked ? 3 : 2, picked ? 0xff7a1a : 0xd7c4a3).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + 12, c.title, { fontFamily: FONT, fontSize: '19px', color: '#222', fontStyle: 'bold' });
      this.add.text(left, y + 40, c.blurb, { fontFamily: FONT, fontSize: '13px', color: '#6d6d6d', wordWrap: { width: panelW - 32 } });
      card.on('pointerdown', () => go(c.choice));
      y += cardH + 12;
    }
    const back = this.add.text(cx, y + 10, STRINGS.back, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.scene.start('menu'));
    this.input.keyboard?.once('keydown-ENTER', () => go(settings.quest));
    this.input.keyboard?.once('keydown-ESC', () => this.scene.start('menu'));
    const relayout = () => this.scene.restart(data);
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }
}
