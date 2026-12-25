import Phaser from 'phaser';
import { nextName } from '../game/breakthroughTrip';
import { loadSave, loadSettings, writeSettings, type QuestChoice } from '../game/save';
import { hqAt } from '../game/bossKinds';
import { raidFits } from '../game/raid/layout';
import { STRINGS } from '../strings';
import { getCtx, safeStorage } from './context';
import { GROUPS, groupOf, needsSkill, playScene, type GroupId } from './menuModel';
import { cityNameOf } from './MenuScene';
import { useList } from './look3d';
import { pickerLayout } from './pickerLayout';
import { tapGuard } from './tapGuard';

const FONT = 'system-ui, -apple-system, sans-serif';
const GROUP_TITLE: Record<GroupId, string> = { deliveries: `🛵 ${STRINGS.deliveries}`, battle: `⚔️ ${STRINGS.battle}`, battle2d: `🗺️ ${STRINGS.battle2d}`, challenges: `🏁 ${STRINGS.challenges}` };

/**
 * Pick a game from one group (Deliveries, Battle, Battle 2D, Challenges), then the city — or, from the results screen
 * (`current`), play it again right here. Defend the castle asks for a skill first (SkillScene). Breakthrough has its own trip and skips the city.
 */
export class QuestScene extends Phaser.Scene {
  constructor() { super('quest'); }

  create(data: { group?: GroupId; target?: 'current' }) {
    const storage = safeStorage();
    const settings = loadSettings(storage);
    const save = loadSave(storage);
    const current = data.target === 'current';
    const group = data.group ?? groupOf(settings.quest, settings.flatBattles);
    const here = current ? getCtx().city : null;
    const best = here ? save.bestChain?.[here.id] : undefined;
    const run = save.breakthrough;

    const go = (choice: QuestChoice) => {
      if (!needsSkill(choice)) useList(storage, group, choice);   // (else once the skill is picked)
      if (choice === 'breakthrough') { this.scene.stop('run'); this.scene.start('breakthrough', {}); return; }
      if (needsSkill(choice)) { this.scene.start('skill', { quest: choice, group, target: data.target }); return; }
      writeSettings(storage, { ...loadSettings(storage), quest: choice });
      this.scene.start(current ? playScene(choice) : 'cities');
    };

    const info: Record<QuestChoice, { title: string; blurb: string }> = {
      classic: { title: STRINGS.questClassic, blurb: STRINGS.questClassicBlurb },
      batch: { title: STRINGS.questBatch, blurb: STRINGS.questBatchBlurb },
      combo: { title: STRINGS.questCombo, blurb: best ? `${STRINGS.questComboBlurb} ${STRINGS.bestChain(best)}` : STRINGS.questComboBlurb },
      taxi: { title: STRINGS.questTaxi, blurb: STRINGS.questTaxiBlurb },
      surprise: { title: STRINGS.questSurprise, blurb: STRINGS.questSurpriseBlurb },
      fight: { title: STRINGS.questFight, blurb: STRINGS.questFightBlurb },
      survival: { title: STRINGS.questSurvival, blurb: STRINGS.questSurvivalBlurb },
      sky: { title: STRINGS.questSky, blurb: STRINGS.questSkyBlurb },
      breakthrough: { title: `🚩 ${STRINGS.breakthrough}`, blurb: run ? STRINGS.btContinue(run.stage, nextName(run.next, cityNameOf(save))) : STRINGS.breakthroughSub },
      raid: { title: STRINGS.questRaid, blurb: (save.raidLevel ?? 1) > 1 ? `${STRINGS.raidLevel(save.raidLevel!)} · ${STRINGS.hqName[hqAt(save.raidLevel!)]}. ${STRINGS.questRaidBlurb}` : STRINGS.questRaidBlurb },
      race: { title: STRINGS.questRace, blurb: STRINGS.questRaceBlurb },
      pup: { title: STRINGS.questPup, blurb: STRINGS.questPupBlurb },
    };
    // From a finished run, Breakthrough (its own trip) isn't offered as "play here again".
    const cards = GROUPS[group].filter(c => !(current && (c === 'breakthrough' || (c === 'raid' && !raidFits(getCtx()))))).map(choice => ({ choice, ...info[choice] }));
    const W = this.scale.width, H = this.scale.height, cx = W / 2;
    const { tap } = tapGuard(this.input);
    const panelW = Math.min(440, W - 32);
    // Short phones get smaller cards so every game and the Back link fit.
    const { cardH, gap, top, headerH, compact, blurbLines } = pickerLayout(H, cards.length);
    const slim = headerH < 82;
    let y = top - headerH;
    this.add.text(cx, y, GROUP_TITLE[group], { fontFamily: FONT, fontSize: slim ? '22px' : '28px', color: '#ff7a1a', fontStyle: 'bold' }).setOrigin(0.5, 0).setStroke('#7a3200', 5);
    this.add.text(cx, y + (slim ? 28 : 42), here ? here.name : STRINGS.chooseGame, { fontFamily: FONT, fontSize: slim ? '13px' : '16px', color: '#5d4037' }).setOrigin(0.5, 0);
    y = top;
    for (const c of cards) {
      const picked = c.choice === settings.quest;
      const card = this.add.rectangle(cx, y + cardH / 2, panelW, cardH, picked ? 0xfff3e0 : 0xffffff, 0.97)
        .setStrokeStyle(picked ? 3 : 2, picked ? 0xff7a1a : 0xd7c4a3).setInteractive({ useHandCursor: true });
      const left = cx - panelW / 2 + 16;
      this.add.text(left, y + (compact ? 5 : 12), c.title, { fontFamily: FONT, fontSize: compact ? '16px' : '19px', color: '#222', fontStyle: 'bold' });
      // Compact cards cut long blurbs to what fits, so text never spills onto the next card.
      this.add.text(left, y + (compact ? 23 : 40), c.blurb, { fontFamily: FONT, fontSize: compact ? '11.5px' : '13px', color: '#6d6d6d', wordWrap: { width: panelW - 32 }, maxLines: blurbLines });
      tap(card, () => go(c.choice));
      y += cardH + gap;
    }
    const back = this.add.text(cx, y + (slim ? 4 : 10), STRINGS.back, { fontFamily: FONT, fontSize: '15px', color: '#5d4037' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    const toMenu = () => { this.scene.stop('run'); this.scene.start('menu'); };
    tap(back, toMenu);
    const pick = GROUPS[group].includes(settings.quest) ? settings.quest : cards[0].choice;
    this.input.keyboard?.once('keydown-ENTER', () => go(pick));
    this.input.keyboard?.once('keydown-ESC', toMenu);
    const relayout = () => this.scene.restart(data);
    this.scale.once('resize', relayout);
    this.events.once('shutdown', () => this.scale.off('resize', relayout));
  }
}
