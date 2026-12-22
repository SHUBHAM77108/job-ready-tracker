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
      `Ho gaya — ${plan.movedCount} topics aage shift ho gaye. Aakhri topic ab ${formatDate(
        dayDate(state.settings.startDate, plan.newLastDay)
      )} ko hoga.`
    );
  };

  const doExtra = (group) => {
    update((s) => markExtraTime(s, group.roadmap.id, group.topics.map((t) => t.id)));
    flash("Theek hai — pending topic aaj ke saath dikhta rahega, extra time mein complete kar lena.");
  };

  const doComplete = (item) => {
    update((s) => completePendingTopic(s, item.roadmapId, item.topic.id));
    flash(`Complete mark ho gaya: ${item.topic.title}`);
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
                {group.roadmap.name || "Roadmap"} ke {group.topics.length} topic
                {group.topics.length === 1 ? "" : "s"} pending{" "}
                {group.topics.length === 1 ? "hai" : "hain"}
              </strong>
              <p>
                {group.daysMissed === 1
                  ? "Pichhle din ka topic complete nahi hua."
                  : `Pichhle ${group.daysMissed} dinon ke topics complete nahi hue.`}{" "}
                Kya karna hai — sab aage shift kar dun, ya tum extra time nikal kar kar loge?
              </p>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Baad mein poochho"
              title="Baad mein poochho"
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
            {group.topics.length > 6 && <li className="pending-topic-more">…aur {group.topics.length - 6} topics</li>}
          </ul>
          {missedTasks > 0 && (
            <p className="pending-missed-note">
              Pichhle dinon ke {missedTasks} daily task{missedTasks === 1 ? "" : "s"} bhi incomplete{" "}
              {missedTasks === 1 ? "hai" : "hain"} — woh roz wale tasks hain, unhe Daily tracker mein
              pichhla din kholkar complete ya skip kar sakte ho.
            </p>
          )}
          <div className="pending-banner-actions">
            <Button
              onClick={() => setConfirm({ group, plan: planShift(state, group.roadmap, today) })}
            >
              <CalendarClock size={15} /> Sab aage shift kar do
            </Button>
            <Button variant="secondary" onClick={() => doExtra(group)}>
              <Clock3 size={15} /> Main extra time mein kar lunga
            </Button>
            <button type="button" className="link-button" onClick={() => dismiss(group)}>
              Baad mein poochho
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
              <strong>Pending — extra time mein karna hai</strong>
              <p>Ye topics schedule se peeche hain. Ho jayein to complete mark kar do.</p>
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
          title="Sab aage shift kar dun?"
          subtitle="Pending aur uske baad ke topics aage khisak jayenge"
          onClose={() => setConfirm(null)}
        >
          <div className="pending-confirm-body">
            <p>
              <strong>{confirm.plan.movedCount} topics</strong> kul{" "}
              <strong>
                {confirm.plan.offset} study din
              </strong>{" "}
              aage shift honge (weekly off wale din skip karke). Ek din mein do topics ka burden
              nahi padega.
            </p>
            <p>
              Pehla pending topic ab{" "}
              <strong>{formatDate(dayDate(state.settings.startDate, confirm.plan.targetDay))}</strong>{" "}
              ko hoga, aur aakhri topic{" "}
              <strong>{formatDate(dayDate(state.settings.startDate, confirm.plan.oldLastDay))}</strong>{" "}
              se badhkar{" "}
              <strong>{formatDate(dayDate(state.settings.startDate, confirm.plan.newLastDay))}</strong>{" "}
              ko ho jayega.
              {confirm.plan.newDuration > (Number(confirm.group.roadmap.durationDays) || 0) &&
                ` Roadmap ki duration bhi ${confirm.plan.newDuration} din ho jayegi.`}
            </p>
            <div className="pending-banner-actions">
              <Button onClick={doShift}>
                <CalendarClock size={15} /> Haan, shift kar do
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
