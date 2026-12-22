import { useState } from "react";
import { CalendarClock, Check, Clock3, TriangleAlert, X } from "lucide-react";
import Button from "./Button";
import Modal from "./Modal";
import { dayDate, formatDate, localDateString, roadmapDayForDate } from "../utils/dates";
import {
  applyShift,
  completePendingTopic,
  markExtraTime,
  missedDailyTaskCount,
  pendingGroups,
  planShift,
} from "../services/pendingTopics.jsx";

// Pichhle dinon ke pending roadmap topics par app poochhta hai:
// sab aage shift kar do, ya main extra time mein kar lunga.
// "Baad mein poochho" dabane par aaj ke liye band ho jaata hai,
// agle din pending bacha ho to phir dikhta hai.
const DISMISS_KEY = "pendingTopicsDismissed";

const readDismissed = () => {
  try {
    return JSON.parse(localStorage.getItem(DISMISS_KEY) || "{}");
  } catch {
    return {};
  }
};

export default function PendingTopicsBanner({ state, update, flash }) {
  const [confirm, setConfirm] = useState(null); // { group, plan }
  const [dismissed, setDismissed] = useState(readDismissed);

  const today = roadmapDayForDate(state.settings.startDate);
  const todayKey = localDateString(new Date());
  const { groups, extra } = pendingGroups(state, today);
  const missedTasks = missedDailyTaskCount(state, today);

  const signatureOf = (group) => group.topics.map((t) => t.id).join(",");
  const visibleGroups = groups.filter(
    (g) => dismissed[g.roadmap.id] !== `${todayKey}:${signatureOf(g)}`
  );

  if (!visibleGroups.length && !extra.length) return null;

  const dismiss = (group) => {
    const next = { ...dismissed, [group.roadmap.id]: `${todayKey}:${signatureOf(group)}` };
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // localStorage band ho to sirf is session ke liye band rahega.
    }
  };

  const doShift = () => {
    const { group, plan } = confirm;
    update((s) => applyShift(s, group.roadmap.id, today));
    setConfirm(null);
    flash(
      `Done — ${plan.movedCount} topics shifted forward. The last topic is now on ${formatDate(
        dayDate(state.settings.startDate, plan.newLastDay)
      )}.`
    );
  };

  const doExtra = (group) => {
    update((s) => markExtraTime(s, group.roadmap.id, group.topics.map((t) => t.id)));
    flash("OK — the pending topic will stay with today so you can complete it in extra time.");
  };

  const doComplete = (item) => {
    update((s) => completePendingTopic(s, item.roadmapId, item.topic.id));
    flash(`Marked complete: ${item.topic.title}`);
  };

  return (
    <>
      {visibleGroups.map((group) => (
        <section className="panel pending-banner" key={group.roadmap.id} aria-label="Pending topics">
          <div className="pending-banner-head">
            <span className="pending-banner-icon">
              <TriangleAlert size={18} />
            </span>
            <div>
              <strong>
                {group.topics.length} pending topic
                {group.topics.length === 1 ? "" : "s"} in {group.roadmap.name || "Roadmap"}
                
              </strong>
              <p>
                {group.daysMissed === 1
                  ? "Yesterday's topic was not completed."
                  : `Topics from the last ${group.daysMissed} days were not completed.`}{" "}
                What would you like to do — shift everything forward, or complete it in extra time?
              </p>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Ask later"
              title="Ask later"
              onClick={() => dismiss(group)}
            >
              <X size={16} />
            </button>
          </div>
          <ul className="pending-topic-list">
            {group.topics.slice(0, 6).map((topic) => (
              <li key={topic.id}>
                <span className="pending-topic-name">{topic.title}</span>
                <small>{formatDate(dayDate(state.settings.startDate, Number(topic.day)))}</small>
              </li>
            ))}
            {group.topics.length > 6 && <li className="pending-topic-more">…and {group.topics.length - 6} more topics</li>}
          </ul>
          {missedTasks > 0 && (
            <p className="pending-missed-note">
              {missedTasks} daily task{missedTasks === 1 ? "" : "s"} from previous days also incomplete.
              Open the previous day in the Daily Tracker to complete or skip them.
            </p>
          )}
          <div className="pending-banner-actions">
            <Button
              onClick={() => setConfirm({ group, plan: planShift(state, group.roadmap, today) })}
            >
              <CalendarClock size={15} /> Shift everything forward
            </Button>
            <Button variant="secondary" onClick={() => doExtra(group)}>
              <Clock3 size={15} /> I will do it in extra time
            </Button>
            <button type="button" className="link-button" onClick={() => dismiss(group)}>
              Ask later
            </button>
          </div>
        </section>
      ))}

      {extra.length > 0 && (
        <section className="panel pending-extra" aria-label="Pending topics extra time">
          <div className="pending-banner-head">
            <span className="pending-banner-icon extra">
              <Clock3 size={18} />
            </span>
            <div>
              <strong>Pending — to complete in extra time</strong>
              <p>These topics are behind schedule. Mark them complete when done.</p>
            </div>
          </div>
          <ul className="pending-topic-list">
            {extra.map((item) => (
              <li key={item.topic.id}>
                <span className="pending-topic-name">
                  {item.topic.title}
                  <small className="pending-roadmap-name"> · {item.roadmapName}</small>
                </span>
                <Button variant="secondary" onClick={() => doComplete(item)}>
                  <Check size={14} /> Complete
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {confirm?.plan && (
        <Modal
          title="Shift everything forward?"
          subtitle="Pending and later topics will move forward"
          onClose={() => setConfirm(null)}
        >
          <div className="pending-confirm-body">
            <p>
              <strong>{confirm.plan.movedCount} topics</strong> kul{" "}
              <strong>
                {confirm.plan.offset} study days
              </strong>{" "}
              will shift forward, skipping weekly off days, so you will not have two topics in one day.
            </p>
            <p>
              The first pending topic will now be on{" "}
              <strong>{formatDate(dayDate(state.settings.startDate, confirm.plan.targetDay))}</strong>{" "}
              and the last topic will move from{" "}
              <strong>{formatDate(dayDate(state.settings.startDate, confirm.plan.oldLastDay))}</strong>{" "}
              to{" "}
              <strong>{formatDate(dayDate(state.settings.startDate, confirm.plan.newLastDay))}</strong>{" "}
              .
              {confirm.plan.newDuration > (Number(confirm.group.roadmap.durationDays) || 0) &&
                ` The roadmap duration will also become ${confirm.plan.newDuration} days.`}
            </p>
            <div className="pending-banner-actions">
              <Button onClick={doShift}>
                <CalendarClock size={15} /> Yes, shift forward
              </Button>
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
