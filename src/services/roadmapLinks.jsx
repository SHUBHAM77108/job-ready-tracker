// Roadmap <-> daily task linking.
//
// A roadmap can be connected to one or more daily tasks by name
// (roadmap.connectedTasks = ["Concept study (today's roadmap topic)", "Concept study 2"]).
// A connected task shows that roadmap's topic for the day inside the task card,
// instead of creating a separate duplicate task.
//
// Backward compatible: a roadmap saved before this feature has no connectedTasks
// field, and is treated as connected to the old "Concept study" slot, so existing
// data keeps working with nothing for the user to do. An explicit empty array
// means "not connected to any task".
//
// Multiple slots, same roadmap, same day: topics advance in order. The first
// connected slot (by start time) shows the day's first topic, the second slot
// shows the next topic in the roadmap sequence, the third the one after, and
// so on. Topic dates/schedule are never changed by this display logic.
import { isActive, isRoadmapSlot, taskRange } from "./scheduling";

export const normalizeTaskName = (name) =>
  String(name || "").trim().toLowerCase().replace(/\s+/g, " ");

export const cleanConnectedTasks = (list) => {
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).forEach((name) => {
    const clean = String(name || "").trim();
    const key = normalizeTaskName(clean);
    if (clean && !seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  });
  return out;
};

// null = legacy roadmap (no field yet) -> old Concept study behaviour.
// []   = user explicitly disconnected it from every task.
export const connectedNamesOf = (roadmap) =>
  Array.isArray(roadmap?.connectedTasks) ? cleanConnectedTasks(roadmap.connectedTasks) : null;

export const isTaskConnectedToRoadmap = (task, roadmap) => {
  if (!task || task.topicId) return false;
  const names = connectedNamesOf(roadmap);
  if (names === null) return isRoadmapSlot(task);
  const key = normalizeTaskName(task.name);
  return names.some((n) => normalizeTaskName(n) === key);
};

export const allRoadmapsOf = (state) => {
  const list = state?.roadmaps || [];
  if (list.length) return list;
  if ((state?.roadmap || []).length) {
    return [{ id: "roadmap-default", name: "My learning roadmap", topics: state.roadmap }];
  }
  return [];
};

// Task names the user can connect a roadmap to: timetable rows first, then
// names that actually appear in daily tasks, most frequent first.
export function taskNameOptions(state) {
  const counts = new Map();
  const add = (name, weight = 1) => {
    const clean = String(name || "").trim();
    if (!clean) return;
    const key = normalizeTaskName(clean);
    const prev = counts.get(key);
    counts.set(key, { name: prev?.name || clean, count: (prev?.count || 0) + weight });
  };
  (state?.schedules || []).forEach((s) =>
    (s?.rows || []).forEach((row) => add(row?.name || row?.title || row?.task, 100))
  );
  Object.values(state?.days || {}).forEach((d) =>
    (d?.tasks || []).forEach((t) => {
      if (!t.topicId) add(t.name);
    })
  );
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map((x) => x.name)
    .slice(0, 40);
}

const byStartTime = (a, b) => {
  const ra = taskRange(a);
  const rb = taskRange(b);
  if (ra && rb) return ra[0] - rb[0] || ra[1] - rb[1];
  if (ra) return -1;
  if (rb) return 1;
  return String(a.name || "").localeCompare(String(b.name || ""));
};

// Topics in roadmap order from `day` onwards (that day's topics first).
const topicSequenceFrom = (roadmap, day) =>
  (roadmap?.topics || [])
    .map((topic, index) => ({ topic, index }))
    .filter(({ topic }) => Number(topic.day) >= Number(day))
    .sort((a, b) => Number(a.topic.day) - Number(b.topic.day) || a.index - b.index)
    .map(({ topic }) => topic);

// For one daily task, which roadmap topics should it show?
// Returns [{ roadmapId, roadmapName, topics, slotIndex, slotCount }] —
// one entry per roadmap connected to this task. Empty array = not connected.
export function linkedRoadmapTopics(state, day, task, dayTasks) {
  if (!task || task.topicId) return [];
  const entries = [];
  for (const roadmap of allRoadmapsOf(state)) {
    if (!isTaskConnectedToRoadmap(task, roadmap)) continue;
    const slots = (dayTasks || [])
      .filter((t) => isActive(t) && isTaskConnectedToRoadmap(t, roadmap))
      .sort(byStartTime);
    const slotIndex = Math.max(0, slots.findIndex((t) => t.id === task.id));
    const slotCount = Math.max(1, slots.length);
    const todays = (roadmap.topics || []).filter((t) => Number(t.day) === Number(day));
    let topics = [];
    if (todays.length) {
      if (slotCount === 1) {
        topics = todays;
      } else {
        const sequence = topicSequenceFrom(roadmap, day);
        topics = sequence[slotIndex] ? [sequence[slotIndex]] : [];
      }
    }
    entries.push({
      roadmapId: roadmap.id,
      roadmapName: roadmap.name || "Roadmap",
      topics,
      slotIndex,
      slotCount,
    });
  }
  return entries;
}
