import { useCallback, useEffect, useRef, useState } from "react";
import { onSnapshot } from "firebase/firestore";
import { firebaseEnabled } from "../firebase";
import { loadLocalState, migrateState, storageKeyFor } from "../services/storage";
import { initialState } from "../data";
import { mainRef, readMain, isChunkedManifest, loadChunkedState, saveChunkedState } from "../services/cloudStore";
import { MAX_TOTAL_BYTES } from "../services/cloudChunks";
import { cleanStandaloneRoadmapTasks } from "../services/roadmapLinks.jsx";

// Same behaviour as the old useTracker hook, but the cloud copy is stored in
// chunks across many Firestore documents (100 MB per user instead of 1 MB).
// Old single-document data is read as before and migrated automatically on
// the first save, with a backup copy kept in tracker/backup-legacy.
const SAVE_DELAY = 700;
const LOAD_TIMEOUT_MS = 15000;  // chunked data can be larger, give the first read more time
const META = ["_rev", "_client"];
const stripMeta = (data) => { const copy = { ...data }; META.forEach(k => delete copy[k]); return copy; };

export function explainSyncError(err) {
  const code = String(err?.code || "").replace("firestore/", "");
  if (code === "data-too-large") return err.message;
  if (code === "permission-denied") return "Cloud sync blocked (permission-denied). Firebase console → Firestore Database → Rules mein firestore.rules publish karo, aur check karo ki database bana hua hai.";
  if (code === "not-found" || code === "failed-precondition") return `Firestore database nahi mila (${code}). Firebase console → Build → Firestore Database → Create database, phir page reload karo.`;
  if (code === "unauthenticated") return "Login expire ho gaya (unauthenticated). Sign out karke dobara login karo.";
  if (code === "unavailable" || code === "deadline-exceeded") return `Firestore tak pahunch nahi paa rahe (${code}). Internet check karo — jaise hi connect hoga, sync dobara try hoga.`;
  if (code === "invalid-argument" || code === "resource-exhausted") return `Data Firestore ke limit mein nahi aaya (${code}) — shayad bahut bada ho gaya. Settings → Data overview mein size dekho.`;
  return `Cloud sync failed (${code || "unknown"}). ${err?.message || ""}`.trim();
}
const newClientId = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// localStorage can only hold ~5 MB, so very large data lives in the cloud only.
// Never let a local save failure break the app.
function saveLocalSafely(uid, state) {
  try {
    const text = JSON.stringify(state);
    if (text.length > 4_500_000) { localStorage.removeItem(storageKeyFor(uid)); return; }
    localStorage.setItem(storageKeyFor(uid), text);
  } catch { /* device copy is optional; cloud copy is the main one */ }
}

export function useTracker(user) {
  const [state, setState] = useState(initialState);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState("");
  const loadedUid = useRef(null);
  const clientId = useRef(newClientId());
  const lastRev = useRef(0);
  const fromRemote = useRef(false);
  const saveTimer = useRef(null);
  const mainData = useRef(null);      // manifest/legacy data currently in tracker/main
  const saving = useRef(false);
  const saveAgain = useRef(false);
  const cloud = !!user && firebaseEnabled && user.uid !== "local-demo";

  // 1) first load: local copy, then the cloud copy on top
  useEffect(() => {
    if (!user) { setLoading(false); loadedUid.current = null; return; }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const local = loadLocalState(user.uid);
      let next = local;
      let needsMigration = false;
      if (cloud) {
        try {
          const data = await Promise.race([
            readMain(user.uid),
            new Promise((_, reject) => window.setTimeout(() => reject(Object.assign(new Error("Cloud read timed out"), { code: "unavailable" })), LOAD_TIMEOUT_MS)),
          ]);
          if (data) {
            mainData.current = data;
            lastRev.current = Number(data._rev) || 0;
            needsMigration = !isChunkedManifest(data);
            const cloudState = isChunkedManifest(data) ? await loadChunkedState(user.uid, data) : data;
            next = migrateState({ ...local, ...stripMeta(cloudState), settings: { ...local.settings, ...(cloudState.settings || {}) } });
          }
        } catch (err) { console.error("Firestore load failed:", err); setSyncError(explainSyncError(err)); }
      }
      if (!cancelled) {
        // Remove old standalone roadmap-topic tasks that duplicate a connected
        // slot task (overlap fix); if anything was removed, save the cleaned state.
        const cleaned = cleanStandaloneRoadmapTasks(next);
        // Legacy single-document data: let the save effect run once so it migrates to chunks right away.
        fromRemote.current = !needsMigration && cleaned === next; setState(cleaned); loadedUid.current = user.uid; setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  // 2) live updates from other devices (watch the manifest, then fetch its pieces)
  useEffect(() => {
    if (!cloud || loading || loadedUid.current !== user.uid) return undefined;
    const unsubscribe = onSnapshot(mainRef(user.uid), async (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const data = snap.data();
      if (data._client === clientId.current) { mainData.current = data; return; }
      const rev = Number(data._rev) || 0;
      if (rev <= lastRev.current) return;
      try {
        const cloudState = isChunkedManifest(data) ? await loadChunkedState(user.uid, data) : data;
        if (rev <= lastRev.current) return;   // something newer arrived while fetching
        lastRev.current = rev;
        mainData.current = data;
        const migrated = migrateState(stripMeta(cloudState));
        const cleaned = cleanStandaloneRoadmapTasks(migrated);
        fromRemote.current = cleaned === migrated;
        setState(cleaned);
        setSyncError("");
      } catch (err) { console.error("Firestore listener load failed:", err); setSyncError(explainSyncError(err)); }
    }, err => { console.error("Firestore listener failed:", err); setSyncError(explainSyncError(err)); });
    return unsubscribe;
  }, [user?.uid, loading, cloud]);

  // 3) save: local immediately, cloud shortly after you stop typing
  const pending = useRef(null);
  useEffect(() => {
    if (!user || loading || loadedUid.current !== user.uid) return undefined;
    saveLocalSafely(user.uid, state);
    if (!cloud) return undefined;
    if (fromRemote.current) { fromRemote.current = false; return undefined; }
    const save = async () => {
      window.clearTimeout(saveTimer.current); pending.current = null;
      if (saving.current) { saveAgain.current = true; return; }
      saving.current = true;
      try {
        const rev = Date.now();
        lastRev.current = Math.max(lastRev.current, rev);
        const payload = JSON.parse(JSON.stringify({ ...state, _rev: rev, _client: clientId.current }));
        mainData.current = await saveChunkedState(user.uid, payload, mainData.current);
        setSyncError("");
      } catch (err) {
        console.error("Firestore save failed:", err);
        setSyncError(explainSyncError(err));
        if (["unavailable", "deadline-exceeded"].includes(String(err?.code || "").replace("firestore/", ""))) {
          saveTimer.current = window.setTimeout(save, 10000);
        }
      } finally {
        saving.current = false;
        if (saveAgain.current) { saveAgain.current = false; saveTimer.current = window.setTimeout(save, SAVE_DELAY); }
      }
    };
    pending.current = save;
    saveTimer.current = window.setTimeout(save, SAVE_DELAY);
    return () => { window.clearTimeout(saveTimer.current); pending.current = null; };
  }, [state, user?.uid, loading, cloud]);
  useEffect(() => {
    const flush = () => { if (document.visibilityState === "hidden") pending.current?.(); };
    const leave = () => pending.current?.();
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", flush); window.removeEventListener("pagehide", leave); };
  }, []);

  const update = useCallback(updater => setState(prev => cleanStandaloneRoadmapTasks(typeof updater === "function" ? updater(prev) : updater)), []);
  return { state, update, loading, syncError, setSyncError, maxTotalBytes: MAX_TOTAL_BYTES };
}
