import { describe, expect, it } from 'vitest';
import { memoryNetwork } from '../../src/net/link';
import { GuestSession, HostSession, tabId } from '../../src/net/session';
import { PROTOCOL_VERSION, type LobbyState, type Msg } from '../../src/net/protocol';

const CODE = 'HAVOC-7KQ';

function lobby(mode: 'coop' | 'versus' = 'versus'): LobbyState {
  return { code: CODE, place: { kind: 'city', id: 'hanoi' }, mode, players: [{ id: 'h', name: 'Truc', role: 'defender', host: true }], started: false };
}

function setup(mode: 'coop' | 'versus' = 'versus') {
  const net = memoryNetwork();
  const host = new HostSession(net.host(CODE)!, lobby(mode));
  const guest = (id: string, name: string) => new GuestSession(net.join(CODE), name, id);
  return { net, host, guest };
}

function last<T>(subscribe: (cb: (v: T) => void) => void): () => T | undefined {
  let v: T | undefined;
  subscribe(x => { v = x; });
  return () => v;
}

describe('sessions over the in-memory network', () => {
  it('two guests join and everyone sees the same lobby', () => {
    const { host, guest } = setup();
    const hostLobby = last<LobbyState>(cb => host.onLobby(cb));
    const minh = guest('m', 'Minh');
    const lan = guest('l', 'Lan');
    const minhLobby = last<LobbyState>(cb => minh.onLobby(cb));
    const lanLobby = last<LobbyState>(cb => lan.onLobby(cb));
    let you = '';
    minh.onWelcome(id => { you = id; });
    expect(you).toBe('m');
    expect(hostLobby()!.players.map(p => [p.name, p.role])).toEqual([['Truc', 'defender'], ['Minh', 'attacker'], ['Lan', 'defender']]);
    expect(minhLobby()).toEqual(hostLobby());
    expect(lanLobby()).toEqual(hostLobby());
  });

  it('a 2D game: everyone who joins knows, and still does after changes in the lobby', () => {
    const net = memoryNetwork(), host = new HostSession(net.host(CODE)!, { ...lobby('coop'), flat: true });
    const minh = new GuestSession(net.join(CODE), 'Minh', 'm'), now = last<LobbyState>(cb => minh.onLobby(cb));
    expect(now()!.flat).toBe(true);
    minh.rename('Mai'); expect(now()!.flat).toBe(true);
    expect(host.state.flat).toBe(true);
  });

  it('host start reaches guests with seed, mode and roles', () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    const got = last<Msg>(cb => minh.onStart(cb));
    const sent = host.start(42);
    expect(got()).toEqual({ t: 'start', seed: 42, mode: 'versus', place: { kind: 'city', id: 'hanoi' }, roles: { h: 'defender', m: 'attacker' } });
    expect(sent).toEqual(got());
  });

  it('guest input reaches the host tagged with its id; host snapshots reach guests', () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    const inputs: [string, unknown][] = [];
    host.onInput((id, i) => inputs.push([id, i]));
    minh.sendInput({ pos: { x: 1.234, y: 5.678 }, heading: 0.5, fire: true });
    expect(inputs).toEqual([['m', { pos: { x: 1.2, y: 5.7 }, heading: 0.5, fire: true }]]);
    minh.sendInput({ pos: { x: 1, y: 2 }, heading: 0, fire: false, skill: true });
    expect(inputs[1]).toEqual(['m', { pos: { x: 1, y: 2 }, heading: 0, fire: false, skill: true }]);
    const snaps: unknown[] = [];
    minh.onSnapshot(s => snaps.push(s));
    const snap = { m: 'versus', w: 1, b: 0, t: 10, o: false, bn: 0, c: [], mo: [], sh: [], it: [], pf: [], pd: [], wb: [], p: [] } as const;
    host.broadcast({ t: 'snap', s: snap as never });
    expect(snaps).toEqual([snap]);
    const overs: unknown[] = [];
    minh.onOver(r => overs.push(r));
    host.broadcast({ t: 'over', results: { mode: 'versus', winner: 'defenders', players: [] } });
    expect(overs).toHaveLength(1);
  });

  it('switchSide from a guest updates everyone', () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    const lobbyNow = last<LobbyState>(cb => minh.onLobby(cb));
    minh.switchSide();
    expect(lobbyNow()!.players.find(p => p.id === 'm')!.role).toBe('defender');
    expect(last<LobbyState>(cb => host.onLobby(cb))()!.players.find(p => p.id === 'm')!.role).toBe('defender');
  });

  it('a guest leaving tells the host and updates the lobby', () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    const lan = guest('l', 'Lan');
    const left: string[] = [];
    host.onLeave(id => left.push(id));
    const lanLobby = last<LobbyState>(cb => lan.onLobby(cb));
    minh.leave();
    expect(left).toEqual(['m']);
    expect(lanLobby()!.players.map(p => p.id)).toEqual(['h', 'l']);
  });

  it('a guest whose connection drops also leaves', () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    const left: string[] = [];
    host.onLeave(id => left.push(id));
    (minh as unknown as { link: { close(): void } }).link.close();
    expect(left).toEqual(['m']);
  });

  it('host closing tells guests the host left', () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    let left = false;
    minh.onHostLeft(() => { left = true; });
    const leaves: string[] = [];
    host.onLeave(id => leaves.push(id));
    host.close();
    expect(left).toBe(true);
    expect(leaves).toEqual([]);
  });

  it('Review Focus 4 — wrong code → join returns null → GuestSession reports unreachable', () => {
    const net = memoryNetwork();
    new HostSession(net.host(CODE)!, lobby());
    const link = net.join('HAVOC-ZZZ');
    expect(link).toBeNull();
    const g = new GuestSession(link, 'Minh', 'm');
    const reason = last<string>(cb => g.onReject(cb));
    expect(reason()).toBe('unreachable');
  });

  it('Review Focus 4 — full or started → onReject with the reason', () => {
    const { host, guest } = setup('coop');
    for (let i = 1; i < 8; i++) guest(`g${i}`, `P${i}`);
    expect(last<string>(cb => guest('g9', 'Nine').onReject(cb))()).toBe('full');
    const s2 = setup();
    s2.guest('m', 'Minh');
    s2.host.start(1);
    expect(last<string>(cb => s2.guest('l', 'Lan').onReject(cb))()).toBe('started');
    expect(host).toBeDefined();
  });

  it('a different protocol version is rejected', () => {
    const net = memoryNetwork();
    new HostSession(net.host(CODE)!, lobby());
    const link = net.join(CODE)!;
    const got: Msg[] = [];
    link.onMessage(m => got.push(m));
    link.send({ t: 'hello', id: 'x', name: 'Old', version: PROTOCOL_VERSION + 1 });
    expect(got).toEqual([{ t: 'reject', reason: 'version' }]);
  });

  it('host cannot be joined twice on the same code', () => {
    const net = memoryNetwork();
    expect(net.host(CODE)).not.toBeNull();
    expect(net.host(CODE)).toBeNull();
  });

  it('Review Focus 2 — host hub drops in the lobby, rehost with the same code → guests reconnect and keep names and sides', () => {
    const { net, host, guest } = setup();
    const an1 = guest('a1', 'An');
    const an2 = guest('a2', 'An');
    an2.switchSide();
    const before = last<LobbyState>(cb => host.onLobby(cb))()!;
    expect(before.players.map(p => [p.id, p.name, p.role])).toEqual([['h', 'Truc', 'defender'], ['a1', 'An', 'attacker'], ['a2', 'An 2', 'attacker']]);
    let hubLost = false;
    host.onHubLost(() => { hubLost = true; });
    let dropped = 0;
    an1.onDrop(() => dropped++);
    an2.onDrop(() => dropped++);
    net.drop(CODE);
    expect(hubLost).toBe(true);
    expect(dropped).toBe(2);
    host.rehost(net.host(CODE)!);
    // Guests reconnect in the opposite order; their entries come back as they were.
    an2.reconnect(net.join(CODE));
    an1.reconnect(net.join(CODE));
    const after = last<LobbyState>(cb => host.onLobby(cb))()!;
    expect([...after.players].sort((x, y) => x.id.localeCompare(y.id)).map(p => [p.id, p.name, p.role]))
      .toEqual([['a1', 'An', 'attacker'], ['a2', 'An 2', 'attacker'], ['h', 'Truc', 'defender']]);
    expect(after.players).toHaveLength(3);
    expect(last<LobbyState>(cb => an1.onLobby(cb))()).toEqual(after);
  });

  it('a guest reconnecting while its old link still looks alive keeps one entry', () => {
    const { net, host, guest } = setup();
    guest('m', 'Minh');
    const again = new GuestSession(net.join(CODE), 'Minh', 'm');
    let you = '';
    again.onWelcome(id => { you = id; });
    expect(you).toBe('m');
    expect(last<LobbyState>(cb => host.onLobby(cb))()!.players.map(p => p.id)).toEqual(['h', 'm']);
  });

  it('messages sent before handlers are registered are not lost', () => {
    const net = memoryNetwork();
    const hub = net.host(CODE)!;
    const link = net.join(CODE)!;
    link.send({ t: 'bye' });
    const got: Msg[] = [];
    hub.onConnect(l => l.onMessage(m => got.push(m)));
    expect(got).toEqual([{ t: 'bye' }]);
  });
});

describe('tabId', () => {
  it('is made once and kept in the given storage', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
    const id = tabId(store);
    expect(id).toMatch(/^p[a-z0-9]+$/);
    expect(tabId(store)).toBe(id);
    expect([...data.values()]).toEqual([id]);
  });
  it('without storage stays the same for the life of the page', () => {
    expect(tabId(null)).toBe(tabId(null));
  });
});

describe('over a network that delivers later and drops what is in flight on close (like PeerJS)', () => {
  function asyncSetup() {
    const net = memoryNetwork({ async: true });
    const host = new HostSession(net.host(CODE)!, lobby('coop'));
    const guest = (id: string, name: string) => new GuestSession(net.join(CODE), name, id);
    return { net, host, guest };
  }

  it('a turned-away guest still hears why (full), not a drop', () => {
    const { net, guest } = asyncSetup();
    for (let i = 1; i < 8; i++) guest(`g${i}`, `P${i}`);
    net.flush();
    const nine = guest('g9', 'Nine');
    const reason = last<string>(cb => nine.onReject(cb));
    let dropped = false;
    nine.onDrop(() => { dropped = true; });
    net.flush();
    expect(reason()).toBe('full');
    expect(dropped).toBe(false);
  });

  it('a different version hears "version"', () => {
    const { net } = asyncSetup();
    const link = net.join(CODE)!;
    const got: Msg[] = [];
    link.onMessage(m => got.push(m));
    link.send({ t: 'hello', id: 'x', name: 'Old', version: PROTOCOL_VERSION + 1 });
    net.flush();
    expect(got).toEqual([{ t: 'reject', reason: 'version' }]);
  });

  it('guests hear that the host left, not a drop', () => {
    const { net, host, guest } = asyncSetup();
    const minh = guest('m', 'Minh');
    net.flush();
    let left = false;
    let dropped = false;
    minh.onHostLeft(() => { left = true; });
    minh.onDrop(() => { dropped = true; });
    host.close();
    net.flush();
    expect(left).toBe(true);
    expect(dropped).toBe(false);
  });
});

describe('losing only the signalling server', () => {
  it('mid-match keeps every guest link up: snapshots and inputs keep flowing', () => {
    const { net, host, guest } = setup();
    const minh = guest('m', 'Minh');
    host.start(3);
    let hubLost = false;
    host.onHubLost(() => { hubLost = true; });
    let dropped = false;
    minh.onDrop(() => { dropped = true; });
    const left: string[] = [];
    host.onLeave(id => left.push(id));
    net.lose(CODE);
    expect(hubLost).toBe(true);
    expect(dropped).toBe(false);
    expect(left).toEqual([]);
    const snaps: unknown[] = [];
    minh.onSnapshot(s => snaps.push(s));
    host.broadcast({ t: 'snap', s: { m: 'versus', w: 1, b: 0, t: 9, o: false, bn: 0, c: [], mo: [], sh: [], it: [], pf: [], pd: [], wb: [], p: [] } });
    expect(snaps).toHaveLength(1);
    const inputs: string[] = [];
    host.onInput(id => inputs.push(id));
    minh.sendInput({ pos: { x: 0, y: 0 }, heading: 0, fire: false });
    expect(inputs).toEqual(['m']);
  });

  it('in the lobby, rehosting after the loss keeps old guests connected and lets new ones in', () => {
    const { net, host, guest } = setup();
    const minh = guest('m', 'Minh');
    let dropped = false;
    minh.onDrop(() => { dropped = true; });
    net.lose(CODE);
    host.rehost(net.host(CODE)!);
    guest('l', 'Lan');
    expect(dropped).toBe(false);
    expect(last<LobbyState>(cb => minh.onLobby(cb))()!.players.map(p => p.id)).toEqual(['h', 'm', 'l']);
  });
});

describe('renaming in the lobby', () => {
  it("a guest's rename reaches everyone", () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    const lan = guest('l', 'Lan');
    const hostLobby = last<LobbyState>(cb => host.onLobby(cb));
    const lanLobby = last<LobbyState>(cb => lan.onLobby(cb));
    const minhLobby = last<LobbyState>(cb => minh.onLobby(cb));
    minh.rename('Minnie');
    expect(hostLobby()!.players.map(p => p.name)).toEqual(['Truc', 'Minnie', 'Lan']);
    expect(lanLobby()).toEqual(hostLobby());
    expect(minhLobby()).toEqual(hostLobby());
  });

  it("the host's own rename reaches guests; a duplicate becomes \"An 2\"", () => {
    const { host, guest } = setup();
    const an = guest('a', 'An');
    const anLobby = last<LobbyState>(cb => an.onLobby(cb));
    host.rename('An');
    expect(anLobby()!.players.map(p => p.name)).toEqual(['An 2', 'An']);
  });

  it('invalid names and renames after the start are ignored', () => {
    const { host, guest } = setup();
    const minh = guest('m', 'Minh');
    const hostLobby = last<LobbyState>(cb => host.onLobby(cb));
    minh.rename('');
    minh.rename('x'.repeat(20));
    expect(hostLobby()!.players.map(p => p.name)).toEqual(['Truc', 'Minh']);
    host.start(1);
    minh.rename('Late');
    host.rename('Late');
    expect(hostLobby()!.players.map(p => p.name)).toEqual(['Truc', 'Minh']);
  });
});
