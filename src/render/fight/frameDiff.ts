import type { Vec2 } from '../../map/types';

export type Seen<K> = { id: number; kind: K; pos: Vec2; hp?: number };
/** `gone.dmg`: the hit points it had left. */
export type Diff<K> = { arrived: Seen<K>[]; hit: (Seen<K> & { dmg: number })[]; gone: (Seen<K> & { dmg: number })[] };

/** Farther than this in one frame isn't walking: it was moved up ahead of you. */
export const JUMP_M = 20;

/** Works out who arrived, was hit or died by comparing frames, so matches (which only see snapshots) get effects too. */
export class FrameDiff<K> {
  /** `relocates`: enemies can be moved up ahead (solo). In a match a big jump is only a late snapshot. */
  constructor(private readonly relocates = true) {}
  private last: Map<number, Seen<K>> | null = null;

  step(now: readonly Seen<K>[]): Diff<K> {
    const before = this.last, out: Diff<K> = { arrived: [], hit: [], gone: [] };
    const copy = new Map(now.map(m => [m.id, { id: m.id, kind: m.kind, pos: { ...m.pos }, hp: m.hp }]));
    this.last = copy;
    if (!before) return out;
    for (const m of copy.values()) {
      const was = before.get(m.id);
      if (!was || (this.relocates && Math.hypot(m.pos.x - was.pos.x, m.pos.y - was.pos.y) > JUMP_M)) { out.arrived.push(m); continue; }
      const dmg = (was.hp ?? 0) - (m.hp ?? 0);
      if (dmg > 0) out.hit.push({ ...m, dmg });
    }
    for (const m of before.values()) if (!copy.has(m.id)) out.gone.push({ ...m, dmg: Math.max(0, m.hp ?? 0) });
    return out;
  }
}
