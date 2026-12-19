import type { SavedPlace } from '../game/save';
import type { StartMsg } from './protocol';
import type { GuestSession, HostSession } from './session';

/** A match with friends, handed from the lobby to the game: who I am, my session, how it starts, and everyone's names. */
export type MatchCtx = {
  role: 'host' | 'guest';
  me: string;
  session: HostSession | GuestSession;
  start: StartMsg;
  names: Record<string, string>;
  /** The Anywhere place being played (none for the bundled cities). */
  place?: SavedPlace;
};

let match: MatchCtx | null = null;
export const setMatch = (m: MatchCtx): void => { match = m; };
/** The match being played, or null in single player. */
export const getMatch = (): MatchCtx | null => match;
export const clearMatch = (): void => { match = null; };
