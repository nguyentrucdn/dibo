import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryNetwork, type Link } from '../../src/net/link';
import { waitForWelcome, type JoinOutcome } from '../../src/net/joinWait';
import type { LobbyState, Msg } from '../../src/net/protocol';
import { GuestSession, HostSession } from '../../src/net/session';

const CODE = 'HAVOC-7KQ';
const lobby = (): LobbyState => ({ code: CODE, place: { kind: 'city', id: 'hanoi' }, mode: 'coop', players: [{ id: 'h', name: 'Truc', role: 'defender', host: true }], started: false });

/** A guest whose host end we drive by hand (no HostSession answering). */
function silentHost() {
  const net = memoryNetwork();
  const hub = net.host(CODE)!;
  let hostEnd: Link | null = null;
  hub.onConnect(l => { hostEnd = l; });
  const guest = new GuestSession(net.join(CODE), 'Minh', 'm');
  return { guest, hostEnd: () => hostEnd!, net };
}

describe('waiting to be let in', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('welcome settles once as "welcome"', () => {
    const net = memoryNetwork();
    new HostSession(net.host(CODE)!, lobby());
    const got: JoinOutcome[] = [];
    waitForWelcome(new GuestSession(net.join(CODE), 'Minh', 'm'), o => got.push(o));
    vi.advanceTimersByTime(60_000);
    expect(got).toEqual(['welcome']);
  });

  it('a reject settles with its reason', () => {
    const { guest, hostEnd } = silentHost();
    const got: JoinOutcome[] = [];
    waitForWelcome(guest, o => got.push(o));
    hostEnd().send({ t: 'reject', reason: 'full' } as Msg);
    expect(got).toEqual(['full']);
  });

  it('no link at all settles as unreachable', () => {
    const got: JoinOutcome[] = [];
    waitForWelcome(new GuestSession(null, 'Minh', 'm'), o => got.push(o));
    expect(got).toEqual(['unreachable']);
  });

  it('the link dropping before the welcome settles as unreachable', () => {
    const { guest, net } = silentHost();
    const got: JoinOutcome[] = [];
    waitForWelcome(guest, o => got.push(o));
    net.drop(CODE);
    expect(got).toEqual(['unreachable']);
  });

  it('the host leaving before the welcome settles as hostLeft', () => {
    const { guest, hostEnd } = silentHost();
    const got: JoinOutcome[] = [];
    waitForWelcome(guest, o => got.push(o));
    hostEnd().send({ t: 'hostLeft' });
    expect(got).toEqual(['hostLeft']);
  });

  it('no answer within the timeout settles as unreachable, and only once', () => {
    const { guest, hostEnd } = silentHost();
    const got: JoinOutcome[] = [];
    waitForWelcome(guest, o => got.push(o), 12_000);
    vi.advanceTimersByTime(11_999);
    expect(got).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(got).toEqual(['unreachable']);
    hostEnd().send({ t: 'reject', reason: 'full' } as Msg);
    expect(got).toEqual(['unreachable']);
  });

  it('cancel stops it settling', () => {
    const { guest } = silentHost();
    const got: JoinOutcome[] = [];
    const cancel = waitForWelcome(guest, o => got.push(o), 1000);
    cancel();
    vi.advanceTimersByTime(5000);
    expect(got).toEqual([]);
  });
});
