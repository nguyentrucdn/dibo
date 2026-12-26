import type { Rng } from '../game/rng';

/** Letters and digits that can't be mistaken for each other (no I, L, O, 0, 1). */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PREFIX = 'HAVOC-';
const CODE_LEN = 3;
const CODE_RE = new RegExp(`^${PREFIX}[${ALPHABET}]{${CODE_LEN}}$`);

/** A fresh game code like HAVOC-7KQ. */
export function newCode(rng: Rng): string {
  let s = PREFIX;
  for (let i = 0; i < CODE_LEN; i++) s += ALPHABET[Math.floor(rng() * ALPHABET.length)];
  return s;
}

/** Is this a game code? Case-insensitive; spaces around it are ignored. */
export function isCode(s: string): boolean {
  return CODE_RE.test(s.trim().toUpperCase());
}

/** The PeerJS id the host registers under: `dibo-` + lower-case code (so `dibo-havoc-7kq`; the game was called Dibo at first). */
export function peerIdFor(code: string): string {
  return `dibo-${code.trim().toLowerCase()}`;
}

/** The code in a `?join=` link, normalised to upper case, or null if there isn't a valid one. */
export function joinCodeFromUrl(href: string): string | null {
  let raw: string | null;
  try {
    raw = new URL(href).searchParams.get('join');
  } catch {
    return null;
  }
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  return isCode(code) ? code : null;
}

/** The link a host shares so friends land straight in their lobby. */
export function inviteUrl(origin: string, path: string, code: string): string {
  return `${origin}${path}?join=${encodeURIComponent(code)}`;
}
