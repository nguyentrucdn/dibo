import type { BodySize } from '../hull';
import type { Vec2 } from '../../map/types';
import type { FightState, MonsterKind } from '../quests/types';

/** solo = the one-player fight quest; coop = everyone defends; versus = defenders against attacker players. */
export type BattleMode = 'solo' | 'coop' | 'versus';
export type Role = 'defender' | 'attacker';

/**
 * One player in a battle. Their pose comes from their own inputs; the battle owns everything else.
 * `respawnSec > 0` = knocked out / waiting to come back. breakIns, squashes, squashCooldownSec, hp and look are attacker fields.
 * skillCooldownSec / skillSec: an attacker's skill recharging / still running. stunSec: a tank that can't fire; stuckSec: one webbed in place.
 */
export type BattlePlayer = {
  id: string; name: string; role: Role; pos: Vec2; heading: number;
  hearts: number; weapon: number; zaps: number; cooldownSec: number; invulnSec: number; respawnSec: number;
  breakIns: number; squashes: number; squashCooldownSec: number; hp: number; look: MonsterKind | null;
  skillCooldownSec: number; skillSec: number; stunSec: number; stuckSec: number;
  /** Host only: where a frog player's leap lands (worked out at take-off, so a lagging pose can't move it). */
  leapTo?: Vec2;
  /** Its body for hits, if not the usual. */
  body?: BodySize;
};

/** What a player sends each step: where they are, which way they face, and whether they fire. */
export type PlayerInput = { pos: Vec2; heading: number; fire: boolean; skill?: boolean };

/** A slime's goo puddle: tanks inside it drive at half speed until it dries up. */
export type Puddle = { pos: Vec2; ttl: number };

/** A spider's web in flight: a tank it hits is stuck for a moment; buildings stop it. */
export type Web = { pos: Vec2; dir: Vec2; leftM: number };

/** The whole battle as plain data, so the host can run it and send it to everyone. */
export type Battle = FightState & {
  mode: BattleMode;
  players: BattlePlayer[];
  breakIns: number;
  /** Goo puddles left by slime attackers (the oldest go first past the cap). */
  puddles: Puddle[];
  /** Spider webs in flight. */
  webs: Web[];
  /** This wave's boss hasn't come out yet (set when a boss wave starts, cleared once it spawns). */
  bossDue: boolean;
  over: false | 'complete' | 'overrun' | 'defeated' | 'timeout' | 'attackersWin' | 'defendersWin';
  /** Counts down in co-op and versus; in solo the run loop owns the quest clock. */
  timeLeftSec: number;
  /** Random state, advanced by takeRng. */
  seed: number;
};
