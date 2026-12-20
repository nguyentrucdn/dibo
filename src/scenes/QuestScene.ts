import Phaser from 'phaser';
import { loadSave, loadSettings, writeSettings, type QuestChoice, type SavedPlace } from '../game/save';
import { CITIES } from '../map/cities';
import { STRINGS } from '../strings';
import { getCtx, safeStorage } from './context';
import { pickerLayout } from './pickerLayout';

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
      { choice: 'taxi', title: STRINGS.questTaxi, blurb: STRINGS.questTaxiBlurb },
      { choice: 'pup', title: STRINGS.questPup, blurb: STRINGS.questPupBlurb },
      { choice: 'race', title: STRINGS.questRace, blurb: STRINGS.questRaceBlurb },
      { choice: 'survival', title: STRINGS.questSurvival, blurb: STRINGS.questSurvivalBlurb },
      { choice: 'surprise', title: STRINGS.questSurprise, blurb: STRINGS.questSurpriseBlurb },
    ];
    const W = this.scale.width, H = this.scale.height, cx = W / 2;
    const panelW = Math.min(440, W - 32);
    // Short phones get smaller cards so every quest and the Back link fit.
    const { cardH, gap, top, headerH, compact, blurbLines } = pickerLayout(H, cards.length);
    const slim = headerH < 82;
    let y = top - headerH;
    this.add.text(cx, y, STRINGS.chooseQuest, { fontFamily: FONT, fontSize: slim ? '22px' : '28px', color: '#ff7a1a', fontStyle: 'bold' }).setOrigin(0.5, 0).setStroke('#7a3200', 5);
    this.add.text(cx, y + (slim ? 28 : 42), where.name, { fontFamily: FONT, fontSize: slim ? '13px' : '16px', color: '#5d4037' }).setOrigin(0.5, 0);
    y = top;
    for (const c of cards) {
      const picked = c.choice === settings.quest;
      const card = this.add.rectangle(cx, y + cardH / 2, panelW, cardH, picked ? 0xfff3e0 : 0xffffff, 0.97)
        .setStrokeStyle(picked ? 3 : 2, picked ? 0xff7a1a : 0xd7c4a3).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + (compact ? 5 : 12), c.title, { fontFamily: FONT, fontSize: compact ? '16px' : '19px', color: '#222', fontStyle: 'bold' });
      // Compact cards cut long blurbs to what fits, so text never spills onto the next card.
      this.add.text(left, y + (compact ? 23 : 40), c.blurb, { fontFamily: FONT, fontSize: compact ? '11.5px' : '13px', color: '#6d6d6d', wordWrap: { width: panelW - 32 }, maxLines: blurbLines });
      card.on('pointerdown', () => go(c.choice));
      y += cardH + gap;
    }
    const back = this.add.text(cx, y + (slim ? 4 : 10), STRINGS.back, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    // Back to the city list when you came from it (Deliveries), otherwise the menu.
    const backTo = target !== 'current' && 'cityId' in target ? 'cities' : 'menu';
    back.on('pointerdown', () => this.scene.start(backTo));
    this.input.keyboard?.once('keydown-ENTER', () => go(settings.quest));
    this.input.keyboard?.once('keydown-ESC', () => this.scene.start(backTo));
    const relayout = () => this.scene.restart(data);
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }
}
