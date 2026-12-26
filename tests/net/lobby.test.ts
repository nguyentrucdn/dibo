import { describe, expect, it } from 'vitest';
import { canStart, lobbyJoin, lobbyLeave, lobbyRename, lobbySwitch } from '../../src/net/lobby';
import type { LobbyState } from '../../src/net/protocol';

function lobby(mode: 'coop' | 'versus' = 'versus'): LobbyState {
  return { code: 'HAVOC-7KQ', place: { kind: 'city', id: 'hanoi' }, mode, players: [{ id: 'h', name: 'Truc', role: 'defender', host: true }], started: false };
}

function join(s: LobbyState, id: string, name: string): LobbyState {
  const r = lobbyJoin(s, id, name);
  if ('reject' in r) throw new Error(`rejected: ${r.reject}`);
  return r;
}

describe('lobby', () => {
  it('takes up to 8 players, then says full', () => {
    let s = lobby();
    for (let i = 1; i < 8; i++) s = join(s, `g${i}`, `P${i}`);
    expect(s.players).toHaveLength(8);
    expect(lobbyJoin(s, 'g9', 'Nine')).toEqual({ reject: 'full' });
  });

  it('says started once the match has begun', () => {
    const s = { ...join(lobby(), 'g1', 'Minh'), started: true };
    expect(lobbyJoin(s, 'g2', 'Lan')).toEqual({ reject: 'started' });
  });

  it('versus puts newcomers on the smaller side; co-op keeps everyone defending', () => {
    let s = lobby('versus');
    s = join(s, 'a', 'A');
    expect(s.players.find(p => p.id === 'a')!.role).toBe('attacker');
    s = join(s, 'b', 'B');
    expect(s.players.find(p => p.id === 'b')!.role).toBe('defender');
    s = join(s, 'c', 'C');
    expect(s.players.find(p => p.id === 'c')!.role).toBe('attacker');
    let c = join(join(lobby('coop'), 'a', 'A'), 'b', 'B');
    expect(c.players.every(p => p.role === 'defender')).toBe(true);
    c = lobbySwitch(c, 'a');
    expect(c.players.find(p => p.id === 'a')!.role).toBe('defender');
  });

  it('switches sides in versus, not after start', () => {
    let s = join(lobby(), 'a', 'A');
    s = lobbySwitch(s, 'a');
    expect(s.players.find(p => p.id === 'a')!.role).toBe('defender');
    s = lobbySwitch(s, 'h');
    expect(s.players.find(p => p.id === 'h')!.role).toBe('attacker');
    const started = { ...s, started: true };
    expect(lobbySwitch(started, 'a')).toEqual(started);
  });

  it('leave removes the player', () => {
    const s = lobbyLeave(join(lobby(), 'a', 'A'), 'a');
    expect(s.players.map(p => p.id)).toEqual(['h']);
  });

  it('canStart needs 2+ players, and in versus someone on each side', () => {
    expect(canStart(lobby('coop'))).toBe(false);
    const coop = join(lobby('coop'), 'a', 'A');
    expect(canStart(coop)).toBe(true);
    const vs = join(lobby('versus'), 'a', 'A');
    expect(canStart(vs)).toBe(true);
    expect(canStart(lobbySwitch(vs, 'a'))).toBe(false);
    expect(canStart({ ...coop, started: true })).toBe(false);
  });

  it('Review Focus 3 — duplicate names become "An", "An 2"', () => {
    let s = join(lobby(), 'a', 'An');
    s = join(s, 'b', 'An');
    s = join(s, 'c', 'An');
    expect(s.players.map(p => p.name)).toEqual(['Truc', 'An', 'An 2', 'An 3']);
    s = join(lobbyLeave(s, 'b'), 'd', 'An');
    expect(s.players.find(p => p.id === 'd')!.name).toBe('An 2');
  });

  it('joining again with the same id changes nothing; a remembered side is kept', () => {
    const s = join(lobby(), 'a', 'An');
    expect(join(s, 'a', 'An')).toBe(s);
    const back = lobbyJoin(lobby(), 'a', 'An', 'defender');
    expect('reject' in back ? null : back.players.find(p => p.id === 'a')!.role).toBe('defender');
  });
});

describe('lobbyRename', () => {
  it('renames a player, trimmed', () => {
    const s = lobbyRename(join(lobby(), 'm', 'Minh'), 'm', '  Minnie ');
    expect(s.players.map(p => p.name)).toEqual(['Truc', 'Minnie']);
  });
  it('a taken name gets a number, like joins', () => {
    const s = lobbyRename(join(join(lobby(), 'a', 'An'), 'm', 'Minh'), 'm', 'An');
    expect(s.players.map(p => p.name)).toEqual(['Truc', 'An', 'An 2']);
  });
  it('your own current name is not a clash', () => {
    const s0 = join(lobby(), 'm', 'Minh');
    expect(lobbyRename(s0, 'm', 'Minh')).toBe(s0);
  });
  it('invalid names, unknown players and started games are ignored', () => {
    const s0 = join(lobby(), 'm', 'Minh');
    expect(lobbyRename(s0, 'm', '')).toBe(s0);
    expect(lobbyRename(s0, 'm', '   ')).toBe(s0);
    expect(lobbyRename(s0, 'm', 'x'.repeat(13))).toBe(s0);
    expect(lobbyRename(s0, 'nobody', 'Lan')).toBe(s0);
    const started = { ...s0, started: true };
    expect(lobbyRename(started, 'm', 'Lan')).toBe(started);
  });
  it('the host can rename too', () => {
    expect(lobbyRename(lobby(), 'h', 'Boss').players[0].name).toBe('Boss');
  });
});
