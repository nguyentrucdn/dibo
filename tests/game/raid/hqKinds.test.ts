import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { newArsenal } from '../../../src/game/arsenal';
import { HQ_KINDS, KIND, isHq } from '../../../src/game/bossKinds';
import { newField, type Enemy } from '../../../src/game/enemies';
import { RAID, newRaid, stepRaid } from '../../../src/game/raid/raid';
import { newParty } from '../../../src/game/raid/party';
import { packRaid, raidQuest, unpackRaid } from '../../../src/net/raidSnap';
import { createSpatialIndex } from '../../../src/map/spatial';
import type { Vec2 } from '../../../src/map/types';

const map = JSON.parse(readFileSync('public/cities/hanoi-old-quarter.json', 'utf8')), env = { map, index: createSpatialIndex(map), featured: new Set<string>(), level: 1 };
const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y), DT = 1 / 30;
function raid(level: number, seed = 5) {
  const field = newField(seed), { raid: r, start } = newRaid(env, field, seed, level), ars = newArsenal(1), me = { pos: { ...start }, ars }, street = { monsters: [], items: [], nextId: 1 } as Parameters<typeof stepRaid>[1]['street'];
  const w = { field, street, players: [me] }, run = (sec: number) => { let won = false; for (let i = 0; i < sec / DT; i++) won = stepRaid(r, w, DT, env) || won; return won; };
  const kill = (ok: (e: Enemy) => boolean) => { field.enemies = field.enemies.filter(e => !ok(e)); };
  return { r, w, me, run, kill, core: () => field.enemies.find(e => isHq(e.kind)) };
}

describe('every kind of headquarters', () => {
  it('dome up until the last outpost, then what guards it, then the core; gone is won', () => {
    HQ_KINDS.forEach((kind, i) => {
      const s = raid(i + 1), t = () => s.w.field.enemies.filter(e => e.tower); expect(s.core()!.kind).toBe(kind); expect(s.r.hq.kind).toBe(kind);
      expect(t()).toHaveLength(4); expect(t().every(e => e.locked && e.idle)).toBe(true);
      s.kill(e => e.site !== undefined); s.run(0.1); expect(s.r.hq.open).toBe(true); expect(s.core()!.idle).toBeUndefined(); expect(s.core()!.locked).toBe(true); expect(t().every(e => !e.locked && !e.idle)).toBe(true);
      s.kill(e => !!e.tower); s.run(0.1); expect(s.core()!.locked).toBeUndefined();
      s.kill(e => isHq(e.kind)); expect(s.run(0.1)).toBe(true);
    });
  });
  it('the hive hatches monsters from its sacs, only so many, never on top of you, and none while you’re far', () => {
    const s = raid(2); s.kill(e => e.site !== undefined); s.r.camps = []; s.run(20); expect(s.w.street.monsters.filter(m => m.hatched)).toHaveLength(0);
    s.me.pos = { x: s.r.hq.pos.x + 24, y: s.r.hq.pos.y }; s.w.street.monsters = []; let near = Infinity, n = 0, warned = false;
    for (let i = 0; i < 40 / DT; i++) { stepRaid(s.r, s.w, DT, env); warned ||= s.w.field.enemies.some(e => e.kind === 'eggSac' && e.open); const m = s.w.street.monsters; if (m.length > n) near = Math.min(near, d(m[m.length - 1].pos, s.me.pos)); n = m.length; }
    expect(warned).toBe(true); expect(n).toBeGreaterThan(2); expect(n).toBeLessThanOrEqual(KIND.hive.most); expect(near).toBeGreaterThanOrEqual(KIND.hive.clearM - 0.01);
    s.kill(e => e.kind === 'eggSac'); s.w.street.monsters = []; s.run(20); expect(s.w.street.monsters.length).toBeGreaterThan(0);
  });
  it('the arrow follows the carrier once it flies, on a friend’s screen too', () => {
    const p = newParty(env, 5, [{ id: 'a', name: 'An' }], 4), core = p.field.enemies.find(e => e.kind === 'carrier')!; core.pos = { x: 11, y: 22 }; core.boss!.phase = 3;
    p.field.bullets.push({ kind: 'pellet', look: 'slime', pos: { x: 0, y: 0 }, vel: { x: 9, y: 0 }, r: 1, leftM: 40, flownM: 0 });
    const v = unpackRaid(JSON.parse(JSON.stringify(packRaid(p, [])))), q = raidQuest(v, 'a', p.raid, []); expect(q.raid!.hq.pos).toEqual({ x: 11, y: 22 }); expect(v.field.bullets[0].look).toBe('slime');
  });
});

describe('camps on the way', () => {
  it('several in every raid, clear of the start, the outposts and the headquarters', () => {
    for (const level of [1, 3]) for (let seed = 1; seed < 6; seed++) {
      const { r, me } = raid(level, seed); expect(r.camps.length).toBeGreaterThanOrEqual(3);
      for (const c of r.camps) for (const p of [me.pos, r.hq.pos, ...r.sites.map(x => x.pos)]) expect(d(c.pos, p)).toBeGreaterThanOrEqual(RAID.camp.clearM);
    }
  });
  it('machines, monsters and things to take come out before you’re there; once each', () => {
    const s = raid(1), c = s.r.camps[0]; s.me.pos = { x: c.pos.x + 160, y: c.pos.y }; s.r.sites.forEach(x => { x.guarded = true; }); s.r.camps = [c]; s.r.patrolIn = 1e9; s.run(0.1);
    const post = s.r.sites.length, mine = <T extends { post?: number }>(l: T[]) => l.filter(x => x.post === post);
    expect(mine(s.w.field.enemies).length).toBeGreaterThan(0); expect(mine(s.w.street.monsters)).toHaveLength(RAID.camp.monsters[0]); expect(s.w.street.items.filter(i => d(i.pos, c.pos) < 5)).toHaveLength(RAID.camp.items);
    expect(mine(s.w.field.enemies).every(e => e.idle)).toBe(true); s.me.pos = { ...c.pos }; s.run(1); expect(mine(s.w.field.enemies).some(e => !e.idle)).toBe(true); expect(s.w.street.items.filter(i => d(i.pos, c.pos) < 5)).toHaveLength(RAID.camp.items);
  });
});
