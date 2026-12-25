import type { Vec2 } from '../map/types';
import type { EnemyKind } from './enemies';

/**
 * What just happened, for the screen and the speakers only (never read by the game rules): a shooter fired, a shell
 * landed, a beam went live, you were hurt, you fired, a monster popped, a shooter blew up, a shot dinged a shooter,
 * the shield took a hit, an item was collected.
 */
export type Fx =
  | { k: 'fire'; kind: EnemyKind; pos: Vec2; dir: number }
  | { k: 'land'; pos: Vec2 }
  | { k: 'zap'; a: Vec2; b: Vec2 }
  | { k: 'hurt'; pos: Vec2 }
  | { k: 'shoot'; pos: Vec2; dir: number }
  | { k: 'pop'; pos: Vec2 }
  | { k: 'boom'; pos: Vec2 }
  | { k: 'ding'; pos: Vec2 }
  | { k: 'block'; pos: Vec2 }
  | { k: 'pickup'; pos: Vec2 }
  /** Survival: a missile or bomb went off (`r`: blast radius, m), and a missile was launched. */
  | { k: 'blast'; pos: Vec2; r: number }
  | { k: 'launch'; pos: Vec2; dir: number }
  /** The laser burning (`pos`: its end), Tesla's lightning (`pts`: along whom), a drone's shot, and a black hole opening. */
  | { k: 'beam'; pos: Vec2; dir: number }
  | { k: 'arc'; pos: Vec2; pts: Vec2[]; hit: boolean }
  | { k: 'droneShot'; pos: Vec2; dir: number }
  | { k: 'holeOpen'; pos: Vec2 }
  /** The UFO's beam picks something up. */
  | { k: 'lift'; pos: Vec2 }
  /** The Mech lands from a jump. */
  | { k: 'stomp'; pos: Vec2 }
  /** Your goo hit a building (`dir`: the way it was flying). */
  | { k: 'splash'; pos: Vec2; dir: number }
  /** A Rammer starts to rev, and hits something (you, a wall). */
  | { k: 'rev'; pos: Vec2 }
  | { k: 'crunch'; pos: Vec2 }
  /** The Monster hive spits its slime. */
  | { k: 'spit'; pos: Vec2 }
  /** A rocket away, one going off or shot down, and a hit a Shield tower stopped. */
  | { k: 'rocket'; pos: Vec2; dir: number }
  | { k: 'rocketDown'; pos: Vec2 }
  | { k: 'shielded'; pos: Vec2 }
  /** You take off, and touch down again. */
  | { k: 'takeOff'; pos: Vec2 }
  | { k: 'touchDown'; pos: Vec2 }
  /** The ground shakes over a Mole, it bursts out, and a Swamp witch brings a monster back. */
  | { k: 'rumble'; pos: Vec2 }
  | { k: 'burstOut'; pos: Vec2 }
  | { k: 'brewed'; pos: Vec2 }
  /** A Minelayer drops a mine. */
  | { k: 'mineDown'; pos: Vec2 }
  /** A shot off a Beetle's armour, and a Boom bug going off. */
  | { k: 'clonk'; pos: Vec2 }
  | { k: 'bugBlast'; pos: Vec2 }
  /** A boss or giant arrives, a boss changes phase, one falls (`dir`: away from you). */
  | { k: 'bigIn'; pos: Vec2; kind: EnemyKind }
  | { k: 'bossPhase'; pos: Vec2 }
  /** Destroy the HQ: the dome goes down. */
  | { k: 'domeDown'; pos: Vec2 }
  | { k: 'bigDown'; pos: Vec2; kind: EnemyKind; boss: boolean }
  /** Abilities: a dash, a Deflect going up and something it stopped, an EMP (`r`: its reach, m), a decoy dropped and popped. */
  | { k: 'dash'; pos: Vec2; dir: number }
  | { k: 'deflect'; pos: Vec2 }
  | { k: 'bounce'; pos: Vec2 }
  | { k: 'emp'; pos: Vec2; r: number }
  | { k: 'decoy'; pos: Vec2 }
  | { k: 'decoyPop'; pos: Vec2 };

/** At most this many are kept (if nobody drains the list, it doesn't grow). */
export const FX_CAP = 64;

export function pushFx(list: Fx[], e: Fx): void {
  list.push(e);
  if (list.length > FX_CAP) list.splice(0, list.length - FX_CAP);
}
