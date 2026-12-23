import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUESTS } from '../../../src/game/quests';
import { MONSTERS, WALL_M } from '../../../src/game/battle/battle';
import { newAbilities, pressSkill, tickAbilities } from '../../../src/game/abilities';
import { roadGraph } from '../../../src/game/quests/roadGraph';
import { createSpatialIndex, surfaceAt } from '../../../src/map/spatial';
import type { MapData } from '../../../src/map/types';
import type { Monster, QuestEnv } from '../../../src/game/quests/types';

/**
 * On real streets round real castles: a parked tank with a zombie at its nose or tail presses Deflect. The zombie must
 * be thrown clear, and what happens after it lands must not lose the game (it walks on from there).
 */
describe.each(['hoi-an-ancient-town', 'can-tho-ninh-kieu', 'da-lat-centre', 'saigon-district-1'])('Deflect beside the castle: %s', city => {
  it('throws the monster clear, and neither the castle nor a heart is lost in the next 2 s', () => {
    const map: MapData = JSON.parse(readFileSync(`public/cities/${city}.json`, 'utf8'));
    const env: QuestEnv = { map, index: createSpatialIndex(map), featured: new Set(), level: 1 };
    const nodes = roadGraph(map).nodes, bad: string[] = [];
    let tried = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const fresh = QUESTS.fight.start(env, seed).quest, { castle } = fresh.fight!, wall = castle.r + WALL_M;
      const far = (p: { x: number; y: number }) => Math.hypot(p.x - castle.pos.x, p.y - castle.pos.y);
      for (const me of nodes.filter(n => far(n) < wall + 14 && far(n) > wall)) for (let h = 0; h < 8; h++) {
        const heading = (h * Math.PI) / 4, pos = { x: me.x + Math.cos(heading) * 5, y: me.y + Math.sin(heading) * 5 };
        const s = surfaceAt(env.index, pos);
        if (far(pos) < wall + 0.5 || s === 'building' || s === 'water') continue;
        const q = structuredClone(fresh), b = q.fight!, ab = (q.abilities = newAbilities('deflect'));
        const m: Monster = { id: 9999, kind: 'zombie', pos: { ...pos }, hp: MONSTERS.zombie.hp, next: -1 };
        b.monsters = [m]; b.toSpawn = 99; b.spawnInSec = 1e9; b.itemInSec = 1e9;
        tried++;
        pressSkill(ab, q, me, heading);
        let moved = 0;
        for (let i = 0; i < 120 && q.over === false; i++) {
          QUESTS.fight.tick!(q, 1 / 60, env, { pos: me, heading, fire: false, speed: 0, crashed: false });
          tickAbilities(ab, 1 / 60);
          if (i === 0) moved = Math.hypot(m.pos.x - pos.x, m.pos.y - pos.y);
        }
        const why = q.over ? `over: ${q.over}` : q.counters.hearts < 3 ? 'lost a heart' : moved < 5 ? `thrown only ${moved.toFixed(1)} m` : '';
        if (why) bad.push(`seed ${seed} h${h} ${me.x.toFixed(0)},${me.y.toFixed(0)}: ${why}`);
      }
    }
    expect(tried).toBeGreaterThan(20);
    expect(bad, `${bad.length} of ${tried}`).toEqual([]);
  }, 20_000);
});
