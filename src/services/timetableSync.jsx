// Timetable create/update logic (fix26).
// One timetable, edited as a whole table. Updating replaces the old table:
// not-yet-started copies are updated/removed/added so duplicates can never
// pile up, while started/completed copies stay as the user's record.
import { isUnstarted, rowToTask, timetableDays } from "./scheduling.js";
import { makeId } from "../utils/dates.js";

export const cleanTableRows = (rows = []) =>
  rows
    .map((r, i) => ({
      key: r.key || `row-${i}-${makeId()}`,
      name: String(r.name ?? r.title ?? "").trim(),
      description: String(r.description || ""),
      start: r.start || "",
      end: r.end || "",
      day: String(r.day ?? "").trim() ? Math.max(1, parseInt(String(r.day).replace(/\D/g, ""), 10) || 0) : "",
    }))
    .filter((r) => r.name);

export const splitTableRows = (rows = [], duration = 365) => {
  const looseRows = [];
  const dayRows = [];
  let outOfRange = 0;
  cleanTableRows(rows).forEach((r) => {
    if (r.day) {
      if (r.day <= duration) dayRows.push(r);
      else outOfRange++;
    } else looseRows.push(r);
  });
  return { looseRows, dayRows, outOfRange };
};

// Make every chosen day match `timetable.rows` exactly (for unstarted copies).
export function syncTimetable(days, timetable, startDate, duration) {
  const next = { ...days };
  const wanted = new Set(timetableDays(timetable, startDate, duration));
  const rows = timetable.rows || [];
  const rowByKey = new Map(rows.map((r) => [r.key, r]));
  let added = 0, removed = 0, updated = 0, kept = 0;
  const dayNumbers = new Set([...Object.keys(next).map(Number), ...wanted]);
  for (const d of dayNumbers) {
    const old = next[d] || { tasks: [] };
    const list = old.tasks || [];
    const seen = new Set();
    const out = [];
    for (const t of list) {
      if (t.scheduleId !== timetable.id) { out.push(t); continue; }
      const row = rowByKey.get(t.rowKey);
      if (!isUnstarted(t)) { kept++; if (row) seen.add(t.rowKey); out.push(t); continue; }
      if (!wanted.has(d) || !row || seen.has(t.rowKey)) { removed++; continue; }
      seen.add(t.rowKey);
      const patched = { ...t, name: row.name, description: row.description || "", start: row.start || "", end: row.end || "", flexible: !row.start };
      if (patched.name !== t.name || patched.description !== t.description || patched.start !== t.start || patched.end !== t.end) updated++;
      out.push(patched);
    }
    if (wanted.has(d)) {
      rows.forEach((row) => {
        if (!seen.has(row.key)) { out.push(rowToTask(row, timetable, row.key)); added++; }
      });
    }
    if (out.length !== list.length || out.some((t, i) => t !== list[i])) next[d] = { ...old, tasks: out };
  }
  return { days: next, added, removed, updated, kept };
}

// Day-specific rows from the same file/table: replace the previous set
// (matched by timetable.dayImportId), keep started/completed copies,
// and never add a duplicate of a task already on that day.
export function syncDayRows(days, timetable, dayRows = []) {
  const next = { ...days };
  const importId = timetable.dayImportId || timetable.id;
  let added = 0, removed = 0, kept = 0, skippedDuplicates = 0;
  for (const [d, value] of Object.entries(next)) {
    const list = value?.tasks || [];
    const keep = list.filter((t) => {
      const mine = t.importId === importId || t.dayImportId === importId;
      if (!mine) return true;
      if (!isUnstarted(t)) { kept++; return true; }
      removed++;
      return false;
    });
    if (keep.length !== list.length) next[d] = { ...value, tasks: keep };
  }
  dayRows.forEach((r) => {
    const old = next[r.day] || { tasks: [] };
    const list = old.tasks || [];
    const duplicate = list.some(
      (t) => t.name.trim().toLowerCase() === r.name.trim().toLowerCase() && (t.start || "") === (r.start || "") && (t.end || "") === (r.end || "")
    );
    if (duplicate) { skippedDuplicates++; return; }
    next[r.day] = {
      ...old,
      tasks: [...list, {
        id: makeId(), importId, dayImportId: importId, name: r.name, description: r.description || "",
        start: r.start || "", end: r.end || "", flexible: !r.start, status: "upcoming",
        required: true, workLogs: [],
      }],
    };
    added++;
  });
  return { days: next, added, removed, kept, skippedDuplicates };
}

// Create or update the one timetable from an edited table.
// `existing` is the timetable being updated (null on first create).
export function saveTimetableTable(state, { existing = null, name, sourceFile = "", rows, startDay, endDay, weekdays }) {
  const duration = Number(state.settings.durationDays) || 60;
  const startDate = state.settings.startDate;
  const { looseRows, dayRows, outOfRange } = splitTableRows(rows, duration);
  const timetable = {
    ...(existing || {}),
    id: existing?.id || makeId(),
    kind: "timetable",
    name: (name || existing?.name || "My timetable").trim() || "My timetable",
    sourceFile: sourceFile || existing?.sourceFile || "",
    rows: looseRows,
    dayRows,
    dayImportId: existing?.dayImportId || existing?.id || makeId(),
    startDay, endDay, weekdays,
    toEnd: endDay >= duration,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (!existing) timetable.dayImportId = timetable.id;
  let days = state.days;
  const sync = syncTimetable(days, timetable, startDate, duration);
  days = sync.days;
  const daySync = syncDayRows(days, timetable, dayRows);
  days = daySync.days;
  const schedules = [timetable, ...(state.schedules || []).filter((x) => x.id !== timetable.id)];
  const dayCount = timetableDays(timetable, startDate, duration).length;
  // Record every create/update in Import history (newest first) and point
  // "Last import" at this save so the bottom undo bar stays current.
  const now = new Date().toISOString();
  const historyEntry = {
    id: makeId(),
    name: timetable.name,
    fileName: timetable.sourceFile || "",
    action: existing ? "Table updated" : "Timetable created",
    taskCount: looseRows.length + dayRows.length,
    at: now,
  };
  const importHistory = [historyEntry, ...(state.importHistory || [])].slice(0, 50);
  const lastImport = {
    name: timetable.name,
    fileName: timetable.sourceFile || timetable.name,
    taskCount: sync.added + daySync.added,
    importId: timetable.dayImportId,
    timetableId: timetable.id,
    at: now,
  };
  return {
    state: { ...state, days, schedules, importHistory, lastImport },
    timetable,
    stats: { ...sync, dayAdded: daySync.added, dayRemoved: daySync.removed, kept: sync.kept + daySync.kept, skippedDuplicates: daySync.skippedDuplicates, outOfRange, dayCount, rowCount: looseRows.length, dayRowCount: dayRows.length },
  };
}
