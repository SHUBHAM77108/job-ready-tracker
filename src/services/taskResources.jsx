// Resources belong to the task NAME, not to one day's copy of the task.
//
// If a video / playlist / website link is added to "English speaking
// practice" on Day 1, the same link shows on that task on Day 2, Day 3 and
// every other day, so the user can always see which resource they are
// following for that task. Adding, editing or deleting from any day (or from
// the Timetable & resources page) changes it everywhere at once.
//
// Storage (backward compatible):
// - state.taskResources = { [taskNameKey]: { name, links, updatedAt } }
//   holds the shared list, so even a task created later with the same name
//   shows the resources.
// - The same links are also mirrored into task.work.links on every existing
//   copy of the task, which is where older versions of the app (and the
//   "Notes, resources & images" pop-up) have always kept them. Old links that
//   only exist on one day are picked up when reading, so nothing is lost.

export const taskResourceKey = (name) =>
  String(name || "").trim().toLowerCase().replace(/\s+/g, " ");

const linkIdentity = (link) => {
  const kind = link?.kind || "link";
  const value = kind === "text" ? link?.text : link?.url;
  return `${kind}:${String(value || "").trim().toLowerCase().replace(/\/+$/, "")}`;
};

// One copy of each link, even if the same link was saved on several days
// (older data) with different ids.
export function dedupeLinks(links) {
  const seenIds = new Set();
  const seenUrls = new Set();
  const out = [];
  for (const link of links || []) {
    if (!link || !String((link.kind === "text" ? link.text : link.url) || "").trim()) continue;
    const urlKey = linkIdentity(link);
    if ((link.id && seenIds.has(link.id)) || seenUrls.has(urlKey)) continue;
    if (link.id) seenIds.add(link.id);
    seenUrls.add(urlKey);
    out.push(link);
  }
  return out;
}

const sortedDayEntries = (days) =>
  Object.entries(days || {})
    .map(([d, v]) => [Number(d), v])
    .filter(([d]) => Number.isFinite(d))
    .sort((a, b) => a[0] - b[0]);

// Map of taskNameKey -> shared links, merging the shared store with any
// links still saved on individual days (old data).
export function buildTaskResourceMap(state) {
  const map = new Map();
  const add = (name, links) => {
    const key = taskResourceKey(name);
    if (!key || !(links || []).length) return;
    map.set(key, dedupeLinks([...(map.get(key) || []), ...links]));
  };
  for (const entry of Object.values(state?.taskResources || {})) {
    add(entry?.name, entry?.links);
  }
  for (const [, day] of sortedDayEntries(state?.days)) {
    for (const task of day?.tasks || []) add(task.name, task.work?.links);
  }
  return map;
}

export function sharedLinksForTask(state, taskOrName) {
  const name = typeof taskOrName === "string" ? taskOrName : taskOrName?.name;
  return buildTaskResourceMap(state).get(taskResourceKey(name)) || [];
}

// Every task that has resources, grouped by task name (for the
// Timetable & resources page). A group knows on how many days the task
// appears, and one example copy to open the pop-up from.
export function taskResourceGroups(state) {
  const groups = new Map();
  const groupFor = (name) => {
    const key = taskResourceKey(name);
    if (!key) return null;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name: String(name).trim(),
        links: [],
        days: [],
        exampleDay: null,
        exampleTask: null,
      });
    }
    return groups.get(key);
  };

  for (const [dayNumber, day] of sortedDayEntries(state?.days)) {
    for (const task of day?.tasks || []) {
      const group = groupFor(task.name);
      if (!group) continue;
      if (!group.days.includes(dayNumber)) group.days.push(dayNumber);
      if (!group.exampleTask) {
        group.exampleDay = dayNumber;
        group.exampleTask = task;
      }
      group.links = dedupeLinks([...group.links, ...(task.work?.links || [])]);
    }
  }
  // Shared lists whose task no longer exists on any day still show up,
  // so saved resources are never silently lost.
  for (const entry of Object.values(state?.taskResources || {})) {
    const group = groupFor(entry?.name);
    if (group) group.links = dedupeLinks([...(entry?.links || []), ...group.links]);
  }

  return [...groups.values()].filter((g) => g.links.length > 0);
}

const sameLinks = (a, b) =>
  (a || []).length === (b || []).length &&
  (a || []).every((link, i) =>
    link.id === b[i]?.id && link.url === b[i]?.url && (link.title || "") === (b[i]?.title || "") &&
    (link.kind || "link") === (b[i]?.kind || "link") && (link.text || "") === (b[i]?.text || ""));

// Save the shared link list for a task name: updates the shared store and
// mirrors the links into every day's copy of that task, keeping each day's
// own note and images untouched.
export function withTaskResourceLinks(state, taskName, links) {
  const key = taskResourceKey(taskName);
  const clean = dedupeLinks(links).map((link) => ({ ...link }));

  const taskResources = { ...(state?.taskResources || {}) };
  if (clean.length) {
    taskResources[key] = {
      name: String(taskName || "").trim(),
      links: clean,
      updatedAt: new Date().toISOString(),
    };
  } else {
    delete taskResources[key];
  }

  let daysChanged = false;
  const days = {};
  for (const [dayKey, day] of Object.entries(state?.days || {})) {
    const tasks = day?.tasks || [];
    let dayChanged = false;
    const nextTasks = tasks.map((task) => {
      if (taskResourceKey(task.name) !== key) return task;
      if (sameLinks(task.work?.links, clean)) return task;
      dayChanged = true;
      const note = task.work?.note || "";
      const images = task.work?.images || [];
      if (!note.trim() && !images.length && !clean.length) {
        const { work: _old, ...rest } = task;
        return rest;
      }
      return {
        ...task,
        work: { note, images, links: clean, updatedAt: new Date().toISOString() },
      };
    });
    days[dayKey] = dayChanged ? { ...day, tasks: nextTasks } : day;
    if (dayChanged) daysChanged = true;
  }

  return { ...state, taskResources, days: daysChanged ? days : state.days };
}
