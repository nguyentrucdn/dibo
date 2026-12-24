import { describe, it, expect } from 'vitest';
import { newAbilities } from '../../src/game/abilities';
import { MONSTERS } from '../../src/game/battle/battle';
import { Meetings } from '../../src/game/firstMeeting';
import { CHASE_REACH_M, flowFieldTo, nearestMainNode, nearestNode, roadGraph } from '../../src/game/quests/roadGraph';
import { createRng } from '../../src/game/rng';
import { resolveQuest } from '../../src/game/save';
import { stepStreetMonsters, type Street } from '../../src/game/streetMonsters';
import { hanoiEnv } from '../fixtures/unchanged';

describe('bugs that were reported or noted', () => {
  it('Surprise me never brings the same game twice in a row, and still brings them all', () => {
    let last: ReturnType<typeof resolveQuest> | undefined; const seen = new Set<string>();
    for (let i = 0; i < 300; i++) { const k = resolveQuest('surprise', createRng(i), last); expect(k).not.toBe(last); seen.add(k); last = k; }
    expect([...seen].sort()).toEqual(['batch', 'classic', 'combo', 'taxi']);
    expect(resolveQuest('pup', createRng(1), 'pup')).toBe('pup');
  });
  it('a frog always gets to you while you stand still, never hopping back and forth over a block', () => {
    const g = roadGraph(hanoiEnv.map), rng = createRng(3), stuck: string[] = [];
    for (let k = 0; k < 40; k++) {
      const you = { ...g.nodes[nearestMainNode(g, { x: (rng() - 0.5) * 600, y: (rng() - 0.5) * 600 })] }, field = flowFieldTo(g, [nearestNode(g, you)], CHASE_REACH_M);
      const from = g.nodes.findIndex((_, i) => field[i] > 60 && field[i] < 120 && i % 7 === k % 7); if (from < 0) continue;
      const s: Street = { monsters: [{ id: 1, kind: 'frog', pos: { ...g.nodes[from] }, hp: 2, next: -1, awake: true, frozenSec: 0 }], webs: [], stuckSec: 0, nextId: 2, poofs: [], fx: [] };
      let hit = false; const need = field[from] / (MONSTERS.frog.speed * 1.3) + 15;
      for (let t = 0; t < need && !hit; t += 1 / 20) stepStreetMonsters(s, 1 / 20, hanoiEnv, { pos: you, heading: 0, speed: 0, crushTier: 0, ab: newAbilities('emp'), safe: () => false, hurtYou: () => { hit = true; }, killed: () => {} });
      if (!hit) stuck.push(`${k}: from ${from}`);
    }
    expect(stuck).toEqual([]);
  });
  it('a tip cut short by another banner comes again; one you had time to read doesn’t', () => {
    const m = new Meetings([]); expect(m.step(0.1, ['beetle'], false)).toBe('beetle');
    m.step(0.5, [], false); expect(m.cutShort()).toBe(true); expect(m.met).toEqual([]);
    let again = 0; for (let i = 0; i < 60; i++) if (m.step(0.1, ['beetle'], i < 15)) again++; expect(again).toBe(1);
    expect(m.cutShort()).toBe(false); expect(m.met).toEqual(['beetle']);
  });
});
