import { BREAK_INS_TO_WIN, FIGHT_TIME_SEC, SKILL_OF, WAVES } from '../game/battle/battle';
import type { BattlePlayer } from '../game/battle/types';
import type { MonsterKind } from '../game/quests/types';
import { STRINGS } from '../strings';
import type { DrawnBattle, Results } from './protocol';

/** What the HUD shows a player in a match: the task line and their own badge. */
export function matchHud(view: DrawnBattle, me: string): { task: string; badge: string } {
  const p = view.players.find(x => x.id === me);
  if (!p) return { task: '', badge: '' };
  const badge = p.role === 'attacker' ? STRINGS.mpAttackerBadge(p.breakIns, p.squashes, p.hp) : STRINGS.fightBadge(p.zaps, p.hearts, p.weapon);
  if (p.respawnSec > 0) return { task: STRINGS.mpBackIn(Math.ceil(p.respawnSec)), badge };
  const task = view.mode === 'versus'
    ? `${STRINGS.mpBreakIns(view.breakIns, BREAK_INS_TO_WIN)} · ${p.role === 'attacker' ? STRINGS.mpAttackLine : STRINGS.mpDefendLine}`
    : STRINGS.fightWave(view.wave + 1, WAVES.length);
  return { task, badge };
}

/** An attacker's action button: its skill's name, or the seconds left while it recharges. `look` covers the wait before the first snapshot. */
export function skillButton(me: BattlePlayer | null, look: MonsterKind | null = me?.look ?? null): string {
  const kind = me?.look ?? look ?? 'zombie';
  if (me && me.skillCooldownSec > 0) return `${Math.ceil(me.skillCooldownSec)}s`;
  return STRINGS.mpSkill[SKILL_OF[kind]];
}

/**
 * The match clock as the HUD shows it; `urgent` turns it red. Before the first snapshot (the host may wait up to 20 s
 * for everyone) the round hasn't begun: show its full time, in the normal colour.
 */
export function matchClock(view: DrawnBattle | null): { text: string; urgent: boolean } {
  const left = view?.timeLeftSec ?? FIGHT_TIME_SEC;
  return { text: `${Math.ceil(left)}s`, urgent: left < 15 };
}

type Ranked = Results['players'][number];
const versusScore = (p: Ranked) => (p.role === 'attacker' ? p.breakIns * 10 + p.squashes : p.zaps);
/** Highest first; ties keep player order. */
const byScore = (ps: Ranked[], score: (p: Ranked) => number) => ps.map((p, i) => ({ p, i })).sort((a, b) => score(b.p) - score(a.p) || a.i - b.i).map(x => x.p);

/**
 * The results list. Co-op: everyone ranked by monsters zapped. Versus: the winning team first, then the other, each
 * under its heading and ranked by score. The MVP and "(you)" are marked.
 */
export function rankLines(r: Results, me = ''): string[] {
  if (r.mode !== 'versus') return byScore(r.players, p => p.zaps).map((p, i) => STRINGS.mpRankCoop(i + 1, p.name, p.id === me, p.zaps, p.mvp));
  const teams: ('defender' | 'attacker')[] = r.winner === 'attackers' ? ['attacker', 'defender'] : ['defender', 'attacker'];
  const out: string[] = [];
  for (const role of teams) {
    const ps = byScore(r.players.filter(p => p.role === role), versusScore);
    if (!ps.length) continue;
    out.push(role === 'attacker' ? STRINGS.mpAttackers : STRINGS.mpDefenders);
    for (const p of ps) {
      out.push(role === 'attacker'
        ? STRINGS.mpRankAttacker(p.name, p.id === me, p.breakIns, p.squashes, p.mvp)
        : STRINGS.mpRankDefender(p.name, p.id === me, p.zaps, p.mvp));
    }
  }
  return out;
}

/** The results heading, and whether my side won (co-op: everyone wins or loses together). */
export function resultTitle(r: Results, me: string): { title: string; won: boolean } {
  const mine = r.players.find(p => p.id === me)?.role ?? 'defender';
  switch (r.winner) {
    case 'castle': return { title: STRINGS.mpCastleSaved, won: true };
    case 'monsters': return { title: STRINGS.mpBrokeIn, won: false };
    case 'defenders': return { title: STRINGS.mpDefendersWin, won: mine === 'defender' };
    case 'attackers': return { title: STRINGS.mpAttackersWin, won: mine === 'attacker' };
  }
}
