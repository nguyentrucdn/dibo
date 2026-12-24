import type { PlayerInput, Role } from '../game/battle/types';
import type { PartyInput, PartyResults } from '../game/raid/party';
import { chunkMap } from './mapTransfer';
import type { RaidSnap } from './raidSnap';
import { canStart, lobbyJoin, lobbyLeave, lobbyRename, lobbySwitch } from './lobby';
import type { Hub, Link } from './link';
import { inputMsg, PROTOCOL_VERSION, type LobbyState, type Msg, type Results, type Snapshot, type StartMsg } from './protocol';

/**
 * How long the host waits for a guest to hang up after a last word (reject, host left) before hanging up itself.
 * Over PeerJS, closing at once would throw away the last word still on its way.
 */
export const GOODBYE_GRACE_MS = 2000;

/** Close `link` once it has closed from the other end, or after the grace period at the latest. */
function closeSoon(link: Link, then: () => void = () => {}): void {
  const timer = setTimeout(() => link.close(), GOODBYE_GRACE_MS);
  link.onClose(() => { clearTimeout(timer); then(); });
}

/** Why a guest couldn't get in. */
export type RejectReason = 'full' | 'started' | 'version' | 'unreachable';

/**
 * Listeners for one kind of event. A sticky signal remembers its last value and replays it to listeners added later,
 * so with synchronous delivery (tests) nothing is missed by subscribing just after construction.
 */
class Signal<A extends unknown[]> {
  private cbs: ((...a: A) => void)[] = [];
  private last: A | null = null;
  constructor(private sticky: boolean) {}
  on(cb: (...a: A) => void): void {
    this.cbs.push(cb);
    if (this.last) cb(...this.last);
  }
  emit(...a: A): void {
    if (this.sticky) this.last = a;
    for (const cb of [...this.cbs]) cb(...a);
  }
  clear(): void { this.last = null; }
}

const ID_KEY = 'dibo.playerId';
let memoryId: string | null = null;

type IdStore = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function sessionStore(): IdStore | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null; // storage blocked (privacy settings)
  }
}

/**
 * This tab's player id: made once and kept in sessionStorage (so a reload or app switch keeps it), else in memory.
 * Not crypto.randomUUID: that only exists on secure pages, and phones testing over the LAN use plain http.
 */
export function tabId(store: IdStore | null = sessionStore()): string {
  const make = () => `p${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
  if (!store) return (memoryId ??= make());
  try {
    let id = store.getItem(ID_KEY);
    if (!id) store.setItem(ID_KEY, (id = make()));
    return id;
  } catch {
    return (memoryId ??= make());
  }
}

/**
 * The host's end of a game: keeps the lobby, lets guests in (or turns them away), passes their inputs on and sends
 * them everything the host broadcasts. Guests are known by the stable id in their `hello`; a guest who drops and
 * comes back with the same id gets their old name and side back.
 */
export class HostSession {
  /** The host's own player id. */
  readonly id: string;
  private lobby: LobbyState;
  private hub!: Hub;
  /** Hubs whose code was lost but whose links may still be open; closed when the host leaves. */
  private retired: Hub[] = [];
  private links = new Map<string, Link>();
  private away = new Map<string, { name: string; role: Role }>();
  private closed = false;
  /** Once started: the start message and the Anywhere map's pieces, for a guest who comes back after the start. */
  private started: { start: StartMsg; chunks: Msg[] } | null = null;
  private lobbySig = new Signal<[LobbyState]>(true);
  private inputSig = new Signal<[string, PlayerInput]>(false);
  private raidSig = new Signal<[string, PartyInput]>(false);
  private leaveSig = new Signal<[string]>(false);
  private hubLostSig = new Signal<[]>(true);

  constructor(hub: Hub, lobby: LobbyState) {
    const me = lobby.players.find(p => p.host);
    if (!me) throw new Error('HostSession: the lobby needs its host player');
    this.id = me.id;
    this.lobby = lobby;
    this.lobbySig.emit(lobby);
    this.useHub(hub);
  }

  get state(): LobbyState { return this.lobby; }

  /** The lobby now and after every change. */
  onLobby(cb: (s: LobbyState) => void): void { this.lobbySig.on(cb); }
  onInput(cb: (id: string, input: PlayerInput) => void): void { this.inputSig.on(cb); }
  /** Destroy the HQ: what a guest's device says. */
  onRaidInput(cb: (id: string, input: PartyInput) => void): void { this.raidSig.on(cb); }
  /** A guest left or dropped. */
  onLeave(cb: (id: string) => void): void { this.leaveSig.on(cb); }
  /** The code's registration was lost (e.g. the phone switched apps); call `rehost` with a new hub for the same code. */
  onHubLost(cb: () => void): void { this.hubLostSig.on(cb); }

  /** The host switches their own side (versus lobby only). */
  switchSide(): void { this.setLobby(lobbySwitch(this.lobby, this.id)); }

  /** The host renames themself (lobby only); everyone sees it. */
  rename(name: string): void { this.setLobby(lobbyRename(this.lobby, this.id, name)); }

  /** Start the match: no more joins, and every guest gets the same seed and sides. */
  start(seed: number, level?: number): StartMsg {
    if (!canStart(this.lobby)) throw new Error('HostSession.start: not enough players');
    this.lobby = { ...this.lobby, started: true };
    const roles: Record<string, Role> = {};
    for (const p of this.lobby.players) roles[p.id] = p.role;
    const msg: StartMsg = { t: 'start', seed, mode: this.lobby.mode, place: this.lobby.place, roles, ...(level !== undefined ? { level } : {}) };
    this.started = { start: msg, chunks: [] };
    this.broadcast(msg);
    this.lobbySig.emit(this.lobby);
    return msg;
  }

  /** After the start of an Anywhere round: send everyone the map, in pieces that each fit one message. */
  shareMap(json: string): void {
    const pieces = chunkMap(json);
    const chunks: Msg[] = pieces.map((data, i) => ({ t: 'mapChunk', i, n: pieces.length, data }));
    if (this.started) this.started.chunks = chunks;
    chunks.forEach(m => this.broadcast(m));
  }

  /** Send to every guest in the game. */
  broadcast(m: Msg): void { for (const link of this.links.values()) link.send(m); }

  /** Carry on under a new hub for the same code; guests who come back keep their names and sides. */
  rehost(hub: Hub): void {
    const old = this.hub;
    this.hubLostSig.clear();
    this.useHub(hub);
    // Guests connected through the old hub stay connected; it's closed for good when the host leaves.
    this.retired.push(old);
  }

  /** The host leaves: guests are told; everything closes once they've hung up (or after a short grace period). */
  close(): void {
    if (this.closed) return;
    this.closed = true; // first: guests hanging up from here on are not "leaving"
    this.broadcast({ t: 'hostLeft' });
    const links = [...this.links.values()];
    this.links.clear();
    const hubs = [...this.retired, this.hub];
    let waiting = links.length;
    const done = () => { if (--waiting === 0) hubs.forEach(h => h.close()); };
    if (waiting === 0) hubs.forEach(h => h.close());
    else links.forEach(l => closeSoon(l, done));
  }

  private useHub(hub: Hub): void {
    this.hub = hub;
    hub.onConnect(link => this.accept(link));
    hub.onClose(() => { if (this.hub === hub && !this.closed) this.hubLostSig.emit(); });
  }

  private accept(link: Link): void {
    let id: string | null = null;
    link.onMessage(m => {
      if (this.closed) return;
      if (id === null) {
        if (m.t === 'hello') id = this.hello(link, m);
        return;
      }
      if (this.links.get(id) !== link) return; // replaced by a newer connection from the same player
      if (m.t === 'input') this.inputSig.emit(id, { pos: m.pos, heading: m.heading, fire: m.fire, ...(m.skill ? { skill: true } : {}) });
      else if (m.t === 'raidIn') this.raidSig.emit(id, m.i);
      else if (m.t === 'switchSide') this.setLobby(lobbySwitch(this.lobby, id));
      else if (m.t === 'rename') this.setLobby(lobbyRename(this.lobby, id, m.name));
      else if (m.t === 'bye') {
        this.away.delete(id);
        this.gone(id, false);
        link.close();
      }
    });
    link.onClose(() => {
      if (id !== null && !this.closed && this.links.get(id) === link) this.gone(id, true);
    });
  }

  /** A guest said hello: let them in (returning their id) or turn them away (null). */
  private hello(link: Link, m: Extract<Msg, { t: 'hello' }>): string | null {
    const refuse = (reason: 'full' | 'started' | 'version') => {
      link.send({ t: 'reject', reason });
      closeSoon(link); // the guest hangs up when it has read the reason
      return null;
    };
    if (m.version !== PROTOCOL_VERSION) return refuse('version');
    if (m.id === this.id) return refuse('started'); // can't happen with random ids; never let anyone become the host
    if (this.lobby.players.some(p => p.id === m.id)) {
      // Same player on a new connection (the old one hasn't noticed it's dead yet): swap it in, keep their entry.
      const old = this.links.get(m.id);
      this.links.set(m.id, link);
      old?.close();
      link.send({ t: 'welcome', you: m.id, lobby: this.lobby });
      // Back after the start (they dropped in the lobby, unnoticed, and the host started): their tank is waiting, so
      // send the start (and the map) again and their lobby goes on into the round.
      if (this.started) [this.started.start, ...this.started.chunks].forEach(x => link.send(x));
      return m.id;
    }
    const back = this.away.get(m.id);
    if (this.started && this.lobby.mode === 'raid' && back) {
      // Destroy the HQ: someone who dropped mid-raid carries on (the raid kept their place).
      this.away.delete(m.id);
      this.links.set(m.id, link);
      this.lobby = { ...this.lobby, players: [...this.lobby.players, { id: m.id, name: back.name, role: back.role, host: false }] };
      link.send({ t: 'welcome', you: m.id, lobby: this.lobby });
      [this.started.start, ...this.started.chunks].forEach(x => link.send(x));
      return m.id;
    }
    const next = lobbyJoin(this.lobby, m.id, back?.name ?? m.name, back?.role);
    if ('reject' in next) return refuse(next.reject);
    this.away.delete(m.id);
    this.links.set(m.id, link);
    link.send({ t: 'welcome', you: m.id, lobby: next });
    this.setLobby(next, m.id);
    return m.id;
  }

  /** A guest is gone; `remember` keeps their name and side in case they come back. */
  private gone(id: string, remember: boolean): void {
    const p = this.lobby.players.find(x => x.id === id);
    if (remember && p) this.away.set(id, { name: p.name, role: p.role });
    this.links.delete(id);
    this.setLobby(lobbyLeave(this.lobby, id));
    this.leaveSig.emit(id);
  }

  private setLobby(next: LobbyState, skip?: string): void {
    if (next === this.lobby && skip === undefined) return;
    this.lobby = next;
    for (const [id, link] of this.links) if (id !== skip) link.send({ t: 'lobby', lobby: next });
    this.lobbySig.emit(next);
  }
}

/**
 * A guest's end of a game. Says hello on construction; `link` null (the code didn't answer) reports 'unreachable'.
 * Events are sticky where it matters (welcome, reject, lobby, start, over, host left, drop), so listeners added right
 * after construction still hear what already happened.
 */
export class GuestSession {
  readonly id: string;
  private link: Link | null = null;
  private leaving = false;
  private welcomeSig = new Signal<[string, LobbyState]>(true);
  private rejectSig = new Signal<[RejectReason]>(true);
  private lobbySig = new Signal<[LobbyState]>(true);
  private startSig = new Signal<[StartMsg]>(true);
  private snapSig = new Signal<[Snapshot]>(false);
  private chunkSig = new Signal<[Extract<Msg, { t: 'mapChunk' }>]>(false);
  private chunks: Extract<Msg, { t: 'mapChunk' }>[] = [];
  private overSig = new Signal<[Results]>(true);
  private raidSnapSig = new Signal<[RaidSnap]>(false);
  private raidOverSig = new Signal<[PartyResults]>(true);
  private hostLeftSig = new Signal<[]>(true);
  private dropSig = new Signal<[]>(true);

  constructor(link: Link | null, private name: string, id: string = tabId()) {
    this.id = id;
    this.attach(link);
  }

  onWelcome(cb: (you: string, lobby: LobbyState) => void): void { this.welcomeSig.on(cb); }
  onReject(cb: (reason: RejectReason) => void): void { this.rejectSig.on(cb); }
  onLobby(cb: (s: LobbyState) => void): void { this.lobbySig.on(cb); }
  onStart(cb: (m: StartMsg) => void): void { this.startSig.on(cb); }
  onSnapshot(cb: (s: Snapshot) => void): void { this.snapSig.on(cb); }
  /** Every piece of the map, those that came before anyone listened too. */
  onMapChunk(cb: (m: Extract<Msg, { t: 'mapChunk' }>) => void): void { this.chunks.forEach(cb); this.chunkSig.on(cb); }
  onOver(cb: (r: Results) => void): void { this.overSig.on(cb); }
  onRaidSnap(cb: (s: RaidSnap) => void): void { this.raidSnapSig.on(cb); }
  onRaidOver(cb: (r: PartyResults) => void): void { this.raidOverSig.on(cb); }
  /** The host closed the game on purpose. */
  onHostLeft(cb: () => void): void { this.hostLeftSig.on(cb); }
  /**
   * The connection to the host went down without a goodbye (the host's phone switched apps, or the network). In the
   * lobby, try `reconnect` with a fresh join to the same code; in a match, treat it as the host having left.
   */
  onDrop(cb: () => void): void { this.dropSig.on(cb); }

  sendInput(i: PlayerInput): void { this.link?.send(inputMsg(i)); }
  sendRaidInput(i: PartyInput): void { this.link?.send({ t: 'raidIn', i }); }
  switchSide(): void { this.link?.send({ t: 'switchSide' }); }
  /** Ask the host to change my name; the new lobby comes back to everyone. */
  rename(name: string): void {
    this.name = name; // a reconnect says hello with it
    this.link?.send({ t: 'rename', name });
  }

  /** Leave on purpose: the host forgets this player. */
  leave(): void {
    this.leaving = true;
    this.link?.send({ t: 'bye' });
    this.link?.close();
  }

  /** Say hello again over a new connection with the same id; the host restores this player's name and side. */
  reconnect(link: Link | null): void {
    const old = this.link;
    this.link = null;
    old?.close();
    this.dropSig.clear();
    this.rejectSig.clear();
    this.attach(link);
  }

  private attach(link: Link | null): void {
    this.link = link;
    if (!link) {
      this.rejectSig.emit('unreachable');
      return;
    }
    let ended = false; // told why it ends (reject / host left), so the close that follows isn't a drop
    link.onMessage(m => {
      if (this.link !== link) return;
      switch (m.t) {
        case 'welcome': this.welcomeSig.emit(m.you, m.lobby); this.lobbySig.emit(m.lobby); break;
        case 'reject': ended = true; link.close(); this.rejectSig.emit(m.reason); break;
        case 'lobby': this.lobbySig.emit(m.lobby); break;
        case 'start': this.chunks = []; this.startSig.emit(m); break;
        case 'mapChunk': this.chunks.push(m); this.chunkSig.emit(m); break;
        case 'snap': this.snapSig.emit(m.s); break;
        case 'raidSnap': this.raidSnapSig.emit(m.s); break;
        case 'raidOver': this.raidOverSig.emit(m.results); break;
        case 'over': this.overSig.emit(m.results); break;
        case 'hostLeft': ended = true; link.close(); this.hostLeftSig.emit(); break;
        default: break; // guest -> host messages never come this way
      }
    });
    link.onClose(() => {
      if (this.link === link && !ended && !this.leaving) this.dropSig.emit();
    });
    link.send({ t: 'hello', id: this.id, name: this.name, version: PROTOCOL_VERSION });
  }
}
