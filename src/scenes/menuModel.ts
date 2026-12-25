import { nextName } from '../game/breakthroughTrip';
import { fmtTime } from '../game/quests/race';
import type { QuestKind } from '../game/quests/types';
import type { QuestChoice, SaveData } from '../game/save';
import { STRINGS, points } from '../strings';

export type GroupId = 'deliveries' | 'battle' | 'challenges';
export type TileId = GroupId | 'friends' | 'records';

/** The games under each tile: deliveries, fighting, and the odd city challenges. */
export const GROUPS: Record<GroupId, QuestChoice[]> = {
  deliveries: ['classic', 'batch', 'combo', 'taxi', 'surprise'],
  battle: ['fight', 'survival', 'sky', 'breakthrough', 'raid'],
  challenges: ['race', 'pup'],
};
export const groupOf = (kind: QuestChoice): GroupId =>
  (Object.keys(GROUPS) as GroupId[]).find(g => GROUPS[g].includes(kind)) ?? 'deliveries';
/** The scene a game is played in. */
export const playScene = (c: QuestChoice): 'run' | 'sky' => (c === 'sky' ? 'sky' : 'run');
/** Games drawn at street level in 3D: all but 3D Survival, which flies over the city in its own screen. */
export const atStreetLevel = (k: QuestKind): boolean => k !== 'sky';
/** Those seen from higher up, with a radar rather than a mini-map. */
export const isBattle = (k: QuestKind): boolean => k === 'fight' || k === 'survival' || k === 'breakthrough' || k === 'raid';
/** Games that ask for a skill before the city (Breakthrough asks after its vehicle; in Survival and Destroy the HQ you collect one). */
export const needsSkill = (c: QuestChoice): c is 'fight' => c === 'fight';
export type Tile = { id: TileId; icon: string; title: string; sub: string };

/** The home screen's modes, each with a live subtitle (what's in progress, or what it is). */
export function menuTiles(s: SaveData, cityName: (id: string) => string): Tile[] {
  const run = s.breakthrough, best = s.breakthroughBest;
  return [
    { id: 'deliveries', icon: '🛵', title: STRINGS.deliveries, sub: STRINGS.deliveriesSub },
    {
      id: 'battle', icon: '⚔️', title: STRINGS.battle,
      // A Breakthrough run in progress (or your best) is the news here.
      sub: run ? `🚩 ${STRINGS.btContinue(run.stage, nextName(run.next, cityName))}` : best ? `🚩 ${STRINGS.btBest(best.stages, best.zaps)}` : STRINGS.battleSub,
    },
    { id: 'challenges', icon: '🏁', title: STRINGS.challenges, sub: STRINGS.challengesSub },
    { id: 'friends', icon: '👥', title: STRINGS.playWithFriends, sub: STRINGS.playWithFriendsSub },
    { id: 'records', icon: '🏆', title: STRINGS.records, sub: STRINGS.recordsSub },
  ];
}

export type RecordRow = { label: string; value: string; header?: boolean };

/** Every best kept in the save: Breakthrough, then each city's explored share and best runs. Empty: none yet. */
export function recordRows(s: SaveData, cityName: (id: string) => string): RecordRow[] {
  const rows: RecordRow[] = [];
  if (s.breakthroughBest) rows.push({ label: `🚩 ${STRINGS.breakthrough}`, value: STRINGS.recBreakthrough(s.breakthroughBest.stages, s.breakthroughBest.zaps) });
  if (s.raidLevel) rows.push({ label: `💥 ${STRINGS.questRaid}`, value: STRINGS.raidLevel(s.raidLevel) });
  const ids = new Set([
    ...Object.entries(s.explored ?? {}).filter(([, v]) => v > 0).map(([k]) => k),
    ...Object.keys(s.survivalBest ?? {}), ...Object.keys(s.survivalHigh ?? {}), ...Object.keys(s.skyHigh ?? {}), ...Object.keys(s.raidBest ?? {}), ...Object.keys(s.bestChain ?? {}), ...Object.keys(s.raceBest ?? {}),
  ]);
  for (const id of [...ids].sort((a, b) => cityName(a).localeCompare(cityName(b)))) {
    rows.push({ label: cityName(id), value: '', header: true });
    const ex = s.explored?.[id];
    if (ex) rows.push({ label: STRINGS.recExplored, value: `${ex < 10 ? Math.round(ex * 10) / 10 : Math.round(ex)}%` });
    const hi = s.survivalHigh?.[id];
    if (hi !== undefined) rows.push({ label: STRINGS.recSurvivalHigh, value: points(hi) });
    const sv = s.survivalBest?.[id];
    if (sv !== undefined) rows.push({ label: STRINGS.recSurvival, value: fmtTime(sv) });
    const sk = s.skyHigh?.[id];
    if (sk !== undefined) rows.push({ label: STRINGS.recSkyHigh, value: points(sk) });
    const rd = s.raidBest?.[id];
    if (rd !== undefined) rows.push({ label: STRINGS.recRaid, value: fmtTime(rd) });
    const ch = s.bestChain?.[id];
    if (ch !== undefined) rows.push({ label: STRINGS.recChain, value: String(ch) });
    const rc = s.raceBest?.[id];
    if (rc) rows.push({ label: STRINGS.recRace, value: fmtTime(rc.timeSec) });
  }
  return rows;
}
