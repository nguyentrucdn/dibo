import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/game/rng';
import { inviteUrl, isCode, joinCodeFromUrl, newCode, peerIdFor } from '../../src/net/codes';

describe('game codes', () => {
  it('newCode makes HAVOC-XXX from the unambiguous alphabet', () => {
    const rng = createRng(7);
    for (let i = 0; i < 200; i++) expect(newCode(rng)).toMatch(/^HAVOC-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{3}$/);
  });
  it('isCode is case-insensitive and rejects look-alikes', () => {
    expect(isCode('havoc-7kq')).toBe(true);
    expect(isCode('HAVOC-0OI')).toBe(false);
    expect(isCode('HAVOC-7K')).toBe(false);
  });
  it('peerIdFor lower-cases the full code', () => {
    expect(peerIdFor('HAVOC-7KQ')).toBe('dibo-havoc-7kq');
    expect(peerIdFor('havoc-7kq')).toBe('dibo-havoc-7kq');
  });
  it('joinCodeFromUrl reads ?join=', () => {
    expect(joinCodeFromUrl('https://x/dibo/?join=havoc-7kq')).toBe('HAVOC-7KQ');
    expect(joinCodeFromUrl('https://x/dibo/?a=1&join=HAVOC-7KQ')).toBe('HAVOC-7KQ');
    expect(joinCodeFromUrl('https://x/dibo/?join=junk')).toBeNull();
    expect(joinCodeFromUrl('https://x/dibo/')).toBeNull();
    expect(joinCodeFromUrl('not a url')).toBeNull();
  });
  it('inviteUrl builds the share link', () => {
    expect(inviteUrl('https://nguyentrucdn.github.io', '/dibo/', 'HAVOC-7KQ')).toBe('https://nguyentrucdn.github.io/dibo/?join=HAVOC-7KQ');
  });
});
