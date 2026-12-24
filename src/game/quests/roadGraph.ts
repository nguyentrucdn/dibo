import type { MapData, Vec2 } from '../../map/types';

/** Street network: every road point is a node; roads join where they share a point (OSM shared nodes). */
export type RoadGraph = { nodes: Vec2[]; adj: { to: number; len: number }[][]; grid: Map<string, number[]>; cell: number };

const CELL = 25;
/** What it takes to carry on where the last build stopped: roads done so far, and each point's node. */
type Built = { g: RoadGraph; roads: number; ids: Map<string, number> };
const graphs = new WeakMap<MapData, Built>();
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const gkey = (cx: number, cy: number) => `${cx},${cy}`;

/** Ends this close belong to the same street (map files are rounded to 0.1 m, and so is the edge they were cut at). */
const SEAM_M = 0.3;
function nodeWithin(g: RoadGraph, p: Vec2, r: number): number {
  let best = -1, bd = r;
  for (let x = Math.floor((p.x - r) / CELL); x <= Math.floor((p.x + r) / CELL); x++) for (let y = Math.floor((p.y - r) / CELL); y <= Math.floor((p.y + r) / CELL); y++) {
    for (const i of g.grid.get(gkey(x, y)) ?? []) { const dd = d(g.nodes[i], p); if (dd <= bd) { bd = dd; best = i; } }
  }
  return best;
}

/**
 * The map's street network, worked out once. The endless map only ever adds roads: those join the same network, so a new
 * piece costs its own size and node numbers stay good. (A new object each time, so whatever was worked out from it is redone.)
 */
export function roadGraph(map: MapData): RoadGraph {
  const hit = graphs.get(map);
  if (hit && hit.roads === map.roads.length) return hit.g;
  const more = hit && hit.roads < map.roads.length ? hit : null;
  const g: RoadGraph = more ? { ...more.g } : { nodes: [], adj: [], grid: new Map(), cell: CELL };
  const ids = more?.ids ?? new Map<string, number>();
  const node = (p: Vec2) => {
    const k = `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    let i = ids.get(k);
    if (i === undefined && more) {
      // A street cut at the edge of a new piece: its two halves can end a rounding error apart.
      const near = nodeWithin(g, p, SEAM_M);
      if (near >= 0) { i = near; ids.set(k, i); }
    }
    if (i === undefined) {
      i = g.nodes.length; ids.set(k, i); g.nodes.push({ x: p.x, y: p.y }); g.adj.push([]);
      const gk = gkey(Math.floor(p.x / CELL), Math.floor(p.y / CELL));
      (g.grid.get(gk) ?? g.grid.set(gk, []).get(gk)!).push(i);
    }
    return i;
  };
  for (let k = more?.roads ?? 0; k < map.roads.length; k++) for (let r = map.roads[k], i = 0; i + 1 < r.pts.length; i++) {
    const a = node(r.pts[i]), b = node(r.pts[i + 1]);
    if (a === b || g.adj[a].some(e => e.to === b)) continue;
    const len = d(g.nodes[a], g.nodes[b]);
    g.adj[a].push({ to: b, len }); g.adj[b].push({ to: a, len });
  }
  graphs.set(map, { g, roads: map.roads.length, ids });
  return g;
}

export function nearestNode(g: RoadGraph, p: Vec2): number {
  const cx = Math.floor(p.x / g.cell), cy = Math.floor(p.y / g.cell);
  let best = -1, bd = Infinity;
  for (let r = 0; r <= 8; r++) {
    for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
      for (const i of g.grid.get(gkey(x, y)) ?? []) { const dd = d(g.nodes[i], p); if (dd < bd) { bd = dd; best = i; } }
    }
    if (best >= 0 && bd <= r * g.cell) return best;
  }
  if (best >= 0) return best;
  g.nodes.forEach((n, i) => { const dd = d(n, p); if (dd < bd) { bd = dd; best = i; } });
  return best;
}

/** Road distance from every node to `target` (Dijkstra with a binary heap). */
export function flowField(g: RoadGraph, target: number): Float64Array {
  return multiField(g, [target]);
}

/** Road distance from every node to the nearest of `targets` (left out: nodes farther than `maxM`). */
function multiField(g: RoadGraph, targets: number[], maxM = Infinity): Float64Array {
  const dist = new Float64Array(g.nodes.length).fill(Infinity);
  const heap: [number, number][] = [];
  const push = (e: [number, number]) => {
    heap.push(e);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  for (const t of targets) { dist[t] = 0; push([0, t]); }
  while (heap.length) {
    const [dd, u] = pop();
    if (dd > maxM) break;
    if (dd > dist[u]) continue;
    for (const e of g.adj[u]) { const nd = dd + e.len; if (nd < dist[e.to]) { dist[e.to] = nd; push([nd, e.to]); } }
  }
  return dist;
}

// One field serves every monster heading for the same place(s); kept for the last few target sets
// (the player, the castle's sides), recomputed only when a target set changes.
const fields: { g: RoadGraph; key: string; field: Float64Array }[] = [];
export function flowFieldTo(g: RoadGraph, targets: number[], maxM = Infinity): Float64Array {
  const key = `${targets.join(',')}|${maxM}`;
  const hit = fields.find(f => f.g === g && f.key === key);
  if (hit) return hit.field;
  const field = multiField(g, targets, maxM);
  fields.unshift({ g, key, field });
  if (fields.length > 12) fields.pop();
  return field;
}

const FINAL_APPROACH_M = 4;
type Walker = { pos: Vec2; next: number };

/**
 * Walk along the streets toward the nearest of `targets` (node ids); on reaching one, head straight for
 * `final`. At each node the walker takes the neighbour with the shortest road distance to a target.
 */
export function stepToward(g: RoadGraph, m: Walker, targets: number[], final: Vec2, speed: number, dt: number, directWithinM = 0, maxM = Infinity): void {
  const field = flowFieldTo(g, targets, maxM);
  let budget = speed * dt;
  for (let guard = 0; budget > 1e-9 && guard < 50; guard++) {
    if (m.next < 0) m.next = nearestNode(g, m.pos);
    // At a target node, or already past it on the straight run to `final` (so it doesn't step back to the node).
    const at = g.nodes[m.next];
    const arrived = field[m.next] === 0 && (d(m.pos, at) < 0.05 || d(m.pos, at) + d(m.pos, final) < d(at, final) + 0.05);
    if (arrived || d(m.pos, final) <= directWithinM) {
      const dd = d(m.pos, final), st = Math.min(budget, dd);
      if (dd > 1e-9) m.pos = { x: m.pos.x + ((final.x - m.pos.x) / dd) * st, y: m.pos.y + ((final.y - m.pos.y) / dd) * st };
      return;
    }
    const goal = g.nodes[m.next], dd = d(m.pos, goal);
    if (dd > budget) { m.pos = { x: m.pos.x + ((goal.x - m.pos.x) / dd) * budget, y: m.pos.y + ((goal.y - m.pos.y) / dd) * budget }; return; }
    m.pos = { ...goal }; budget -= dd;
    if (field[m.next] === 0) continue;
    // Pick the neighbour closest (by road) to a target; on a disconnected piece of road, just keep moving.
    const opts = g.adj[m.next];
    if (!opts.length) return;
    let best = opts[0].to;
    for (const e of opts) if (field[e.to] < field[best]) best = e.to;
    m.next = best;
  }
}

/** Walk the streets away from `from`, corner by corner, and wait at the one that's farthest. */
export function stepAway(g: RoadGraph, m: Walker, from: Vec2, speed: number, dt: number): void {
  const far = (i: number) => d(g.nodes[i], from);
  let budget = speed * dt;
  for (let guard = 0; budget > 1e-9 && guard < 20; guard++) {
    if (m.next < 0) m.next = nearestNode(g, m.pos);
    if (m.next < 0) return;
    // Heading towards `from` in the middle of a street: turn round.
    if (d(m.pos, g.nodes[m.next]) > 0.05 && far(m.next) < d(m.pos, from)) {
      const back = g.adj[m.next].find(e => far(e.to) > d(m.pos, from) && d(g.nodes[e.to], m.pos) + d(m.pos, g.nodes[m.next]) < e.len + 0.1);
      if (back) m.next = back.to;
    }
    const goal = g.nodes[m.next], dd = d(m.pos, goal);
    if (dd > budget) { m.pos = { x: m.pos.x + ((goal.x - m.pos.x) / dd) * budget, y: m.pos.y + ((goal.y - m.pos.y) / dd) * budget }; return; }
    m.pos = { ...goal }; budget -= dd;
    const best = g.adj[m.next].reduce((a, e) => (far(e.to) > far(a) ? e.to : a), m.next);
    if (best === m.next) return;
    m.next = best;
  }
}

/** Whoever chases you is this near by road; farther streets aren't worth working out on a map that keeps growing. */
export const CHASE_REACH_M = 1000;
/** Walk the streets toward the player; once at their node (or within 4 m), go straight for them. */
export function stepOnRoads(g: RoadGraph, m: Walker, player: Vec2, speed: number, dt: number, maxM = Infinity): void {
  stepToward(g, m, [nearestNode(g, player)], player, speed, dt, FINAL_APPROACH_M, maxM);
}

const mains = new WeakMap<RoadGraph, Uint8Array>();
/** Which nodes belong to the biggest connected piece of the street network (1 = yes). */
export function mainNetwork(g: RoadGraph): Uint8Array {
  const hit = mains.get(g);
  if (hit) return hit;
  const comp = new Int32Array(g.nodes.length).fill(-1), sizes: number[] = [];
  for (let s = 0; s < g.nodes.length; s++) {
    if (comp[s] >= 0) continue;
    const c = sizes.length, stack = [s];
    comp[s] = c; sizes.push(0);
    while (stack.length) {
      const i = stack.pop()!;
      sizes[c] += 1;
      for (const e of g.adj[i]) if (comp[e.to] < 0) { comp[e.to] = c; stack.push(e.to); }
    }
  }
  const best = sizes.indexOf(Math.max(...sizes, 0)), out = new Uint8Array(g.nodes.length);
  for (let i = 0; i < out.length; i++) out[i] = comp[i] === best ? 1 : 0;
  mains.set(g, out);
  return out;
}

/** The node nearest `p` on the biggest connected street network. */
export function nearestMainNode(g: RoadGraph, p: Vec2): number {
  const main = mainNetwork(g);
  let best = 0, bd = Infinity;
  for (let i = 0; i < g.nodes.length; i++) {
    if (!main[i]) continue;
    const q = g.nodes[i], dd = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (dd < bd) { bd = dd; best = i; }
  }
  return best;
}
