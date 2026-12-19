import { describe, expect, it } from 'vitest';
import type { BattlePlayer } from '../../src/game/battle/types';
import { matchClock, matchHud, rankLines, resultTitle, skillButton } from '../../src/net/matchView';
import type { DrawnBattle, Results } from '../../src/net/protocol';

const pl = (id: string, role: 'defender' | 'attacker', o: Partial<BattlePlayer> = {}): BattlePlayer => ({
  id, name: id.toUpperCase(), role, pos: { x: 0, y: 0 }, heading: 0, hearts: 3, weapon: 1, zaps: 0, cooldownSec: 0, invulnSec: 0, respawnSec: 0,
  breakIns: 0, squashes: 0, squashCooldownSec: 0, hp: role === 'attacker' ? 3 : 0, look: role === 'attacker' ? 'zombie' : null, skillCooldownSec: 0, skillSec: 0, stunSec: 0, stuckSec: 0, ...o,
});
const view = (mode: 'coop' | 'versus', players: BattlePlayer[], o: Partial<DrawnBattle> = {}): DrawnBattle => ({
  mode, players, monsters: [], shots: [], items: [], poofs: [], puddles: [], webs: [], castle: { pos: { x: 0, y: 0 }, r: 20, gates: [] },
  wave: 1, breakIns: 0, timeLeftSec: 200, over: false, bannerSec: 0, ...o,
});

describe('matchHud', () => {
  it('co-op: the wave task and my own fight badge', () => {
    const h = matchHud(view('coop', [pl('a', 'defender', { zaps: 4, hearts: 2, weapon: 3 }), pl('me', 'defender', { zaps: 7, hearts: 1, weapon: 2 })]), 'me');
    expect(h.task).toBe('Wave 2/4: guard the castle!');
    expect(h.badge).toBe('💥 7 · ♥ · ⚡2');
  });
  it('versus defender: break-ins out of 3 and the defender line', () => {
    const h = matchHud(view('versus', [pl('me', 'defender', { zaps: 2 }), pl('x', 'attacker')], { breakIns: 1 }), 'me');
    expect(h.task).toContain('🏰 1/3');
    expect(h.task).toContain('Keep the attackers out!');
    expect(h.badge).toBe('💥 2 · ♥♥♥ · ⚡1');
  });
  it('versus attacker: break-ins out of 3, the attacker line, and my break-ins / squashes / hit points', () => {
    const h = matchHud(view('versus', [pl('d', 'defender'), pl('me', 'attacker', { breakIns: 2, squashes: 1, hp: 2 })], { breakIns: 2 }), 'me');
    expect(h.task).toContain('🏰 2/3');
    expect(h.task).toContain('Break into the castle!');
    expect(h.badge).toBe('🏰 2 · 💢 1 · ♥♥');
  });
  it('knocked out: counts down to coming back', () => {
    expect(matchHud(view('coop', [pl('me', 'defender', { respawnSec: 3.2, hearts: 0 })]), 'me').task).toBe('Back in 4…');
    expect(matchHud(view('versus', [pl('me', 'attacker', { respawnSec: 0.4 })]), 'me').task).toBe('Back in 1…');
  });
  it('not in the round (dropped): nothing to show', () => {
    expect(matchHud(view('coop', [pl('a', 'defender')]), 'me')).toEqual({ task: '', badge: '' });
  });
});

const res = (mode: Results['mode'], winner: Results['winner'], players: Partial<Results['players'][number]>[]): Results => ({
  mode, winner,
  players: players.map((p, i) => ({ id: `p${i}`, name: `P${i}`, role: 'defender', zaps: 0, breakIns: 0, squashes: 0, coins: 0, mvp: false, ...p })),
});

describe('rankLines', () => {
  it('co-op: ranked by zaps, MVP and (you) marked', () => {
    const r = res('coop', 'castle', [{ id: 'a', name: 'Ann', zaps: 3 }, { id: 'b', name: 'Bo', zaps: 9, mvp: true }, { id: 'c', name: 'Cy', zaps: 5 }]);
    const lines = rankLines(r, 'c');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^1\. Bo .*💥 9.*MVP/);
    expect(lines[1]).toMatch(/^2\. Cy \(you\).*💥 5/);
    expect(lines[1]).not.toContain('MVP');
    expect(lines[2]).toMatch(/^3\. Ann .*💥 3/);
  });
  it('versus: winning team first, each team by score; attackers show break-ins and squashes', () => {
    const r = res('versus', 'attackers', [
      { id: 'd1', name: 'Dee', role: 'defender', zaps: 8 },
      { id: 'd2', name: 'Dan', role: 'defender', zaps: 12 },
      { id: 'x1', name: 'Xi', role: 'attacker', breakIns: 1, squashes: 4 },
      { id: 'x2', name: 'Xo', role: 'attacker', breakIns: 2, squashes: 0, mvp: true },
    ]);
    const lines = rankLines(r, 'd1');
    expect(lines[0]).toContain('Attackers');
    expect(lines[1]).toMatch(/Xo.*🏰 2.*💢 0.*MVP/);
    expect(lines[2]).toMatch(/Xi.*🏰 1.*💢 4/);
    expect(lines[3]).toContain('Defenders');
    expect(lines[4]).toMatch(/Dan.*💥 12/);
    expect(lines[5]).toMatch(/Dee \(you\).*💥 8/);
    expect(lines).toHaveLength(6);
  });
  it('versus: a team nobody played on is left out', () => {
    const lines = rankLines(res('versus', 'defenders', [{ id: 'd', name: 'D', role: 'defender', zaps: 1 }]), 'd');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Defenders');
  });
});

describe('resultTitle', () => {
  it('names the winner, and whether my side won', () => {
    expect(resultTitle(res('coop', 'castle', [{ id: 'me' }]), 'me')).toEqual({ title: 'Castle saved!', won: true });
    expect(resultTitle(res('coop', 'monsters', [{ id: 'me' }]), 'me')).toEqual({ title: 'The monsters broke in!', won: false });
    expect(resultTitle(res('versus', 'attackers', [{ id: 'me', role: 'defender' }]), 'me')).toEqual({ title: 'Attackers win!', won: false });
    expect(resultTitle(res('versus', 'defenders', [{ id: 'me', role: 'defender' }]), 'me')).toEqual({ title: 'Defenders win!', won: true });
  });
});

describe('matchClock', () => {
  it('before the first snapshot shows the full round time in the normal colour, not a red 0s', () => {
    expect(matchClock(null)).toEqual({ text: '300s', urgent: false });
  });
  it('then counts down from the snapshots, red under 15 s', () => {
    expect(matchClock(view('coop', [], { timeLeftSec: 123.2 }))).toEqual({ text: '124s', urgent: false });
    expect(matchClock(view('coop', [], { timeLeftSec: 14.5 }))).toEqual({ text: '15s', urgent: true });
    expect(matchClock(view('coop', [], { timeLeftSec: 0 }))).toEqual({ text: '0s', urgent: true });
  });
});

describe('skillButton', () => {
  it("shows the look's skill name, or seconds left while recharging", () => {
    expect(skillButton(pl('a', 'attacker', { look: 'zombie' }))).toBe('ROAR');
    expect(skillButton(pl('a', 'attacker', { look: 'brute' }))).toBe('CHARGE');
    expect(skillButton(pl('a', 'attacker', { look: 'ghost' }))).toBe('VANISH');
    expect(skillButton(pl('a', 'attacker', { look: 'slime' }))).toBe('GOO');
    expect(skillButton(pl('a', 'attacker', { look: 'slime', skillCooldownSec: 6.2 }))).toBe('7s');
    expect(skillButton(null, 'brute')).toBe('CHARGE');
    expect(['bat', 'frog', 'spider'].map(k => skillButton(pl('a', 'attacker', { look: k as never })))).toEqual(['FLY', 'JUMP', 'WEB']);
  });
});
