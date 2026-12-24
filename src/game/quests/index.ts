import { batch } from './batch';
import { classic } from './classic';
import { combo } from './combo';
import { fight } from './fight';
import { taxi } from './taxi';
import { pup } from './pup';
import { race } from './race';
import { survival } from './survival';
import { raid } from './raidQuest';
import { breakthrough } from './breakthroughQuest';
import { sky } from './sky';
import type { QuestDef, QuestKind } from './types';

export const QUESTS: Record<QuestKind, QuestDef> = { classic, batch, combo, fight, taxi, pup, race, survival, breakthrough, raid, sky };
export type { QuestDef, QuestEnv, QuestKind, QuestResult, QuestState, Stop, ArriveEffect } from './types';
