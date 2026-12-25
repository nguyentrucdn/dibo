import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../../src/game/battle/battle';
import { newField } from '../../src/game/enemies';
import { createFog } from '../../src/game/fog';
import { QUESTS } from '../../src/game/quests';
import type { MonsterKind, QuestEnv, SkyMonsterKind } from '../../src/game/quests/types';
import { startRun } from '../../src/game/run';
import { SKY, isSkyKind, skyKinds, stepSkyMonsters } from '../../src/game/skyMonsters';
import { clonks, hurtStreetMonster, monsterAt, stepStreetMonsters, type Street, type StreetCtx, type StreetMonster } from '../../src/game/streetMonsters';
import type { MapData } from '../../src/map/types';
import { createSpatialIndex } from '../../src/map/spatial';

// (A real city: they come from 80 m away and more.)
const map = JSON.parse(readFileSync('public/cities/hoi-an-ancient-town.json', 'utf8')) as MapData, env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
const DT = 1 / 60, KINDS = Object.keys(SKY) as SkyMonsterKind[];
const one = (kind: MonsterKind, x: number, y = 0): StreetMonster => ({ id: 1, kind, pos: { x, y }, hp: MONSTERS[kind].hp, next: -1, awake: true, frozenSec: 0 });
/** You hover at the origin, facing east. */
function world(m: StreetMonster) {
  const s: Street = { monsters: [m], webs: [], stuckSec: 0, nextId: 10, poofs: [], fx: [] }, f = newField(1), log = { hurt: 0, killed: 0 };
  const you = { pos: { x: 0, y: 0 }, heading: 0, speed: 0 };
  const c: StreetCtx = { ...you, crushTier: 0, air: true, safe: () => false, hurtYou: () => { log.hurt++; }, killed: () => { log.killed++; } };
  const run = (sec: number, each?: () => void) => { for (let t = 0; t < sec; t += DT) { stepStreetMonsters(s, DT, env, c); stepSkyMonsters(s.monsters, f, DT, you); each?.(); } };
  return { s, f, log, you, c, run };
}

describe('the monsters of the sky', () => {
  it('come one kind after another, only in Flight Survival, wasps in threes, and big ones one at a time', () => {
    expect(skyKinds(10)).toEqual([]); expect(skyKinds(20)).toEqual(['wasp']); expect(skyKinds(1e3).sort()).toEqual([...KINDS].sort());
    const seen = (quest: 'sky' | 'survival') => {
      const r = startRun(env, createFog(map), 5, quest), q = r.quest, a = q.arsenal!, got = new Set<MonsterKind>(); q.counters.sec = 600; a.giantAt = a.airshipAt = 1e9;
      for (let i = 0; i < 400; i++) {
        if (i % 4 === 0) a.monsters = []; a.monsterIn = 0; q.counters.spawnIn = 1e9; q.enemies!.enemies = []; q.enemies!.invulnSec = 1e9; q.enemies!.bullets = []; const n = a.monsters.length;
        QUESTS[quest].tick!(q, DT, env, { pos: r.vehicle.pos, heading: 0, fire: false, speed: 9, crashed: false });
        a.monsters.forEach(m => got.add(m.kind)); const fresh = a.monsters.slice(n); if (fresh[0]?.kind === 'wasp') expect(fresh).toHaveLength(3);
        for (const k of ['dragon', 'serpent', 'phoenix']) expect(a.monsters.filter(m => m.kind === k).length).toBeLessThan(2);
      }
      return got;
    };
    const sky = seen('sky'); for (const k of KINDS) expect(sky.has(k), k).toBe(true); expect(sky.has('slime')).toBe(true);
    expect([...seen('survival')].some(isSkyKind)).toBe(false);
  });
  it('wasps, the Gargoyle and the Serpent reach you; the tough ones bounce off and leave you be for a moment', () => {
    for (const k of ['wasp', 'gargoyle', 'serpent'] as const) {
      const w = world(one(k, 40)); let first = 0, t = 0; w.run(12, () => { t += DT; if (w.log.hurt && !first) first = t; if (first && t < first + 1.5) expect(w.log.hurt).toBe(1); });
      expect(w.log.hurt, k).toBeGreaterThan(0); expect(w.s.monsters.length, k).toBe(k === 'wasp' ? 0 : 1);
    }
  });
  it('a Jellyfish glows, then throws sparks all round; a Dragon breathes a fan of fire at you', () => {
    const j = world(one('jelly', 50)); let glowed = 0; j.run(SKY.jelly.everySec + SKY.jelly.chargeSec - 0.2, () => { if (j.s.monsters[0].sky!.state === 'wind') glowed += DT; }); expect(glowed).toBeGreaterThan(0.8); expect(j.f.bullets).toHaveLength(0);
    j.run(0.4); expect(j.f.bullets).toHaveLength(12); expect(Math.abs(j.f.bullets.reduce((s, b) => s + b.vel.x, 0))).toBeLessThan(1e-6); expect(j.f.bullets[0]!.look).toBe('spark');
    const d = world(one('dragon', 50)); d.run(9, () => { if (d.f.bullets.length > 5) d.f.bullets.length = 5; }); const mid = d.f.bullets[2], at = d.s.monsters[0].pos;
    expect(d.f.bullets).toHaveLength(5); expect(mid.look).toBe('fire'); expect(Math.cos(Math.atan2(mid.vel.y, mid.vel.x) - Math.atan2(-mid.pos.y, -mid.pos.x))).toBeGreaterThan(0.9); expect(Math.hypot(at.x, at.y)).toBeGreaterThan(18);
  });
  it('an Eye locks its look a moment before it fires: move then, and the ray misses', () => {
    const w = world(one('eye', 45)); let aim: number | undefined, shot: number | undefined;
    w.run(8, () => { const s = w.s.monsters[0].sky!; if (s.state === 'wind' && s.sec > SKY.eye.aimSec - 0.2 && aim === undefined) { aim = s.aim; w.you.pos = { x: 0, y: 20 }; } if (w.f.bullets.length && shot === undefined) shot = Math.atan2(w.f.bullets[0].vel.y, w.f.bullets[0].vel.x); });
    expect(shot).toBeCloseTo(aim!, 5);
    // It stands still while it's locked.
    const e = world(one('eye', 45)); let still: { x: number; y: number } | undefined, moved = 0; e.run(8, () => { const m = e.s.monsters[0], s = m.sky!; if (s.state === 'wind' && s.sec > SKY.eye.aimSec - SKY.eye.lockSec + 0.02) { still ??= { ...m.pos }; moved = Math.max(moved, Math.hypot(m.pos.x - still.x, m.pos.y - still.y)); } else still = undefined; });
    expect(moved).toBe(0);
  });
  it('a Gargoyle of stone stands still and shots clink off it; flesh again, it can be hurt', () => {
    const w = world(one('gargoyle', 300)), m = w.s.monsters[0]; w.run(SKY.gargoyle.flySec + 0.2); expect(m.sky!.state).toBe('stone');
    const at = { ...m.pos }; expect(clonks(w.s, m, { x: 1, y: 0 })).toBe(true); hurtStreetMonster(w.s, m, 3, w.c); expect(m.hp).toBe(SKY.gargoyle.hp); w.run(1); expect(m.pos).toEqual(at);
    w.run(1.2); expect(m.sky!.state).toBe('fly'); expect(clonks(w.s, m, { x: 1, y: 0 })).toBe(false); hurtStreetMonster(w.s, m, 3, w.c); expect(m.hp).toBe(SKY.gargoyle.hp - 3);
  });
  it('a Phoenix dives through you, and rises once from its egg unless you break it; it counts once', () => {
    const w = world(one('phoenix', 45)); let dived = false; w.run(9, () => { dived ||= w.s.monsters[0].sky!.state === 'dive'; }); expect(dived).toBe(true); expect(w.log.hurt).toBeGreaterThan(0);
    const e = world(one('phoenix', 200)), m = e.s.monsters[0]; e.run(0.1); hurtStreetMonster(e.s, m, 9, e.c); expect(m.sky!.state).toBe('egg'); expect(e.log.killed).toBe(0);
    e.run(SKY.phoenix.eggSec + 0.1); expect(m.sky!.state).not.toBe('egg'); expect(m.hp).toBe(SKY.phoenix.hp); hurtStreetMonster(e.s, m, 9, e.c); expect(e.s.monsters).toHaveLength(0); expect(e.log.killed).toBe(1);
  });
  it('a Serpent can be hit all along its body, which follows its head in one piece; an EMP stops any of them', () => {
    const w = world(one('serpent', 120)), m = w.s.monsters[0]; w.run(3);
    [m.pos, ...m.trail!].forEach((p, i, l) => { if (i) expect(Math.hypot(p.x - l[i - 1].x, p.y - l[i - 1].y)).toBeCloseTo(SKY.serpent.linkM, 5); }); expect(monsterAt(w.s, m.trail![9])).toBe(m);
    for (const k of KINDS) { const x = world(one(k, 60)), y = x.s.monsters[0]; x.run(0.2); y.stunSec = 1; const p = { ...y.pos }; x.run(0.8); expect(y.pos, k).toEqual(p); }
  });
});
