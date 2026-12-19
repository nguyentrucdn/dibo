import type { MapData } from '../map/types';
import { MapAssembler } from './mapTransfer';
import type { StartMsg } from './protocol';
import type { GuestSession } from './session';

export type RoundWait = {
  /** An Anywhere map is still coming in: percent received so far. */
  progress(pct: number): void;
  /** Everything's here: the start message and, for an Anywhere place, its map. Called at most once. */
  ready(start: StartMsg, map?: MapData): void;
  /** The map that came in can't be read. */
  fail(): void;
};

/**
 * A guest in the lobby waits for the host's start and, for an Anywhere place, every piece of its map (sent right
 * after the start, and again to a guest who reconnects after it). Calls `ready` once both are in.
 */
export function waitForRound(guest: GuestSession, on: RoundWait): void {
  const maps = new MapAssembler();
  let mapJson: string | null = null;
  let pending: StartMsg | null = null;
  let done = false;
  const check = () => {
    if (!pending || done) return;
    if (pending.place.kind === 'city') { done = true; on.ready(pending); return; }
    if (mapJson === null) { on.progress(Math.floor(maps.progress * 100)); return; }
    done = true;
    let map: MapData;
    try {
      map = JSON.parse(mapJson) as MapData;
    } catch {
      on.fail();
      return;
    }
    on.ready(pending, map);
  };
  guest.onMapChunk(m => {
    if (mapJson !== null) return;
    mapJson = maps.add(m.i, m.n, m.data);
    check();
  });
  guest.onStart(m => {
    pending = m;
    check();
  });
}
