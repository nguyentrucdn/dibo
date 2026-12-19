import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chunkMap, MapAssembler } from '../../src/net/mapTransfer';
import { MAX_MSG_BYTES, wireBytes, type Msg } from '../../src/net/protocol';

const shuffle = <T>(a: T[], seed = 7): T[] => {
  const r = [...a];
  let s = seed;
  for (let i = r.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

describe('map transfer', () => {
  const json = JSON.stringify({ nodes: Array.from({ length: 5000 }, (_, i) => ({ id: i, x: i * 1.5, y: -i, name: `Phố ${i} 🍜` })) });

  it('chunks reassemble in any order', () => {
    const chunks = chunkMap(json, 1000);
    expect(chunks.length).toBeGreaterThan(10);
    const asm = new MapAssembler();
    let out: string | null = null;
    const order = shuffle(chunks.map((c, i) => [i, c] as const));
    order.forEach(([i, c], k) => {
      out = asm.add(i, chunks.length, c);
      if (k < order.length - 1) expect(out).toBeNull();
    });
    expect(out).toBe(json);
  });

  it('a 2 MB map is at most 180 chunks', () => {
    const big = 'x'.repeat(2 * 1024 * 1024);
    const chunks = chunkMap(big);
    expect(chunks.length).toBeLessThanOrEqual(180);
    expect(chunks.join('')).toBe(big);
  });

  it('duplicate chunks are harmless', () => {
    const chunks = chunkMap(json, 4000);
    const asm = new MapAssembler();
    expect(asm.add(0, chunks.length, chunks[0])).toBeNull();
    expect(asm.add(0, chunks.length, chunks[0])).toBeNull();
    let out: string | null = null;
    for (let i = 1; i < chunks.length; i++) out = asm.add(i, chunks.length, chunks[i]);
    expect(out).toBe(json);
  });

  it('an empty map is one chunk', () => {
    expect(chunkMap('')).toEqual(['']);
    expect(new MapAssembler().add(0, 1, '')).toBe('');
  });
});

describe('map chunks fit in one PeerJS message', () => {
  const real = readFileSync(resolve(__dirname, '../../public/cities/lisbon-baixa-alfama.json'), 'utf8');
  const asMsgs = (json: string): Msg[] => {
    const chunks = chunkMap(json);
    return chunks.map((data, i) => ({ t: 'mapChunk', i, n: chunks.length, data }));
  };

  it('every mapChunk message of a real map is under MAX_MSG_BYTES, and the map comes back whole', () => {
    const json = JSON.stringify(JSON.parse(real)); // as the host sends it
    const msgs = asMsgs(json);
    for (const m of msgs) expect(wireBytes(m)).toBeLessThan(MAX_MSG_BYTES);
    const asm = new MapAssembler();
    let out: string | null = null;
    for (const m of msgs) if (m.t === 'mapChunk') out = asm.add(m.i, m.n, m.data);
    expect(out).toBe(json);
  });

  it('also when nearly every character needs escaping or several UTF-8 bytes', () => {
    const nasty = '"\\\n'.repeat(20000) + 'Phố 🍜 '.repeat(20000) + '\u0001'.repeat(20000);
    const msgs = asMsgs(nasty);
    for (const m of msgs) expect(wireBytes(m)).toBeLessThan(MAX_MSG_BYTES);
    expect(msgs.map(m => (m.t === 'mapChunk' ? m.data : '')).join('')).toBe(nasty);
  });

  it('never splits an emoji between two chunks', () => {
    const chunks = chunkMap('a' + '🍜'.repeat(5000), 100);
    const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    for (const c of chunks) expect(lone.test(c)).toBe(false);
  });
});
