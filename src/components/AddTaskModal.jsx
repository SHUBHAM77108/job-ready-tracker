import { useState } from "react";
import { Save } from "lucide-react";
import Button from "./Button";
import Modal from "./Modal";
import ConflictDialog from "./ConflictDialog";
import WhenPicker, { whenInfo } from "./WhenPicker";
import { findConflicts, overlapKind, overlapText, priorityOf, timeLabel } from "../services/scheduling";
import { dayDate, formatDate, makeId } from "../utils/dates";

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const blankTask = () => ({ id: makeId(), name: "", description: "", start: "09:00", end: "10:00", status: "upcoming", workLogs: [], required: true, priority: "normal" });

// The one Add task pop-up, used from Daily tracker, Overview and
// Timetable & resources so adding a task works the same everywhere.
export default function AddTaskModal({ state, update, flash, initialDay = 1, onClose }) {
  const startDate = state.settings.startDate;
  const duration = Number(state.settings.durationDays) || 60;
  const [task, setTask] = useState(blankTask);
  const [repeat, setRepeat] = useState("once");
  const [targetDate, setTargetDate] = useState(() => dayDate(startDate, clamp(initialDay, 1, duration)));
  const [conflict, setConflict] = useState(null);
  const [pick, setPick] = useState("none");

  const commit = (finalTask, destination, choice = "none", hits = []) => {
    update((s) => {
      let list = s.days[destination]?.tasks || [];
      let next = finalTask;
      if (choice !== "none" && hits.length) {
        const involved = new Set(hits.map((h) => h.id));
        list = list.map((t) => involved.has(t.id) ? { ...t, priority: t.id === choice ? "high" : (priorityOf(t) === "high" ? "normal" : t.priority) } : t);
        next = { ...finalTask, priority: choice === "new" ? "high" : (priorityOf(finalTask) === "high" ? "normal" : (finalTask.priority || "normal")) };
      }
      return { ...s, days: { ...s.days, [destination]: { ...(s.days[destination] || {}), tasks: [...list, next] } } };
    });
    setConflict(null);
    flash(`Task added on ${formatDate(dayDate(startDate, destination))}`);
    onClose();
  };

  const addEveryDay = (finalTask, fromDay) => {
    const repeatId = makeId();
    let overlaps = 0;
    for (let d = fromDay; d <= duration; d++) if (findConflicts(state.days[d]?.tasks || [], finalTask).length) overlaps++;
    update((s) => {
      const days = { ...s.days };
      for (let d = fromDay; d <= duration; d++) {
        const old = days[d] || { tasks: [] };
        days[d] = { ...old, tasks: [...(old.tasks || []), { ...finalTask, id: makeId(), repeatId, status: "upcoming", workLogs: [] }] };
      }
      return { ...s, days };
    });
    flash(`Task added every day: ${duration - fromDay + 1} days (${formatDate(dayDate(startDate, fromDay))} to ${formatDate(dayDate(startDate, duration))}).${overlaps ? ` ${overlaps} day${overlaps === 1 ? " has" : "s have"} overlapping times.` : ""}`);
    onClose();
  };

  const save = (e) => {
    e.preventDefault();
    const finalTask = { ...task, name: task.name.trim() };
    if (!finalTask.name) return;
    const info = whenInfo({ startDate, duration, mode: repeat, date: targetDate });
    if (!info.valid) { flash(`Pick a date between ${formatDate(info.planStart)} and ${formatDate(info.planEnd)}.`); return; }
    if (repeat === "every") { addEveryDay(finalTask, info.day); return; }
    const hits = findConflicts(state.days[info.day]?.tasks || [], finalTask);
    if (hits.length) { setPick("none"); setConflict({ destination: info.day, hits, task: finalTask }); return; }
    commit(finalTask, info.day);
  };

  return <>
    <Modal title="Add new task" subtitle="One pop-up everywhere: pick a date, or repeat the task every day." onClose={onClose} size="lg">
      <form className="project-form add-task-form" onSubmit={save}>
        <WhenPicker mode={repeat} onMode={setRepeat} date={targetDate} onDate={setTargetDate} startDate={startDate} duration={duration} />
        <label>Task name *<input required autoFocus value={task.name} onChange={(e) => setTask({ ...task, name: e.target.value })} placeholder="e.g. JavaScript practice" /></label>
        <label>Description<textarea value={task.description} onChange={(e) => setTask({ ...task, description: e.target.value })} placeholder="What should you work on?" /></label>
        <div className="form-two">
          <label>Start time<input type="time" value={task.start} onChange={(e) => setTask({ ...task, start: e.target.value })} /></label>
          <label>End time<input type="time" value={task.end} onChange={(e) => setTask({ ...task, end: e.target.value })} /></label>
        </div>
        <div className="form-two">
          <label>Priority<select value={task.priority} onChange={(e) => setTask({ ...task, priority: e.target.value })}><option value="high">High — do this first</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
          <label>Project / resource URL<input type="url" placeholder="https://..." value={task.url || ""} onChange={(e) => setTask({ ...task, url: e.target.value })} /></label>
        </div>
        <label className="inline-check"><input type="checkbox" checked={task.required !== false} onChange={(e) => setTask({ ...task, required: e.target.checked })} /> Required for day completion</label>
        <div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit"><Save size={14} /> Add new task</Button></div>
      </form>
    </Modal>
    {conflict && <ConflictDialog
      title="Another task is already scheduled at this time"
      message={`Day ${conflict.destination} already has ${conflict.hits.length === 1 ? "a task" : `${conflict.hits.length} tasks`} at this time. You can keep both — they will be shown together. Pick which one matters more so you know what to do first.`}
      items={conflict.hits.map((t) => ({ label: `${t.name} · ${timeLabel(t)}`, detail: `${overlapText(overlapKind(conflict.task, t))}${priorityOf(t) === "high" ? " · already high priority" : ""}` }))}
      choice={{ title: "Which one has the higher priority?", value: pick, onChange: setPick, options: [
        { id: "none", label: "Same priority for both", detail: "Show them together without ranking" },
        { id: "new", label: `“${conflict.task.name}”`, detail: `the task you are adding · ${timeLabel(conflict.task)}` },
        ...conflict.hits.map((t) => ({ id: t.id, label: `“${t.name}”`, detail: `already on this day · ${timeLabel(t)}` })),
      ] }}
      proceedLabel="Keep both" cancelLabel="Change time"
      onCancel={() => setConflict(null)} onProceed={() => commit(conflict.task, conflict.destination, pick, conflict.hits)} />}
  </>;
}
