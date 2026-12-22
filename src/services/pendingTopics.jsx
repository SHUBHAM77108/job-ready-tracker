// Missed / pending roadmap topics.
//
// Agar kisi din emergency ki wajah se topic complete na ho, to agle din app
// poochhta hai: (a) sab aage shift kar do — pending aur uske baad ke saare
// topics cascade mein aage khisak jayein, weekly-off din skip karke, taaki ek
// din mein do topics ka burden na pade; ya (b) main extra time mein kar lunga —
// schedule waisa hi rahe, pending topic aaj ke saath "pending" label mein dikhe.
//
// Backward compatible: purane data mein pendingExtra field nahi hota, woh
// khaali mana jaata hai. Topic ki date/completed ke alawa kuch nahi badalta.
import { syncTopicTasks } from "./scheduling";
import { retargetTopicTasks, cleanSkipWeekdays } from "./schedulingFix.jsx";
import { allRoadmapsOf, connectedNamesOf } from "./roadmapLinks.jsx";

const weekdayOfDay = (startDate, day) => {
  const base = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return -1;
  return (base.getDay() + Number(day) - 1) % 7;
};

export const isOffDay = (startDate, day, skipWeekdays) =>
  cleanSkipWeekdays(skipWeekdays).includes(weekdayOfDay(startDate, day));

// Pehla study day jo `day` par ya uske baad aaye (weekly off skip).
export const nextStudyDayFrom = (startDate, day, skipWeekdays) => {
  let d = Math.max(1, Number(day) || 1);
  if (!cleanSkipWeekdays(skipWeekdays).length) return d;
  while (isOffDay(startDate, d, skipWeekdays)) d++;
  return d;
};

// `day` se `offset` study din aage (weekly off din gine nahi jaate).
export const addStudyDays = (startDate, day, offset, skipWeekdays) => {
  let d = Number(day);
  let left = Math.max(0, Number(offset) || 0);
  while (left > 0) {
    d++;
    if (!isOffDay(startDate, d, skipWeekdays)) left--;
  }
  return d;
};

// fromDay ke baad toDay tak kitne study din padte hain (toDay shamil).
const studyOffsetBetween = (startDate, fromDay, toDay, skipWeekdays) => {
  let count = 0;
  for (let d = Number(fromDay) + 1; d <= Number(toDay); d++) {
    if (!isOffDay(startDate, d, skipWeekdays)) count++;
  }
  return count;
};

const extraIdsOf = (state) =>
  new Set((Array.isArray(state?.pendingExtra) ? state.pendingExtra : []).map((x) => x.topicId));

// Har roadmap ke pending topics (date beet gayi, complete nahi).
// Extra-time ke liye chune gaye topics banner se alag `extra` mein aate hain.
export function pendingGroups(state, today) {
  const extraIds = extraIdsOf(state);
  const groups = [];
  const extra = [];
  for (const roadmap of allRoadmapsOf(state)) {
    const pending = (roadmap.topics || [])
      .filter((t) => Number(t.day) >= 1 && Number(t.day) < today && !t.completed)
      .sort((a, b) => Number(a.day) - Number(b.day));
    const bannerTopics = pending.filter((t) => !extraIds.has(t.id));
    pending
      .filter((t) => extraIds.has(t.id))
      .forEach((topic) => extra.push({ roadmapId: roadmap.id, roadmapName: roadmap.name || "Roadmap", topic }));
    if (bannerTopics.length) {
      groups.push({
        roadmap,
        topics: bannerTopics,
        daysMissed: new Set(bannerTopics.map((t) => Number(t.day))).size,
        earliestDay: Number(bannerTopics[0].day),
      });
    }
  }
  return { groups, extra };
}

// Shift ka plan: pending ka sabse pehla topic aaj (ya agle study din) par
// aaye, aur uske baad ke saare incomplete topics utne hi study din aage
// khisken. Completed topics aur purani dates nahi hilti.
export function planShift(state, roadmap, today) {
  const startDate = state.settings.startDate;
  const skipWeekdays = cleanSkipWeekdays(roadmap.skipWeekdays);
  const topics = roadmap.topics || [];
  const pending = topics
    .filter((t) => Number(t.day) >= 1 && Number(t.day) < today && !t.completed)
    .sort((a, b) => Number(a.day) - Number(b.day));
  if (!pending.length) return null;
  const earliestDay = Number(pending[0].day);
  const targetDay = nextStudyDayFrom(startDate, today, skipWeekdays);
  const offset = studyOffsetBetween(startDate, earliestDay, targetDay, skipWeekdays);
  const assign = {};
  let lastDay = 0;
  topics.forEach((t) => {
    const d = Number(t.day);
    if (d >= earliestDay && !t.completed) {
      assign[t.id] = addStudyDays(startDate, d, offset, skipWeekdays);
      lastDay = Math.max(lastDay, assign[t.id]);
    } else if (d >= 1) {
      lastDay = Math.max(lastDay, d);
    }
  });
  const oldLastDay = Math.max(0, ...topics.map((t) => Number(t.day) || 0));
  return {
    assign,
    pendingCount: pending.length,
    movedCount: Object.keys(assign).length,
    earliestDay,
    targetDay,
    offset,
    oldLastDay,
    newLastDay: lastDay,
    newDuration: Math.max(Number(roadmap.durationDays) || 0, lastDay),
  };
}

const withRoadmapTopics = (state, roadmapId, nextTopics, extra = {}) => {
  const roadmaps = state.roadmaps || [];
  const exists = roadmaps.some((r) => r.id === roadmapId);
  const nextRoadmaps = exists
    ? roadmaps.map((r) => (r.id === roadmapId ? { ...r, ...extra, topics: nextTopics } : r))
    : [...roadmaps, { id: roadmapId, name: "My learning roadmap", ...extra, topics: nextTopics }];
  const isActive = !state.activeRoadmapId || state.activeRoadmapId === roadmapId || !exists;
  return { ...state, roadmaps: nextRoadmaps, ...(isActive ? { roadmap: nextTopics } : {}) };
};

// Shift apply karo: topic dates + unse bane daily tasks dono aage khisken,
// duration zaroorat par badh jaye. Extra-time list se shifted topics hat jayein.
export function applyShift(state, roadmapId, today) {
  const roadmap = allRoadmapsOf(state).find((r) => r.id === roadmapId);
  if (!roadmap) return state;
  const plan = planShift(state, roadmap, today);
  if (!plan || !plan.offset) return state;
  const nextTopics = (roadmap.topics || []).map((t) =>
    plan.assign[t.id] ? { ...t, day: plan.assign[t.id] } : t
  );
  const connected = connectedNamesOf(roadmap) || [];
  const days = retargetTopicTasks(state.days || {}, plan.assign, connected);
  const pendingExtra = (Array.isArray(state.pendingExtra) ? state.pendingExtra : []).filter(
    (x) => !(x.roadmapId === roadmapId && plan.assign[x.topicId])
  );
  return {
    ...withRoadmapTopics(state, roadmapId, nextTopics, { durationDays: plan.newDuration }),
    days,
    pendingExtra,
  };
}

// "Main extra time mein kar lunga": schedule nahi badalta, pending topics
// aaj ke saath pending label mein dikhte rahenge jab tak complete na hon.
export function markExtraTime(state, roadmapId, topicIds) {
  const existing = Array.isArray(state.pendingExtra) ? state.pendingExtra : [];
  const have = new Set(existing.map((x) => x.topicId));
  const added = topicIds
    .filter((id) => !have.has(id))
    .map((topicId) => ({ roadmapId, topicId, markedAt: new Date().toISOString() }));
  return { ...state, pendingExtra: [...existing, ...added] };
}

export function completePendingTopic(state, roadmapId, topicId) {
  const roadmap = allRoadmapsOf(state).find((r) => r.id === roadmapId);
  if (!roadmap) return state;
  const nextTopics = (roadmap.topics || []).map((t) =>
    t.id === topicId ? { ...t, completed: true, completedAt: new Date().toISOString() } : t
  );
  const pendingExtra = (Array.isArray(state.pendingExtra) ? state.pendingExtra : []).filter(
    (x) => x.topicId !== topicId
  );
  return {
    ...withRoadmapTopics(state, roadmapId, nextTopics),
    days: syncTopicTasks(state.days || {}, topicId, true),
    pendingExtra,
  };
}

// Pichhle kuch dinon ke incomplete daily tasks (roadmap topic wale chhodkar).
// Timetable roz repeat hota hai, isliye inhe shift nahi karte — sirf gin kar
// bata dete hain taaki user pichhla din kholkar complete/skip kar sake.
export function missedDailyTaskCount(state, today, lookback = 3) {
  let count = 0;
  for (let d = Math.max(1, today - lookback); d < today; d++) {
    (state.days?.[d]?.tasks || []).forEach((t) => {
      if (!t.topicId && !["completed", "skipped"].includes(t.status)) count++;
    });
  }
  return count;
}
