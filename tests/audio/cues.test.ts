import { describe, it, expect } from 'vitest';
import { cueSnap, cues } from '../../src/audio/cues';
import type { QuestState, Stop } from '../../src/game/quests/types';

const stop = (id: string, role: 'pickup' | 'dropoff', status: Stop['status']): Stop =>
  ({ id, role, status, poi: { id, name: id, kind: 'other', pos: { x: 0, y: 0 }, tags: {} }, target: { x: 0, y: 0 }, num: 0, featured: false });
const quest = (over: QuestState['over'], stops: Stop[], extra: Partial<QuestState> = {}): QuestState =>
  ({ kind: 'classic', stops, timeLeftSec: 60, totalTimeSec: 60, over, seed: 1, counters: {}, ...extra } as QuestState);
const still = { pos: { x: 0, y: 0 }, heading: 0, speed: 0, wobbleSec: 0 };

describe('sound cues from what changed', () => {
  it('picking up chimes; a drop-off mid-run dings; the last one leaves it to the finish fanfare', () => {
    const a = cueSnap(quest(false, [stop('p', 'pickup', 'active'), stop('d', 'dropoff', 'waiting')]), still);
    const b = cueSnap(quest(false, [stop('p', 'pickup', 'done'), stop('d', 'dropoff', 'active')]), still);
    expect(cues(a, b)).toEqual(['pickup']);
    const c = cueSnap(quest(false, [stop('p', 'pickup', 'done'), stop('d', 'dropoff', 'done'), stop('e', 'dropoff', 'active')]), still);
    expect(cues(b, c)).toEqual(['deliver']);
    const d = cueSnap(quest('complete', [stop('p', 'pickup', 'done'), stop('d', 'dropoff', 'done'), stop('e', 'dropoff', 'done')]), still);
    expect(cues(c, d)).toEqual([]);
  });

  it('a race counts down 3, 2, 1, go — and dings through gates', () => {
    const r = (countdown: number, gatesDone: number) => cueSnap(quest(false, [0, 1, 2].map(i => stop(`g${i}`, 'dropoff', i < gatesDone ? 'done' : 'active')),
      { kind: 'race', race: { countdown } as QuestState['race'] }), still);
    expect(cues(null, r(3, 0))).toEqual(['count']);
    expect(cues(r(3, 0), r(2.5, 0))).toEqual([]);
    expect(cues(r(2.5, 0), r(1.9, 0))).toEqual(['count']);
    expect(cues(r(0.1, 0), r(0, 0))).toEqual(['go']);
    expect(cues(r(0, 0), r(0, 1))).toEqual(['ding']);
  });

  it('the pup woofs; a crash bumps', () => {
    const pq = (ttl: number | null) => quest(false, [], { kind: 'pup', pup: { woof: ttl === null ? null : { pos: { x: 0, y: 0 }, ttl } } as QuestState['pup'] });
    expect(cues(cueSnap(pq(null), still), cueSnap(pq(2.5), still))).toEqual(['woof']);
    expect(cues(cueSnap(pq(2.5), still), cueSnap(pq(2.4), still))).toEqual([]);
    expect(cues(cueSnap(quest(false, []), still), cueSnap(quest(false, []), { ...still, wobbleSec: 0.6 }))).toEqual(['bump']);
  });
});
