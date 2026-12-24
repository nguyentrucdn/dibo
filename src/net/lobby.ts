import type { Role } from '../game/battle/types';
import { PARTY } from '../game/raid/party';
import { cleanName } from '../game/save';
import type { LobbyState } from './protocol';

export const MAX_PLAYERS = 8;
/** Destroy the HQ takes fewer. */
export const mostPlayers = (mode: LobbyState['mode']): number => (mode === 'raid' ? PARTY.most : MAX_PLAYERS);

/** "An" if free, else "An 2", "An 3"... (ignoring the player's own entry). */
function uniqueName(s: LobbyState, id: string, name: string): string {
  const taken = new Set(s.players.filter(p => p.id !== id).map(p => p.name));
  if (!taken.has(name)) return name;
  let n = 2;
  while (taken.has(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

/** The side a newcomer goes to: everyone is on one side in co-op and Destroy the HQ; in versus the smaller side (defenders on a tie). */
function sideFor(s: LobbyState): Role {
  if (s.mode !== 'versus') return 'defender';
  const attackers = s.players.filter(p => p.role === 'attacker').length;
  return attackers < s.players.length - attackers ? 'attacker' : 'defender';
}

/**
 * Add a player. Someone already in the lobby (same id) changes nothing. `role` puts a returning player back on
 * the side they had (co-op ignores it).
 */
export function lobbyJoin(s: LobbyState, id: string, name: string, role?: Role): LobbyState | { reject: 'full' | 'started' } {
  if (s.players.some(p => p.id === id)) return s;
  if (s.started) return { reject: 'started' };
  if (s.players.length >= mostPlayers(s.mode)) return { reject: 'full' };
  const side = s.mode !== 'versus' ? 'defender' : role ?? sideFor(s);
  return { ...s, players: [...s.players, { id, name: uniqueName(s, id, name), role: side, host: false }] };
}

export function lobbyLeave(s: LobbyState, id: string): LobbyState {
  return s.players.some(p => p.id === id) ? { ...s, players: s.players.filter(p => p.id !== id) } : s;
}

/** Move a player to the other side (versus, before the start only). */
export function lobbySwitch(s: LobbyState, id: string): LobbyState {
  if (s.mode !== 'versus' || s.started || !s.players.some(p => p.id === id)) return s;
  return { ...s, players: s.players.map(p => (p.id === id ? { ...p, role: p.role === 'defender' ? 'attacker' : 'defender' } : p)) };
}

/**
 * A player changes their name (before the start only): cleaned like the name setting (trimmed, 1–12 characters,
 * otherwise ignored) and numbered if someone else has it, like joins. Nothing changes returns the same state.
 */
export function lobbyRename(s: LobbyState, id: string, name: string): LobbyState {
  const clean = cleanName(name);
  const me = s.players.find(p => p.id === id);
  if (s.started || !clean || !me) return s;
  const next = uniqueName(s, id, clean);
  if (next === me.name) return s;
  return { ...s, players: s.players.map(p => (p.id === id ? { ...p, name: next } : p)) };
}

/** At least 2 players; in versus at least one on each side. */
export function canStart(s: LobbyState): boolean {
  if (s.started || s.players.length < 2) return false;
  if (s.mode !== 'versus') return true;
  return s.players.some(p => p.role === 'defender') && s.players.some(p => p.role === 'attacker');
}
