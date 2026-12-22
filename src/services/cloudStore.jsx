// Chunked cloud storage for the tracker.
//
// Old system: the whole tracker lived in ONE Firestore document
// (users/{uid}/tracker/main), so it was capped by Firestore's 1 MiB
// per-document limit.
//
// New system: the tracker JSON is split into ~700 KB pieces, each saved as
// its own document in the same collection:
//   users/{uid}/tracker/main            -> small "manifest" pointing at the pieces
//   users/{uid}/tracker/chunk-{gen}-{i} -> piece i of generation {gen}
//   users/{uid}/tracker/backup-legacy   -> one-time copy of the old single document
// The existing Firestore rules already allow the user to read/write any
// document under users/{uid}/tracker/, so no rules change is needed.
// Total supported size: 100 MB per user (see cloudChunks.jsx).
//
// Safety:
// - Pieces are written first, the manifest last, so a half-finished save
//   never replaces good data; readers always see a complete generation.
// - Each save uses a new generation id, so two devices saving at the same
//   time cannot mix each other's pieces.
// - The previous generation is kept; only the one before it is deleted.
// - Before the first chunked save, the old single-document data is copied
//   to backup-legacy. If anything fails before the manifest is written,
//   the old data is still exactly where it was (fallback).

import { doc, getDoc, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { splitIntoChunks, joinChunks, utf8ByteLength, MAX_TOTAL_BYTES } from "./cloudChunks";

const trackerDoc = (uid, id) => doc(db, "users", uid, "tracker", id);
export const mainRef = (uid) => trackerDoc(uid, "main");
const chunkId = (gen, i) => `chunk-${gen}-${i}`;

// Firestore batches are limited (500 writes / ~10 MiB), so commit pieces in small groups.
const BATCH_PIECES = 8;

async function writePieces(uid, gen, pieces) {
  for (let start = 0; start < pieces.length; start += BATCH_PIECES) {
    const batch = writeBatch(db);
    pieces.slice(start, start + BATCH_PIECES).forEach((text, offset) => {
      batch.set(trackerDoc(uid, chunkId(gen, start + offset)), { text });
    });
    await batch.commit();
  }
}

async function deletePieces(uid, gen, count) {
  if (!gen || !count) return;
  for (let start = 0; start < count; start += 100) {
    const batch = writeBatch(db);
    for (let i = start; i < Math.min(count, start + 100); i++) {
      batch.delete(trackerDoc(uid, chunkId(gen, i)));
    }
    await batch.commit().catch(() => {}); // cleanup is best-effort
  }
}

// Read the manifest/legacy document. Returns null when nothing is saved yet.
export async function readMain(uid) {
  const snap = await getDoc(mainRef(uid));
  return snap.exists() ? snap.data() : null;
}

export function isChunkedManifest(data) {
  return !!data && data._chunked === true;
}

// Fetch and join all pieces of a chunked manifest, returning the parsed state object.
export async function loadChunkedState(uid, manifest) {
  const count = Number(manifest.chunkCount) || 0;
  const snaps = await Promise.all(
    Array.from({ length: count }, (_, i) => getDoc(trackerDoc(uid, chunkId(manifest.gen, i))))
  );
  const pieces = snaps.map((snap, i) => {
    if (!snap.exists()) throw new Error(`Cloud data ka hissa ${i + 1}/${count} nahi mila.`);
    return String(snap.data().text ?? "");
  });
  return JSON.parse(joinChunks(pieces));
}

// Save the whole state (already includes _rev/_client) in chunked form.
// `previous` is the manifest/legacy data currently in `main` (or null).
// Throws an Error with code "data-too-large" when over the 100 MB limit.
export async function saveChunkedState(uid, payload, previous) {
  const text = JSON.stringify(payload);
  const totalBytes = utf8ByteLength(text);
  if (totalBytes > MAX_TOTAL_BYTES) {
    throw Object.assign(
      new Error(`Data ${Math.round(totalBytes / 1024 / 1024)} MB ho gaya hai — 100 MB ki limit se zyada, isliye cloud par save nahi hua.`),
      { code: "data-too-large" }
    );
  }
  const pieces = splitIntoChunks(text);
  const gen = String(payload._rev);

  // One-time migration backup: keep the old single-document data untouched in backup-legacy.
  if (previous && !isChunkedManifest(previous)) {
    try {
      const backupSnap = await getDoc(trackerDoc(uid, "backup-legacy"));
      if (!backupSnap.exists()) await setDoc(trackerDoc(uid, "backup-legacy"), previous);
    } catch { /* backup is best-effort; the old document is still in main until the manifest lands */ }
  }

  await writePieces(uid, gen, pieces);

  const manifest = {
    _chunked: true,
    _rev: payload._rev,
    _client: payload._client,
    gen,
    chunkCount: pieces.length,
    totalBytes,
    prevGen: isChunkedManifest(previous) ? previous.gen : null,
    prevChunkCount: isChunkedManifest(previous) ? Number(previous.chunkCount) || 0 : 0,
  };
  await setDoc(mainRef(uid), manifest);

  // Delete the generation before the previous one (previous is kept as a safety copy).
  if (isChunkedManifest(previous) && previous.prevGen) {
    deletePieces(uid, previous.prevGen, Number(previous.prevChunkCount) || 0);
  }
  return manifest;
}

export { deleteDoc };
