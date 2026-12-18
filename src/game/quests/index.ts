import { batch } from './batch';
import { classic } from './classic';
import { combo } from './combo';
import { fight } from './fight';
import type { QuestDef, QuestKind } from './types';

export const QUESTS: Record<QuestKind, QuestDef> = { classic, batch, combo, fight };
export type { QuestDef, QuestEnv, QuestKind, QuestResult, QuestState, Stop, ArriveEffect } from './types';
