import { cellBBox, cellKey, cellOf, cellRect, cellsNear, parseChunk, PREFETCH_M, type ChunkPart } from './chunks';
import { fitHouses, housesOf } from './fitHouses';
import type { Rect } from './parseOverpass';
import { insideWorld } from './spatial';
import type { BBox, Vec2 } from './types';
import { addChunk, type World } from './world';

export type FetchChunk = (bbox: BBox) => Promise<unknown>;
/** Outlines of real houses in a square, those that are here within `waitMs`; 0 just sends for them. */
export type HousesIn = (rect: Rect, waitMs: number) => Promise<Vec2[][]>;
export type EdgeStatus = 'loading' | 'retrying' | null;
export type AppliedChunk = { key: string; rect: Rect; part: ChunkPart };

/** Wait after the 1st, 2nd, 3rd… failure in a row (the last repeats); nothing at all is asked meanwhile. */
export const BACKOFF_SEC = [5, 10, 20];
/** A request still unanswered after this long is given up on (counted as a failure), so one stuck call can't stall the map. */
export const FETCH_TIMEOUT_SEC = 30;
/** Once its streets are here, a square waits this long at most for its houses. */
const HOUSES_WAIT_MS = 1500;
/** How far ahead of you the edge counts as "in your way". */
const AHEAD_M = 15;

/**
 * Fetches the squares of the endless map as you near them: nearest first, one request at a time (the public
 * map server is shared and slow), and after a failure nothing is asked for a while, longer each time in a row.
 */
export class ChunkLoader {
  /** The request on its way, if any: which square, when it went out, and its ticket (a late answer to an old ticket is dropped). */
  private pending: { key: string; at: number; ticket: number } | null = null;
  private tickets = 0;
  private disposed = false;
  /** Squares that have failed (for the "retrying" notice). */
  private fails = new Set<string>();
  /** Failures in a row, and when asking may start again. */
  private streak = 0;
  private quietUntil = -Infinity;
  private applied: AppliedChunk[] = [];

  constructor(private world: World, private fetchChunk: FetchChunk, private now: () => number, private reachM = PREFETCH_M, private housesIn: HousesIn = async () => []) {}

  update(pos: Vec2): void {
    if (this.disposed) return;
    const t = this.now();
    if (this.pending && t - this.pending.at > FETCH_TIMEOUT_SEC) { this.fail(this.pending.key); this.pending = null; }
    if (this.pending || t < this.quietUntil) return;
    const next = cellsNear(this.world.grid, pos, this.reachM)
      .find(c => !this.world.loaded.has(c.key));
    if (!next) return;
    const { key, cx, cy } = next, { world } = this, rect = cellRect(world.grid, cx, cy);
    const ticket = ++this.tickets;
    this.pending = { key, at: t, ticket };
    const current = () => !this.disposed && this.pending?.ticket === ticket;
    this.housesIn(rect, 0).catch(() => {});
    this.fetchChunk(cellBBox(world.map, rect))
      .then(async json => {
        if (!current()) return;
        const part = parseChunk(json, world.map, cx, cy, world.grid), rings = await this.housesIn(rect, HOUSES_WAIT_MS).catch(() => []);
        if (!current()) return;
        // (The city's own houses reach a little past its edge.)
        const houses = rings.length ? fitHouses({ roads: part.draw.roads, areas: [...part.draw.areas, ...housesOf(world.map)] }, rings) : [];
        if (houses.length) part.houses = houses;
        addChunk(world, key, part);
        this.fails.delete(key);
        this.streak = 0;
        this.applied.push({ key, rect, part });
      })
      .catch(() => { if (current()) this.fail(key); })
      .finally(() => { if (this.pending?.ticket === ticket) this.pending = null; });
  }

  private fail(key: string): void {
    this.fails.add(key);
    this.streak++;
    this.quietUntil = this.now() + BACKOFF_SEC[Math.min(this.streak, BACKOFF_SEC.length) - 1];
  }

  /** Squares added to the world since the last call, to be drawn. */
  takeApplied(): AppliedChunk[] {
    const out = this.applied;
    this.applied = [];
    return out;
  }

  /** What to tell you while the edge right ahead of you hasn't loaded yet. */
  edgeStatus(pos: Vec2, heading: number): EdgeStatus {
    const ahead = { x: pos.x + Math.cos(heading) * AHEAD_M, y: pos.y + Math.sin(heading) * AHEAD_M };
    if (insideWorld(this.world.index, ahead)) return null;
    const c = cellOf(this.world.grid, ahead);
    return this.fails.has(cellKey(c.cx, c.cy)) ? 'retrying' : 'loading';
  }

  /** The run is over: anything still on its way is dropped. */
  dispose(): void {
    this.disposed = true;
    this.applied = [];
  }
}
