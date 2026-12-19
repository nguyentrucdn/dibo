import type { Vec2 } from '../../map/types';
import type { FightState, MonsterKind } from '../quests/types';

/** solo = the one-player fight quest; coop = everyone defends; versus = defenders against attacker players. */
export type BattleMode = 'solo' | 'coop' | 'versus';
export type Role = 'defender' | 'attacker';

/**
 * One player in a battle. Their pose comes from their own inputs; the battle owns everything else.
 * `respawnSec > 0` = knocked out / waiting to come back. breakIns, squashes, squashCooldownSec, hp and look are attacker fields.
 */
export type BattlePlayer = {
  id: string; name: string; role: Role; pos: Vec2; heading: number;
  hearts: number; weapon: number; zaps: number; cooldownSec: number; invulnSec: number; respawnSec: number;
  breakIns: number; squashes: number; squashCooldownSec: number; hp: number; look: MonsterKind | null;
};

/** What a player sends each step: where they are, which way they face, and whether they fire. */
export type PlayerInput = { pos: Vec2; heading: number; fire: boolean };

/** The whole battle as plain data, so the host can run it and send it to everyone. */
export type Battle = FightState & {
  mode: BattleMode;
  players: BattlePlayer[];
  breakIns: number;
  /** This wave's boss hasn't come out yet (set when a boss wave starts, cleared once it spawns). */
  bossDue: boolean;
  over: false | 'complete' | 'overrun' | 'defeated' | 'timeout' | 'attackersWin' | 'defendersWin';
  /** Counts down in co-op and versus; in solo the run loop owns the quest clock. */
  timeLeftSec: number;
  /** Random state, advanced by takeRng. */
  seed: number;
};
