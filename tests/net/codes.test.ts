import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/game/rng';
import { inviteUrl, isCode, joinCodeFromUrl, newCode, peerIdFor } from '../../src/net/codes';

describe('game codes', () => {
  it('newCode makes DIBO-XXX from the unambiguous alphabet', () => {
    const rng = createRng(7);
    for (let i = 0; i < 200; i++) expect(newCode(rng)).toMatch(/^DIBO-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{3}$/);
  });
  it('isCode is case-insensitive and rejects look-alikes', () => {
    expect(isCode('dibo-7kq')).toBe(true);
    expect(isCode('DIBO-0OI')).toBe(false);
    expect(isCode('DIBO-7K')).toBe(false);
  });
  it('peerIdFor lower-cases the full code', () => {
    expect(peerIdFor('DIBO-7KQ')).toBe('dibo-dibo-7kq');
    expect(peerIdFor('dibo-7kq')).toBe('dibo-dibo-7kq');
  });
  it('joinCodeFromUrl reads ?join=', () => {
    expect(joinCodeFromUrl('https://x/dibo/?join=dibo-7kq')).toBe('DIBO-7KQ');
    expect(joinCodeFromUrl('https://x/dibo/?a=1&join=DIBO-7KQ')).toBe('DIBO-7KQ');
    expect(joinCodeFromUrl('https://x/dibo/?join=junk')).toBeNull();
    expect(joinCodeFromUrl('https://x/dibo/')).toBeNull();
    expect(joinCodeFromUrl('not a url')).toBeNull();
  });
  it('inviteUrl builds the share link', () => {
    expect(inviteUrl('https://nguyentrucdn.github.io', '/dibo/', 'DIBO-7KQ')).toBe('https://nguyentrucdn.github.io/dibo/?join=DIBO-7KQ');
  });
});
