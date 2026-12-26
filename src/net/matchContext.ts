import type { SavedPlace } from '../game/save';
import type { Hub, Link } from './link';
import type { StartMsg } from './protocol';
import type { GuestSession, HostSession } from './session';

/** A match with friends, handed from the lobby to the game: who I am, my session, how it starts, and everyone's names. */
export type MatchCtx = {
  role: 'host' | 'guest';
  me: string;
  session: HostSession | GuestSession;
  start: StartMsg;
  names: Record<string, string>;
  /** Destroy the HQ: how a guest whose connection drops gets back in. */
  rejoin?: () => Promise<Link | null>;
  /** And how the host gets its code back when that is lost, so they can. */
  rehost?: () => Promise<Hub | null>;
  /** The Anywhere place being played (none for the bundled cities). */
  place?: SavedPlace;
  /** Draw it in 2D (or not), whatever my own battles are played in. */
  flat?: boolean;
  /** The room was made as a 2D game: its rules go by the flat map's sizes, however each of us sees it. */
  flatRoom?: boolean;
};

let match: MatchCtx | null = null;
export const setMatch = (m: MatchCtx): void => { match = m; };
/** The match being played, or null in single player. */
export const getMatch = (): MatchCtx | null => match;
export const clearMatch = (): void => { match = null; };
