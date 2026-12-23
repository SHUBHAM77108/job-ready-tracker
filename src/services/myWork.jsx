// "My work" belongs to ONE day's copy of a task — the record of what was
// actually done that day (e.g. the CodePen link for the variable practice
// questions solved in Concept study on Day 2). It is the opposite of
// Resources (services/taskResources.jsx), which belong to the task name and
// show on that task every day. My work added on Day 1 must never appear on
// the same-named task on Day 2.
//
// Storage (backward compatible): task.myWork = [ { id, kind, title, url,
// text } ] — the same item shape as a resource, kept in its own field so
// shared resources can never leak in and old data needs no migration.
// Older per-day records (task.work.note, task.work.images, task.workLogs)
// stay where they are and are only read for display in the My work pop-up.

export const myWorkItems = (task) =>
  (Array.isArray(task?.myWork) ? task.myWork : []).filter(
    (item) => item && String((item.kind === "text" ? item.text : item.url) || "").trim()
  );

// What this day already recorded before My work existed: the day's own
// note, its images and its work-log entries. Shared resource links
// (task.work.links) are deliberately NOT part of this.
export function legacyDayWork(task) {
  const note = String(task?.work?.note || "").trim();
  const images = (task?.work?.images || []).filter((im) => String(im?.url || "").trim());
  const logs = (task?.workLogs || []).filter(
    (log) => String(log?.note || "").trim() || String(log?.url || "").trim() || Number(log?.minutes) > 0
  );
  return { note, images, logs, count: (note ? 1 : 0) + images.length + logs.length };
}

export const myWorkCount = (task) => myWorkItems(task).length + legacyDayWork(task).count;

// Save the My work list for one task on one day only. Every other day —
// including the same-named task tomorrow — is left exactly as it was, and
// the task's note/images/shared links are untouched.
export function withMyWork(state, dayNumber, taskId, items) {
  const clean = (items || [])
    .filter((item) => item && String((item.kind === "text" ? item.text : item.url) || "").trim())
    .map((item) => ({ ...item }));
  const day = state?.days?.[dayNumber];
  if (!day) return state;
  const tasks = (day.tasks || []).map((task) => {
    if (task.id !== taskId) return task;
    if (!clean.length) {
      const { myWork: _old, ...rest } = task;
      return rest;
    }
    return { ...task, myWork: clean, myWorkUpdatedAt: new Date().toISOString() };
  });
  return { ...state, days: { ...state.days, [dayNumber]: { ...day, tasks } } };
}
