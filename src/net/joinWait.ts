import type { GuestSession, RejectReason } from './session';

/** How a join attempt ended: let in, turned away (why), the host left, or no answer. */
export type JoinOutcome = 'welcome' | RejectReason | 'hostLeft';

/** How long a guest waits after connecting for the host to let it in. */
export const JOIN_WAIT_MS = 12_000;

/**
 * Wait for the host to let this guest in. `done` is called exactly once: on the welcome, a reject, the host leaving,
 * the link dropping ('unreachable') or after `timeoutMs` with no answer ('unreachable'). Returns a cancel function.
 */
export function waitForWelcome(session: GuestSession, done: (o: JoinOutcome) => void, timeoutMs = JOIN_WAIT_MS): () => void {
  let settled = false;
  const settle = (o: JoinOutcome) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    done(o);
  };
  const timer = setTimeout(() => settle('unreachable'), timeoutMs);
  session.onWelcome(() => settle('welcome'));
  session.onReject(reason => settle(reason));
  session.onHostLeft(() => settle('hostLeft'));
  session.onDrop(() => settle('unreachable'));
  return () => { settled = true; clearTimeout(timer); };
}
