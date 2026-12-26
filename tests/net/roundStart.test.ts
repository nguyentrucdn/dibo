import { describe, expect, it } from 'vitest';
import { memoryNetwork, type Link } from '../../src/net/link';
import type { LobbyState, StartMsg } from '../../src/net/protocol';
import { waitForRound } from '../../src/net/roundStart';
import { GuestSession, HostSession, type RejectReason } from '../../src/net/session';
import type { MapData } from '../../src/map/types';

const CODE = 'HAVOC-7KQ';
const MAP: MapData = { center: { lat: 38.71, lon: -9.13 }, bounds: { w: 900, h: 700 }, roads: [], areas: [], pois: [{ name: 'Sé "do" Lisboa 🍜' }] } as unknown as MapData;

function anywhereLobby(): LobbyState {
  return {
    code: CODE, place: { kind: 'place', place: { id: 'lx', name: 'Alfama', lat: 38.71, lon: -9.13 } }, mode: 'coop',
    players: [{ id: 'h', name: 'Truc', role: 'defender', host: true }], started: false,
  };
}

/**
 * A guest link whose wire dies without the host hearing about it (a phone switching apps): closing it only tells the
 * guest's side. The host keeps the dead link until it times out, as over PeerJS.
 */
function silentlyDying(real: Link): Link & { die(): void } {
  const closed: (() => void)[] = [];
  let dead = false;
  const die = () => { if (!dead) { dead = true; closed.forEach(cb => cb()); } };
  return {
    send: m => { if (!dead) real.send(m); },
    onMessage: cb => real.onMessage(m => { if (!dead) cb(m); }),
    onClose: cb => { if (dead) cb(); else closed.push(cb); },
    close: die,
    die,
  };
}

describe('waitForRound (the guest lobby, once the host starts)', () => {
  it('a city round is ready on the start message', () => {
    const net = memoryNetwork();
    const host = new HostSession(net.host(CODE)!, { ...anywhereLobby(), place: { kind: 'city', id: 'hanoi' } });
    const guest = new GuestSession(net.join(CODE), 'Minh', 'm');
    let ready: [StartMsg, MapData | undefined] | null = null;
    waitForRound(guest, { progress: () => {}, ready: (s, m) => { ready = [s, m]; }, fail: () => {} });
    const start = host.start(7);
    expect(ready).toEqual([start, undefined]);
  });

  it('an Anywhere round is ready once every piece of the map is in', () => {
    const net = memoryNetwork();
    const host = new HostSession(net.host(CODE)!, anywhereLobby());
    const guest = new GuestSession(net.join(CODE), 'Minh', 'm');
    const pct: number[] = [];
    let ready: [StartMsg, MapData | undefined] | null = null;
    waitForRound(guest, { progress: p => pct.push(p), ready: (s, m) => { ready = [s, m]; }, fail: () => {} });
    const start = host.start(7);
    host.shareMap(JSON.stringify(MAP));
    expect(ready).toEqual([start, MAP]);
  });
});

describe('a guest who comes back after the start (finding 3)', () => {
  it('gets the start and the map again, and its round begins', () => {
    const net = memoryNetwork();
    const host = new HostSession(net.host(CODE)!, anywhereLobby());
    const wire = silentlyDying(net.join(CODE)!);
    const guest = new GuestSession(wire, 'Minh', 'm');
    let ready: [StartMsg, MapData | undefined] | null = null;
    let failed = false;
    waitForRound(guest, { progress: () => {}, ready: (s, m) => { ready = [s, m]; }, fail: () => { failed = true; } });
    let dropped = false;
    guest.onDrop(() => { dropped = true; });

    wire.die(); // the guest's phone went to sleep in the lobby; the host hasn't noticed
    expect(dropped).toBe(true);
    const start = host.start(7); // ...and starts while the guest is away
    host.shareMap(JSON.stringify(MAP));
    expect(ready).toBeNull();

    guest.reconnect(net.join(CODE)); // the guest's lobby wins the connection back
    expect(ready).toEqual([start, MAP]);
    expect(failed).toBe(false);
    expect(host.state.players.map(p => p.id)).toEqual(['h', 'm']);
  });

  it('a new player still hears "started"', () => {
    const net = memoryNetwork();
    const host = new HostSession(net.host(CODE)!, anywhereLobby());
    new GuestSession(net.join(CODE), 'Minh', 'm');
    host.start(7);
    const late = new GuestSession(net.join(CODE), 'Lan', 'l');
    let why: RejectReason | null = null;
    late.onReject(r => { why = r; });
    expect(why).toBe('started');
  });
});
