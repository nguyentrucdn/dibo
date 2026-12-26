import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A stand-in for PeerJS's Peer: it never hears back from the signalling server unless a test says so. */
class FakePeer {
  static made: FakePeer[] = [];
  destroyed = false;
  private handlers = new Map<string, ((...a: unknown[]) => void)[]>();
  constructor(public id?: string) { FakePeer.made.push(this); }
  on(ev: string, cb: (...a: unknown[]) => void) { this.handlers.set(ev, [...(this.handlers.get(ev) ?? []), cb]); return this; }
  emit(ev: string, ...a: unknown[]) { (this.handlers.get(ev) ?? []).forEach(cb => cb(...a)); }
  destroy() { this.destroyed = true; }
  disconnect() {}
  reconnect() {}
}

vi.mock('peerjs', () => ({ Peer: FakePeer }));

const { peerHub, HUB_TIMEOUT_MS } = await import('../../src/net/peerLink');

describe('peerHub', () => {
  beforeEach(() => { vi.useFakeTimers(); FakePeer.made = []; });
  afterEach(() => { vi.useRealTimers(); });

  it('gives up as unreachable after 10 s with no answer, and lets the half-open peer go', async () => {
    expect(HUB_TIMEOUT_MS).toBe(10_000);
    let why: unknown = null;
    const p = peerHub('HAVOC-7KQ').catch(e => { why = e; });
    await vi.advanceTimersByTimeAsync(HUB_TIMEOUT_MS - 1);
    expect(why).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(why).toBe('unreachable');
    expect(FakePeer.made[0].destroyed).toBe(true);
  });

  it('an answer in time opens the hub; a late one after giving up changes nothing', async () => {
    const ok = peerHub('HAVOC-7KQ');
    await vi.advanceTimersByTimeAsync(0);
    FakePeer.made[0].emit('open');
    const hub = await ok;
    await vi.advanceTimersByTimeAsync(HUB_TIMEOUT_MS * 2);
    expect(FakePeer.made[0].destroyed).toBe(false);
    hub.close();

    let why: unknown = null;
    const late = peerHub('HAVOC-8KQ').catch(e => { why = e; });
    await vi.advanceTimersByTimeAsync(HUB_TIMEOUT_MS);
    await late;
    FakePeer.made[1].emit('open');
    expect(why).toBe('unreachable');
    expect(FakePeer.made[1].destroyed).toBe(true);
  });
});
