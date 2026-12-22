// Pure chunking helpers for cloud storage (no Firebase imports, so they can be unit-tested).
// Firestore allows at most ~1 MiB per document, so the tracker JSON is split into
// pieces of at most CHUNK_BYTES (UTF-8 bytes) and stored across many documents.
// Total supported size: MAX_TOTAL_BYTES (100 MB) per user.

export const CHUNK_BYTES = 700 * 1024;              // safely below Firestore's 1 MiB document limit
export const MAX_TOTAL_BYTES = 100 * 1024 * 1024;   // 100 MB per user
export const WARN_TOTAL_BYTES = 90 * 1024 * 1024;   // warn when close to the limit

const encoder = new TextEncoder();

// UTF-8 byte length of a single code point.
function codePointBytes(cp) {
  if (cp < 0x80) return 1;
  if (cp < 0x800) return 2;
  if (cp < 0x10000) return 3;
  return 4;
}

export function utf8ByteLength(text) {
  return encoder.encode(text).length;
}

// Split a string into chunks whose UTF-8 size is at most maxBytes each.
// Splits only between code points, so joinChunks(splitIntoChunks(s)) === s exactly.
export function splitIntoChunks(text, maxBytes = CHUNK_BYTES) {
  const chunks = [];
  let current = "";
  let currentBytes = 0;
  for (const ch of text) {                 // iterates by code point (surrogate pairs stay together)
    const b = codePointBytes(ch.codePointAt(0));
    if (currentBytes + b > maxBytes && current.length > 0) {
      chunks.push(current);
      current = "";
      currentBytes = 0;
    }
    current += ch;
    currentBytes += b;
  }
  if (current.length > 0 || chunks.length === 0) chunks.push(current);
  return chunks;
}

export function joinChunks(chunks) {
  return chunks.join("");
}
