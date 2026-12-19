import type { Msg } from './protocol';

/** One two-way connection between the host and a guest. Messages arrive in order and are never dropped silently. */
export interface Link {
  send(m: Msg): void;
  /** Messages that arrived before a handler was set are delivered to it as soon as it is set. */
  onMessage(cb: (m: Msg) => void): void;
  /** Called once when the connection ends (either side, or the network). Called at once if it already has. */
  onClose(cb: () => void): void;
  close(): void;
}

/** The host's side of a game code: guests arrive here as links. */
export interface Hub {
  /** Guests that arrived before a handler was set are handed to it as soon as it is set. */
  onConnect(cb: (link: Link) => void): void;
  /**
   * Called once when the hub stops taking guests: closed, or the signalling server lost (the code may then be
   * registered again). Links already handed out may stay open. Called at once if it already happened.
   */
  onClose(cb: () => void): void;
  /** Stops taking guests and closes every link it handed out. */
  close(): void;
}

/** A one-shot signal: listeners added after it fired are called straight away. */
export class Once {
  private fired = false;
  private cbs: (() => void)[] = [];
  get done(): boolean { return this.fired; }
  on(cb: () => void): void {
    if (this.fired) cb();
    else this.cbs.push(cb);
  }
  fire(): void {
    if (this.fired) return;
    this.fired = true;
    const cbs = this.cbs;
    this.cbs = [];
    cbs.forEach(cb => cb());
  }
}

/** A queue that holds items until someone listens, then hands them over in order. */
export class Inbox<T> {
  private queue: T[] = [];
  private cbs: ((v: T) => void)[] = [];
  on(cb: (v: T) => void): void {
    this.cbs.push(cb);
    if (this.cbs.length === 1) {
      const queued = this.queue;
      this.queue = [];
      queued.forEach(v => this.push(v));
    }
  }
  push(v: T): void {
    if (this.cbs.length === 0) this.queue.push(v);
    else for (const cb of [...this.cbs]) cb(v);
  }
}

/**
 * The common half of every Link: buffers incoming messages until someone listens and remembers that it closed.
 * `transmit` puts a message on the wire; `hangUp` ends the underlying connection (called once, from close()).
 */
export class LinkEnd implements Link {
  private inbox = new Inbox<Msg>();
  private closed = new Once();
  constructor(private transmit: (m: Msg) => void, private hangUp: () => void) {}
  get isClosed(): boolean { return this.closed.done; }
  send(m: Msg): void { if (!this.closed.done) this.transmit(m); }
  onMessage(cb: (m: Msg) => void): void { this.inbox.on(cb); }
  onClose(cb: () => void): void { this.closed.on(cb); }
  close(): void {
    if (this.closed.done) return;
    this.hangUp();
    this.ended();
  }
  /** A message came in from the wire. */
  received(m: Msg): void { if (!this.closed.done) this.inbox.push(m); }
  /** The wire went down (no need to hang up). */
  ended(): void { this.closed.fire(); }
}

/**
 * Two linked ends; closing either closes both. Delivery is synchronous unless `schedule` is given, which queues each
 * delivery instead; a message still queued when the link closes is lost, as over a real connection torn down at once.
 */
export function memoryLinkPair(schedule: (deliver: () => void) => void = d => d()): [Link, Link] {
  // Messages are copied through JSON, as over the real wire, so nobody shares objects by accident.
  const copy = (m: Msg): Msg => JSON.parse(JSON.stringify(m)) as Msg;
  const a: LinkEnd = new LinkEnd(m => { const c = copy(m); schedule(() => b.received(c)); }, () => b.ended());
  const b: LinkEnd = new LinkEnd(m => { const c = copy(m); schedule(() => a.received(c)); }, () => a.ended());
  return [a, b];
}

export type MemoryNetwork = {
  /** Register as the host of `code`; null if it's taken. */
  host(code: string): Hub | null;
  /** Connect to the host of `code`; null if there's no such game. */
  join(code: string): Link | null;
  /** The host's peer is gone altogether: the hub and every link it handed out close. */
  drop(code: string): void;
  /** Only the signalling server is lost: the code is free again and the hub reports it, but open links stay up. */
  lose(code: string): void;
  /** With `async`, deliver everything queued (and whatever that sends in turn). */
  flush(): void;
};

/**
 * An in-memory stand-in for the signalling server, for tests: hubs by game code, guests joining them.
 * `async` queues deliveries until `flush()` and loses what is still queued when a link closes.
 */
export function memoryNetwork(opts: { async?: boolean } = {}): MemoryNetwork {
  const hubs = new Map<string, { hub: Hub; accept(link: Link): void; drop(): void; lose(): void }>();
  const queue: (() => void)[] = [];
  const schedule = opts.async ? (d: () => void) => { queue.push(d); } : undefined;
  return {
    host(code) {
      if (hubs.has(code)) return null;
      const arrivals = new Inbox<Link>();
      const lost = new Once();
      const links: Link[] = [];
      const lose = () => {
        if (hubs.get(code)?.hub === hub) hubs.delete(code);
        lost.fire();
      };
      const drop = () => {
        lose();
        links.forEach(l => l.close());
      };
      const hub: Hub = { onConnect: cb => arrivals.on(cb), onClose: cb => lost.on(cb), close: drop };
      hubs.set(code, { hub, accept: link => { links.push(link); arrivals.push(link); }, drop, lose });
      return hub;
    },
    join(code) {
      const entry = hubs.get(code);
      if (!entry) return null;
      const [guest, host] = memoryLinkPair(schedule);
      entry.accept(host);
      return guest;
    },
    drop(code) { hubs.get(code)?.drop(); },
    lose(code) { hubs.get(code)?.lose(); },
    flush() {
      while (queue.length) queue.shift()!();
    },
  };
}
