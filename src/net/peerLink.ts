import type { DataConnection, Peer } from 'peerjs';
import { peerIdFor } from './codes';
import { Inbox, LinkEnd, Once, type Hub, type Link } from './link';
import type { Msg } from './protocol';
import { GOODBYE_GRACE_MS } from './session';

/**
 * PeerJS behind the Link/Hub interfaces (browser only). PeerJS is imported inside the functions, so importing this
 * file in Node tests runs no PeerJS code. Both promises reject with a plain reason string.
 */
export type ConnectFailure = 'taken' | 'unreachable';

/** How long the host waits for the signalling server to register its code before giving up ('unreachable'). */
export const HUB_TIMEOUT_MS = 10_000;
/** How long a guest waits for the host before giving up. */
const JOIN_TIMEOUT_MS = 10_000;
/** How long the host tries to win back the signalling server before reporting the code lost. */
const RECONNECT_TIMEOUT_MS = 10_000;

function failureFor(type: string): ConnectFailure {
  return type === 'unavailable-id' ? 'taken' : 'unreachable'; // peer-unavailable, network, server-error, socket-error...
}

/** A DataConnection as a Link. */
function wrap(conn: DataConnection): Link {
  // flush: send what's still buffered (a reject, "host left") before the channel goes; a plain close() drops it.
  const link = new LinkEnd(m => { void conn.send(m); }, () => conn.close({ flush: true }));
  conn.on('data', d => link.received(d as Msg));
  conn.on('close', () => link.ended());
  conn.on('error', () => link.close());
  return link;
}

/** Register as the host of `code`. Rejects 'taken' if someone already holds it, 'unreachable' if PeerJS can't be reached. */
export async function peerHub(code: string): Promise<Hub> {
  const { Peer } = await import('peerjs');
  return new Promise<Hub>((resolve, reject) => {
    const peer: Peer = new Peer(peerIdFor(code));
    const arrivals = new Inbox<Link>();
    const lost = new Once();
    let open = false;
    let reconnecting: ReturnType<typeof setTimeout> | null = null;
    let failed = false;
    // No answer from the signalling server: give up rather than leave the Create screen waiting forever.
    const timer = setTimeout(() => fail('unreachable'), HUB_TIMEOUT_MS);
    function fail(why: ConnectFailure) {
      if (open || failed) return;
      failed = true;
      clearTimeout(timer);
      if (!peer.destroyed) peer.destroy();
      reject(why);
    }
    const hub: Hub = {
      onConnect: cb => arrivals.on(cb),
      onClose: cb => lost.on(cb),
      close: () => {
        if (reconnecting) clearTimeout(reconnecting);
        lost.fire();
        if (!peer.destroyed) peer.destroy();
      },
    };
    const giveUp = () => {
      // The code is lost, but data channels don't need the signalling server: guests stay connected through this
      // peer (even mid-match) until the host leaves. The host can register the code again with peerHub and rehost.
      if (reconnecting) clearTimeout(reconnecting);
      reconnecting = null;
      lost.fire();
    };
    peer.on('open', () => {
      if (failed) return;
      if (!open) { open = true; clearTimeout(timer); resolve(hub); return; }
      if (reconnecting) { clearTimeout(reconnecting); reconnecting = null; } // won the code back
      if (lost.done && !peer.destroyed) peer.disconnect(); // too late: the code may be someone else's now
    });
    peer.on('connection', conn => conn.on('open', () => arrivals.push(wrap(conn))));
    peer.on('error', err => {
      if (!open) fail(failureFor(err.type));
      else if (reconnecting) giveUp();
    });
    // Signalling lost (phone switched apps, network blip): try to get the same id back, keeping every connection.
    // A failed attempt disconnects again (PeerJS), which lands here a second time.
    peer.on('disconnected', () => {
      if (!open || lost.done || peer.destroyed) return;
      if (reconnecting) { giveUp(); return; }
      reconnecting = setTimeout(giveUp, RECONNECT_TIMEOUT_MS);
      try {
        peer.reconnect();
      } catch {
        giveUp();
      }
    });
    peer.on('close', () => { if (open) lost.fire(); else fail('unreachable'); });
  });
}

/** Connect to the host of `code`. Rejects 'unreachable' if there is no such game or the network won't let us through. */
export async function peerJoin(code: string): Promise<Link> {
  const { Peer } = await import('peerjs');
  return new Promise<Link>((resolve, reject) => {
    const peer: Peer = new Peer();
    let settled = false;
    const fail = (why: ConnectFailure) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      peer.destroy();
      reject(why);
    };
    const timer = setTimeout(() => fail('unreachable'), JOIN_TIMEOUT_MS);
    peer.on('error', err => fail(failureFor(err.type)));
    peer.on('open', () => {
      const conn = peer.connect(peerIdFor(code), { serialization: 'json', reliable: true });
      conn.on('open', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const link = wrap(conn);
        // The guest's own peer goes once the channel has really closed (after a flushed "bye"), or after a grace
        // period: destroying it straight away would throw away what's still being flushed.
        const destroy = () => { if (!peer.destroyed) peer.destroy(); };
        conn.on('close', destroy);
        link.onClose(() => setTimeout(destroy, GOODBYE_GRACE_MS));
        resolve(link);
      });
      conn.on('error', () => fail('unreachable'));
    });
  });
}
