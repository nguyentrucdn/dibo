/**
 * An Anywhere map is sent to guests in pieces, each one `mapChunk` message. PeerJS refuses a message of
 * MAX_MSG_BYTES or more, and a piece's JSON can be far bigger than its length in characters (every `"` becomes `\"`,
 * "ố" is 3 bytes), so pieces are cut by their size *on the wire*: at most CHUNK_BYTES of escaped UTF-8 each, which
 * leaves plenty of room under MAX_MSG_BYTES for the rest of the message. Small pieces also let the guest show progress.
 */
export const CHUNK_BYTES = 12000;

/** UTF-8 bytes of `s[i]` (and the code unit after it, for an emoji) once inside a JSON string, and how many units that was. */
function encodedAt(s: string, i: number): [bytes: number, units: number] {
  const c = s.charCodeAt(i);
  if (c === 0x22 || c === 0x5c) return [2, 1]; // \" and \\
  if (c < 0x20) return [c === 8 || c === 9 || c === 10 || c === 12 || c === 13 ? 2 : 6, 1]; // \n ... or \u0001
  if (c < 0x80) return [1, 1];
  if (c < 0x800) return [2, 1];
  if (c >= 0xd800 && c <= 0xdbff) {
    const d = s.charCodeAt(i + 1);
    if (d >= 0xdc00 && d <= 0xdfff) return [4, 2]; // a pair (emoji): kept together
  }
  if (c >= 0xd800 && c <= 0xdfff) return [6, 1]; // a lone half is sent as \udxxx
  return [3, 1];
}

/** Cut a map's JSON into pieces of at most `maxBytes` once JSON-encoded (an empty map is one empty piece). */
export function chunkMap(json: string, maxBytes = CHUNK_BYTES): string[] {
  if (json.length === 0) return [''];
  const out: string[] = [];
  let start = 0, bytes = 0;
  for (let i = 0; i < json.length;) {
    const [b, u] = encodedAt(json, i);
    if (bytes + b > maxBytes && i > start) {
      out.push(json.slice(start, i));
      start = i;
      bytes = 0;
    }
    bytes += b;
    i += u;
  }
  out.push(json.slice(start));
  return out;
}

/** Collects pieces in any order (repeats are ignored); hands back the whole JSON once every piece is in. */
export class MapAssembler {
  private parts: (string | undefined)[] = [];
  private got = 0;
  private total = 0;

  /** Share of the pieces received so far, 0..1. */
  get progress(): number { return this.total ? this.got / this.total : 0; }

  add(i: number, n: number, data: string): string | null {
    if (!Number.isInteger(i) || !Number.isInteger(n) || n < 1 || i < 0 || i >= n) return null;
    if (n !== this.total) { this.parts = new Array<string | undefined>(n); this.got = 0; this.total = n; }
    if (this.parts[i] === undefined) { this.parts[i] = data; this.got++; }
    return this.got === n ? this.parts.join('') : null;
  }
}
