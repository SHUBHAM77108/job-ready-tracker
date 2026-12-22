// Wrappers around scheduling.js: weekly off days (skipWeekdays) + no duplicate task when a
// day already shows the topic inside its "Concept study" slot. Kept in a .jsx file because
// plain .js files cannot be edited from Muse on the user's PC; logic itself is plain JS.
import {
  isActive,
  isLooseTopic,
  isRoadmapSlot,
  placeNewTopics as basePlaceNewTopics,
  retargetTopicTasks as baseRetargetTopicTasks,
  scheduleTopics as baseScheduleTopics,
  taskRange,
  toMin,
  weekdayOf,
} from "./scheduling";

export const cleanSkipWeekdays = (list) =>
  [...new Set((Array.isArray(list) ? list : []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();

export const isSkipDay = (startDate, day, skipWeekdays) =>
  !!startDate && cleanSkipWeekdays(skipWeekdays).includes(weekdayOf(startDate, day));

// First day on/after `day` that is not a weekly off day (never moves a topic backwards).
export const nextStudyDay = (startDate, day, skipWeekdays) => {
  let d = Math.max(1, Number(day) || 1);
  if (!startDate || !cleanSkipWeekdays(skipWeekdays).length) return d;
  while (isSkipDay(startDate, d, skipWeekdays)) d++;
  return d;
};

// A task counts as a roadmap slot if it is the old "Concept study" slot OR its
// name is one of the tasks this roadmap is connected to (connectedTasks).
const normName = (n) => String(n || "").trim().toLowerCase().replace(/\s+/g, " ");
const isSlotTask = (t, connectedNames) =>
  !!t && !t.topicId && (isRoadmapSlot(t) || (connectedNames || []).some((n) => normName(n) === normName(t.name)));
const slotOn = (days, day, connectedNames) =>
  (days?.[day]?.tasks || []).find((t) => isActive(t) && isSlotTask(t, connectedNames));

// Remove topic tasks that duplicate a "Concept study" slot on the same day.
// Only tasks whose id is in `onlyIds` (newly created) are considered when given.
function dropSlotDuplicates(days, onlyIds = null, anyTime = false, connectedNames = []) {
  const next = { ...days };
  let dropped = 0;
  for (const [d, value] of Object.entries(next)) {
    const slot = slotOn(next, d, connectedNames);
    if (!slot) continue;
    const slotRange = taskRange(slot);
    if (!slotRange) continue;
    const list = value?.tasks || [];
    const kept = list.filter((t) => {
      const standalone = !!t.topicId || t.source === "roadmap" || /^\s*(today'?s\s+)?roadmap\s+topic\s*[:\-]/i.test(t.name || "");
      if (!standalone || t.scheduleId || (onlyIds && !onlyIds.has(t.id))) return true;
      const range = taskRange(t);
      const dup = anyTime || (range && range[0] < slotRange[1] && slotRange[0] < range[1]);
      if (dup) dropped++;
      return !dup;
    });
    if (kept.length !== list.length) next[d] = { ...value, tasks: kept };
  }
  return { days: next, dropped };
}

const taskIds = (days) => {
  const ids = new Set();
  Object.values(days || {}).forEach((v) => (v?.tasks || []).forEach((t) => ids.add(t.id)));
  return ids;
};

export function placeNewTopics({ topics, days, duration, roadmapId = null, minutes = 60, skipWeekdays = [], startDate = null, connectedNames = [] }) {
  const placedDay = {};
  const adjusted = topics.map((topic) => {
    const d = Number(topic.day);
    if (!(d >= 1)) return topic;
    // Repeating topics (e.g. Every Sunday) keep the exact day the user chose,
    // even when that day is a weekly off day for the rest of the roadmap.
    const nd = topic.repeatTopic || topic.keepDay ? d : nextStudyDay(startDate, d, skipWeekdays);
    if (nd !== d) placedDay[topic.id] = nd;
    // A connected slot task is present that day and already shows the topic
    // inside its card: drop the topic's own time so no standalone duplicate
    // task is created, whatever time the topic had.
    const slot = slotOn(days, nd, connectedNames);
    if (slot && toMin(topic.start) !== null) {
      return { ...topic, day: nd, start: "", end: "" };
    }
    return nd === d ? topic : { ...topic, day: nd };
  });
  const before = taskIds(days);
  const res = basePlaceNewTopics({ topics: adjusted, days, duration, roadmapId, minutes });
  const createdIds = new Set([...taskIds(res.days)].filter((id) => !before.has(id)));
  const cleaned = dropSlotDuplicates(res.days, createdIds, true, connectedNames);
  return {
    ...res,
    days: cleaned.days,
    created: Math.max(0, res.created - cleaned.dropped),
    viaSlot: res.viaSlot + cleaned.dropped,
    placedDay: { ...placedDay, ...res.placedDay },
  };
}

export function scheduleTopics({ topics, days, duration, startDay = 1, perDay = 2, minutes = 60, windowStart = "09:00", windowEnd = "21:00", roadmapId = null, skipWeekdays = [], startDate = null, connectedNames = [] }) {
  const per = Math.max(1, perDay);
  // Give loose topics explicit study days first (counting only study days), and move
  // explicit topics off weekly off days, then let the base scheduler place the tasks.
  let cursor = nextStudyDay(startDate, Math.max(1, startDay), skipWeekdays);
  let usedOnCursor = 0;
  const adjusted = topics.map((topic) => {
    const d = Number(topic.day);
    if (d >= 1) {
      const nd = nextStudyDay(startDate, d, skipWeekdays);
      return nd === d ? topic : { ...topic, day: nd };
    }
    if (topic.completed) return topic;
    const day = cursor;
    usedOnCursor++;
    if (usedOnCursor >= per) {
      usedOnCursor = 0;
      cursor = nextStudyDay(startDate, cursor + 1, skipWeekdays);
    }
    return { ...topic, day };
  });
  const before = taskIds(days);
  const res = baseScheduleTopics({ topics: adjusted, days, duration, startDay, perDay, minutes, windowStart, windowEnd, roadmapId });
  const createdIds = new Set([...taskIds(res.days)].filter((id) => !before.has(id)));
  const cleaned = dropSlotDuplicates(res.days, createdIds, true, connectedNames);
  // Topics whose duplicate task was dropped are shown in the slot on their placed day.
  const placedDay = { ...res.placedDay };
  adjusted.forEach((t) => { if (Number(t.day) >= 1 && !(t.id in placedDay)) placedDay[t.id] = Number(t.day); });
  return {
    ...res,
    days: cleaned.days,
    created: Math.max(0, res.created - cleaned.dropped),
    viaSlot: cleaned.dropped,
    placedDay,
  };
}

export function retargetTopicTasks(days, assign, connectedNames = []) {
  const moved = baseRetargetTopicTasks(days, assign);
  return dropSlotDuplicates(moved, null, true, connectedNames).days;
}

export function spreadTopicsAcrossDays(topics, { startDay = 1, perDay = 1, duration, skipWeekdays = [], startDate = null }) {
  const loose = topics.filter((t) => isLooseTopic(t, duration));
  const studyDays = [];
  for (let d = Math.max(1, startDay); d <= duration; d++) {
    if (!isSkipDay(startDate, d, skipWeekdays)) studyDays.push(d);
  }
  const per = Math.max(perDay, Math.ceil(loose.length / Math.max(1, studyDays.length)) || 1);
  const assign = {}, prev = {};
  loose.forEach((t, i) => {
    assign[t.id] = studyDays[Math.min(studyDays.length - 1, Math.floor(i / per))] ?? duration;
    prev[t.id] = Number(t.day) >= 1 ? Number(t.day) : null;
  });
  const lastDay = loose.length ? Math.max(...Object.values(assign)) : startDay;
  return { assign, prev, count: loose.length, perDay: per, lastDay };
}
