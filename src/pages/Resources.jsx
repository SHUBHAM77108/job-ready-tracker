import { useMemo, useState } from "react";
import { CalendarDays, ExternalLink, Eye, FileSpreadsheet, History, Link2, Pencil, Plus, Repeat, Save, Search, Trash2, Undo2, Upload } from "lucide-react";
import PageHeader from "../components/PageHeader";
import Button from "../components/Button";
import ConflictDialog from "../components/ConflictDialog";
import Modal from "../components/Modal";
import TimetableEditorModal from "../components/TimetableEditorModal.jsx";
import AddTaskModal from "../components/AddTaskModal.jsx";
import TimetableViewModal from "../components/TimetableViewModal";
import { saveTimetableTable } from "../services/timetableSync.jsx";
import { dayDate, formatDate, makeId, roadmapDayForDate } from "../utils/dates";
import DayDateField from "../components/DayDateField";
import TaskResourcesModal, { ResourceKindIcon, resourceKind } from "../components/TaskResourcesModal.jsx";
import { sharedLinksForTask, taskResourceGroups, withTaskResourceLinks } from "../services/taskResources.jsx";
import {
  ALL_WEEKDAYS, WEEKDAY_NAMES, applyRule, findConflicts,
  removeTimetableTasks, ruleOccurs, timeLabel, timetableDays, undoImportTasks,
} from "../services/scheduling";

const blankRule = (duration) => ({ name: "", description: "", start: "09:00", end: "10:00", recurrence: "daily", startDay: 1, endDay: duration, weekdays: [1, 2, 3, 4, 5] });
const weekdayLabel = (list = ALL_WEEKDAYS) => list.length === 7 ? "Every day" : [1, 2, 3, 4, 5, 6, 0].filter(d => list.includes(d)).map(d => WEEKDAY_NAMES[d]).join(", ");
const clashItems = (clashes) => clashes.slice(0, 6).map(c => ({
  label: `Day ${c.day} · ${c.row.name} (${c.row.start || "?"}${c.row.end ? `–${c.row.end}` : ""})`,
  detail: `Overlaps ${c.with.map(t => `${t.name} ${timeLabel(t)}`).join(", ")}`,
}));

export default function Resources({ state, update, flash, selectedDay = 1 }) {
  const duration = Number(state.settings.durationDays) || 60;
  const startDate = state.settings.startDate;
  const todayDay = Math.max(1, Math.min(duration, roadmapDayForDate(startDate)));

  const [error, setError] = useState("");
  const [editor, setEditor] = useState(null);   // {existing: timetable|null} table pop-up
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [tab, setTab] = useState("timetables");
  const [search, setSearch] = useState("");
  const [scheduleForm, setScheduleForm] = useState(blankRule(duration));
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [scheduleModal, setScheduleModal] = useState(false);
  const [conflict, setConflict] = useState(null);    // clash popup
  const [removeTarget, setRemoveTarget] = useState(null);
  const [undoAsk, setUndoAsk] = useState(false);
  const [undoText, setUndoText] = useState("");
  const [viewTarget, setViewTarget] = useState(null);   // timetable shown in the big table pop-up
  const [resourceTarget, setResourceTarget] = useState(null);   // {day, taskId} whose Resources pop-up is open
  const [addResourceTaskId, setAddResourceTaskId] = useState("");   // today's task picked for a new resource

  const schedules = state.schedules || [];
  const match = (s) => !search || `${s.name} ${s.description || ""} ${s.sourceFile || ""}`.toLowerCase().includes(search.toLowerCase());
  const timetables = useMemo(() => schedules.filter(s => s.kind === "timetable"), [schedules]);
  const rules = useMemo(() => schedules.filter(s => s.kind === "recurring"), [schedules]);
  const history = useMemo(() => schedules.filter(s => s.kind !== "timetable" && s.kind !== "recurring"), [schedules]);
  const counts = { timetables: timetables.length, rules: rules.length, history: history.length };
  const shown = { timetables: timetables.filter(match), rules: rules.filter(match), history: history.filter(match) }[tab] || [];

  /* ---------- task resources: grouped by task name, shown on that task every day ---------- */
  const resourceGroups = useMemo(() => taskResourceGroups(state), [state.days, state.taskResources]);
  const totalResources = resourceGroups.reduce((n, g) => n + g.links.length, 0);
  const todayTasks = state.days?.[todayDay]?.tasks || [];
  const resourceTask = resourceTarget
    ? (() => {
        const found = (state.days?.[resourceTarget.day]?.tasks || []).find(t => t.id === resourceTarget.taskId)
          || todayTasks.find(t => t.name === resourceTarget.name)
          || { name: resourceTarget.name, work: { links: [] } };
        return { ...found, work: { note: found.work?.note || "", images: found.work?.images || [], links: sharedLinksForTask(state, found.name) } };
      })()
    : null;
  // Links belong to the task name: saving here updates that task on every
  // day, keeping each day's own note and images untouched.
  const saveResourceLinks = (taskName, links) => {
    update(s => withTaskResourceLinks(s, taskName, links));
    flash("Resources saved — shown on this task every day");
  };
  const deleteResource = (group, link) => {
    if (!confirm(`Delete “${link.title || link.url}” from ${group.name}? It will be removed from this task on every day.`)) return;
    saveResourceLinks(group.name, group.links.filter(l => l.id !== link.id));
  };

  /* ---------- create / update the one timetable (whole-table pop-up) ---------- */
  // There is a single timetable flow: first time it is created from the
  // table pop-up, later the same pop-up updates it. No direct CSV import
  // sits on the page, so uploading a file twice cannot duplicate tasks.
  const saveTable = ({ name, sourceFile, rows, startDay, endDay, weekdays }) => {
    const existing = editor?.existing || null;
    let stats = null;
    update((st) => {
      const res = saveTimetableTable(st, { existing, name, sourceFile, rows, startDay, endDay, weekdays });
      stats = res.stats;
      return res.state;
    });
    setEditor(null);
    setTab("timetables");
    if (existing) {
      flash(`Table updated: ${stats.rowCount} tasks/day on ${stats.dayCount} days${stats.dayRowCount ? ` + ${stats.dayRowCount} day-specific` : ""}. No duplicates created${stats.kept ? `; ${stats.kept} started/completed records kept` : ""}.`);
    } else {
      flash(`Timetable created: ${stats.rowCount} tasks/day on ${stats.dayCount} days${stats.dayRowCount ? ` + ${stats.dayRowCount} day-specific tasks` : ""}.${stats.outOfRange ? ` ${stats.outOfRange} rows skipped (day outside the plan).` : ""}`);
    }
  };

  /* ---------- undo the last import ---------- */
  const lastImport = state.lastImport || null;
  const undoPreview = useMemo(() => lastImport ? undoImportTasks(state.days, lastImport) : null, [state.days, lastImport]);
  const undoLastImport = () => {
    if (!lastImport) return;
    update(s => {
      const imp = s.lastImport;
      if (!imp) return s;
      const res = undoImportTasks(s.days, imp);
      return { ...s, days: res.days, lastImport: null, schedules: (s.schedules || []).filter(x => x.id !== imp.importId && x.id !== imp.timetableId) };
    });
    flash(`Import “${lastImport.name}” undone: ${undoPreview.removed} task${undoPreview.removed === 1 ? "" : "s"} removed${undoPreview.kept ? `, ${undoPreview.kept} started/logged task${undoPreview.kept === 1 ? "" : "s"} kept` : ""}.`);
    setUndoAsk(false); setUndoText("");
  };

  /* ---------- changing / deleting a timetable ---------- */
  const deleteTimetable = (tt, alsoTasks) => {
    update(s => {
      const res = alsoTasks ? removeTimetableTasks(s.days, tt.id, true) : { days: s.days };
      return { ...s, days: res.days, schedules: s.schedules.filter(x => x.id !== tt.id) };
    });
    flash(alsoTasks ? "Timetable deleted and its not-yet-started tasks removed. Started/completed records were kept." : "Timetable deleted. Existing tasks were kept.");
    setRemoveTarget(null);
  };

  /* ---------- recurring rules (single task repeating) ---------- */
  const editRule = (rule) => { setEditingSchedule(rule.id); setScheduleForm({ ...rule }); setError(""); setScheduleModal(true); };
  const closeRule = () => { setScheduleModal(false); setEditingSchedule(null); };
  const commitRule = (rule) => {
    update(s => {
      const res = applyRule(s.days, rule, s.settings.startDate);
      return { ...s, days: res.days, schedules: [rule, ...(s.schedules || []).filter(x => x.id !== rule.id)] };
    });
    closeRule(); setScheduleForm(blankRule(duration)); setError(""); setTab("rules");
    flash("Repeating task updated. Existing task records are preserved.");
  };
  const saveRecurring = (e) => {
    e.preventDefault();
    const rule = {
      ...scheduleForm, id: editingSchedule || makeId(), kind: "recurring", createdAt: new Date().toISOString(),
      startDay: Math.max(1, Math.min(duration, Number(scheduleForm.startDay) || 1)),
      endDay: Math.max(1, Math.min(duration, Number(scheduleForm.endDay) || duration)),
      weekdays: scheduleForm.weekdays || [],
    };
    if (rule.endDay < rule.startDay) { setError("End date must be on or after the start date."); return; }
    const clashes = [];
    for (let d = rule.startDay; d <= rule.endDay; d++) {
      if (!ruleOccurs(rule, d, startDate)) continue;
      const existing = (state.days[d]?.tasks || []).filter(t => t.scheduleId !== rule.id);
      const hits = findConflicts(existing, { id: "probe", start: rule.start, end: rule.end, status: "upcoming" });
      if (hits.length) clashes.push({ day: d, row: rule, with: hits });
    }
    if (clashes.length) {
      setConflict({
        title: "This schedule clashes with existing tasks",
        message: `${clashes.length} day${clashes.length === 1 ? " has" : "s have"} a task at ${rule.start}${rule.end ? `–${rule.end}` : ""}. If you continue, both tasks stay and are shown together.`,
        items: clashItems(clashes), extra: clashes.length > 6 ? <p className="muted-text">…and {clashes.length - 6} more days.</p> : null,
        proceedLabel: "Save anyway", cancelLabel: "Change time",
        onProceed: () => { setConflict(null); commitRule(rule); },
      });
      return;
    }
    commitRule(rule);
  };
  const deleteRule = (rule) => {
    if (!confirm("Delete this repeating task? Existing Daily Tracker task and completion records will be preserved.")) return;
    update(s => ({ ...s, schedules: s.schedules.filter(x => x.id !== rule.id) }));
    flash("Repeating task deleted; existing tracker records were preserved.");
  };

  /* ---------- render ---------- */
  const tabs = [["timetables", "Timetables", Repeat], ...(rules.length ? [["rules", "Repeating tasks", CalendarDays]] : []), ["history", "Import history", History]];
  const activeTab = tabs.some(([id]) => id === tab) ? tab : "timetables";
  const mainTimetable = timetables[0] || null;
  return <>
    <PageHeader eyebrow="YOUR MATERIALS" title="Timetable & resources" description="One timetable, edited as a whole table — updating it never creates duplicate tasks." action={<div className="header-actions"><Button variant="secondary" onClick={() => setAddTaskOpen(true)}><Plus size={15} /> Add task</Button>{mainTimetable
      ? <Button onClick={() => setEditor({ existing: mainTimetable })}><Pencil size={15} /> Update table</Button>
      : <Button onClick={() => setEditor({ existing: null })}><Plus size={15} /> Create timetable</Button>}</div>} />

    <section className="panel import-panel tt-flow-panel">
      <span className="resource-icon"><Repeat size={20} /></span>
      <div className="tt-flow-copy">
        <strong>{mainTimetable ? `Your timetable: ${mainTimetable.name}` : "No timetable yet"}</strong>
        <span>{mainTimetable
          ? "To change tasks, times or days, use Update table. The full table opens in a pop-up — edit it there, or load a new CSV / Excel file inside the pop-up. The old table is replaced, so tasks never duplicate."
          : "Create your timetable in one pop-up: upload a CSV / Excel file or type the rows, see the full table, edit anything, then create it. It repeats on the days you choose."}</span>
      </div>
      {mainTimetable
        ? <Button onClick={() => setEditor({ existing: mainTimetable })}><Pencil size={15} /> Update table</Button>
        : <Button onClick={() => setEditor({ existing: null })}><Upload size={15} /> Create timetable</Button>}
      {error && !scheduleModal && <div className="error-box">{error}</div>}
    </section>

    {lastImport && undoPreview && (undoPreview.removed > 0 || undoPreview.kept > 0) && <section className="panel undo-import-bar">
      <span className="resource-icon"><Undo2 size={18} /></span>
      <div className="undo-import-copy"><strong>Last import: {lastImport.name}</strong><span>{lastImport.taskCount} tasks added · {undoPreview.removed} can still be removed{undoPreview.kept ? ` · ${undoPreview.kept} already started (will stay)` : ""}</span></div>
      <Button variant="secondary" onClick={() => { setUndoText(""); setUndoAsk(true); }} disabled={!undoPreview.removed && !undoPreview.kept}><Undo2 size={14} /> Undo last import</Button>
    </section>}


    <section className="panel task-resources-panel">
      <div className="panel-heading">
        <div><h2>Task resources</h2><p>{totalResources ? `${totalResources} resource${totalResources === 1 ? "" : "s"} saved for ${resourceGroups.length} task${resourceGroups.length === 1 ? "" : "s"} — each one shows on that task every day.` : "Links, text notes and images you save on a task will appear here, grouped by task, and show on that task every day."}</p></div>
        <span className="resource-icon"><Link2 size={18} /></span>
      </div>
      {todayTasks.length > 0
        ? <div className="res-add-bar">
            <label>Add a resource to
              <select value={addResourceTaskId || todayTasks[0].id} onChange={e => setAddResourceTaskId(e.target.value)} aria-label="Choose today's task for a new resource">
                {todayTasks.map(t => <option key={t.id} value={t.id}>{t.name}{t.start ? ` · ${t.start}` : ""}</option>)}
              </select>
            </label>
            <Button onClick={() => { const t = todayTasks.find(x => x.id === (addResourceTaskId || todayTasks[0].id)) || todayTasks[0]; setResourceTarget({ day: todayDay, taskId: t.id, name: t.name }); }}><Plus size={14} /> Add resource</Button>
          </div>
        : <p className="muted-text">Add a task in the Daily tracker first, then its resources can be saved here.</p>}
      {resourceGroups.length === 0
        ? <div className="empty-state small compact-empty"><h3>No task resources yet</h3><p>Use the Resources button on any task in the Daily tracker, or add one above.</p></div>
        : <div className="res-groups">{resourceGroups.map(group => <article className="res-group" key={group.key}>
            <div className="res-group-head">
              <div><strong>{group.name}</strong><small>Shown on this task every day{group.days.length ? ` · ${group.days.length} day${group.days.length === 1 ? "" : "s"}` : ""}{group.exampleTask?.start ? ` · ${group.exampleTask.start}${group.exampleTask.end ? `–${group.exampleTask.end}` : ""}` : ""}</small></div>
              <span className="res-count-chip">{group.links.length}</span>
              <Button variant="secondary" onClick={() => setResourceTarget({ day: group.exampleDay, taskId: group.exampleTask?.id, name: group.name })}><Plus size={14} /> Add</Button>
            </div>
            <ul className="res-list">{group.links.map(link => {
              const kind = resourceKind(link.url, link);
              return <li className="res-row" key={link.id}>
                <span className={`res-kind-icon kind-${kind.id}`}><ResourceKindIcon kind={kind.id} /></span>
                <span className="res-copy">
                  {kind.id === "text"
                    ? <><strong className="res-text-title">{link.title || "Text note"}</strong><span className="res-text-body">{link.text}</span></>
                    : <a href={link.url} target="_blank" rel="noreferrer">{link.title || link.url} <ExternalLink size={12} /></a>}
                  <small><span className={`res-kind-label kind-${kind.id}`}>{kind.label}</span>{kind.id !== "text" && <> · {link.url}</>}</small>
                  {kind.id === "image" && <a className="res-image-preview" href={link.url} target="_blank" rel="noreferrer"><img src={link.url} alt={link.title || "Resource image"} loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.closest(".res-image-preview").style.display = "none"; }} /></a>}
                </span>
                <span className="res-row-actions">
                  <button type="button" className="icon-button" aria-label={`Edit ${link.title || "resource"}`} title="Edit" onClick={() => setResourceTarget({ day: group.exampleDay, taskId: group.exampleTask?.id, name: group.name })}><Pencil size={15} /></button>
                  <button type="button" className="icon-button danger" aria-label={`Delete ${link.title || "resource"}`} title="Delete" onClick={() => deleteResource(group, link)}><Trash2 size={15} /></button>
                </span>
              </li>;
            })}</ul>
          </article>)}</div>}
    </section>

    <section className="panel schedule-manager">
      <div className="schedule-toolbar">
        <div className="seg" role="tablist" aria-label="Schedules">
          {tabs.map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={activeTab === id} className={`seg-btn ${activeTab === id ? "active" : ""}`} onClick={() => setTab(id)}><Icon size={14} /> {label} <span className="seg-count">{counts[id]}</span></button>)}
        </div>
        <label className="search-pill"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…" aria-label="Search schedules" /></label>
      </div>

      {shown.length === 0 && <div className="empty-state small compact-empty">
        <h3>{search ? "Nothing matches your search" : tab === "timetables" ? "No timetable yet" : tab === "rules" ? "No single-task rules yet" : "No imports yet"}</h3>
        <p>{activeTab === "timetables" ? "Create your timetable above — upload a file or type the rows, check the table, then create it." : activeTab === "rules" ? "Use Add task and choose “every day” for one repeating task." : "Files you imported earlier will be listed here."}</p>
      </div>}

      {activeTab === "timetables" && shown.length > 0 && <div className="schedule-manager-list">{shown.map(tt => {
        const n = timetableDays(tt, startDate, duration).length;
        return <article className="schedule-manager-item" key={tt.id}>
          <span className="resource-icon"><Repeat size={18} /></span>
          <div className="schedule-manager-copy">
            <strong>{tt.name}</strong>
            <div className="tt-chips">{tt.rows.slice(0, 4).map(r => <span key={r.key}>{r.start || "Flexible"} · {r.name}</span>)}{tt.rows.length > 4 && <span>+{tt.rows.length - 4} more</span>}</div>
            <div className="schedule-manager-meta"><span>{tt.rows.length} tasks / day</span><span>{formatDate(dayDate(startDate, tt.startDay))} to {formatDate(dayDate(startDate, tt.endDay))} · {n} days</span><span>{weekdayLabel(tt.weekdays)}</span></div>
          </div>
          <div className="schedule-manager-actions"><Button variant="secondary" className="tt-view-btn" onClick={() => setViewTarget(tt)}><Eye size={14} /> View timetable</Button><Button variant="secondary" onClick={() => setEditor({ existing: tt })}><Pencil size={14} /> Update table</Button><Button variant="secondary" onClick={() => setRemoveTarget(tt)} aria-label="Delete timetable"><Trash2 size={14} /></Button></div>
        </article>;
      })}</div>}

      {activeTab === "rules" && shown.length > 0 && <div className="schedule-manager-list">{shown.map(rule => <article className="schedule-manager-item" key={rule.id}>
        <span className="resource-icon"><CalendarDays size={18} /></span>
        <div className="schedule-manager-copy"><strong>{rule.name}</strong>{rule.description && <p>{rule.description}</p>}
          <div className="schedule-manager-meta"><span>{rule.recurrence === "once" ? "One-time" : rule.recurrence === "custom" ? "Every other day" : rule.recurrence}</span><span>{rule.start || "Flexible"}{rule.end ? `–${rule.end}` : ""}</span><span>{formatDate(dayDate(startDate, rule.startDay))} to {formatDate(dayDate(startDate, rule.endDay))}</span>{rule.recurrence === "weekly" && <span>{weekdayLabel(rule.weekdays)}</span>}</div></div>
        <div className="schedule-manager-actions"><Button variant="secondary" onClick={() => editRule(rule)}><Pencil size={14} /> Edit</Button><Button variant="secondary" onClick={() => deleteRule(rule)}><Trash2 size={14} /></Button></div>
      </article>)}</div>}

      {activeTab === "history" && shown.length > 0 && <div className="saved-schedules">{shown.map(s => <div className="saved-schedule" key={s.id}>
        <span className="file-icon"><FileSpreadsheet size={18} /></span>
        <div className="saved-schedule-info"><strong>{s.name}</strong><span>{s.sourceFile || "Imported file"} · {s.taskCount} day-specific task{s.taskCount === 1 ? "" : "s"}{s.day ? ` · Day ${s.day}` : ""}</span></div>
        <button className="icon-button danger" title="Remove from history (tasks stay)" onClick={() => update(st => ({ ...st, schedules: st.schedules.filter(x => x.id !== s.id) }))}><Trash2 size={15} /></button>
      </div>)}</div>}
    </section>

    {resourceTask && <TaskResourcesModal task={resourceTask} dateLabel="Shown on this task every day" onSaveLinks={links => saveResourceLinks(resourceTask.name, links)} onClose={() => setResourceTarget(null)} />}

    {viewTarget && <TimetableViewModal timetable={viewTarget} dateText={`${formatDate(dayDate(startDate, viewTarget.startDay))} to ${formatDate(dayDate(startDate, viewTarget.endDay))}`} dayCount={timetableDays(viewTarget, startDate, duration).length} onClose={() => setViewTarget(null)} />}

    {editor && <TimetableEditorModal existing={editor.existing} state={state} onSave={saveTable} onClose={() => setEditor(null)} />}
    {addTaskOpen && <AddTaskModal state={state} update={update} flash={flash} initialDay={selectedDay} onClose={() => setAddTaskOpen(false)} />}

    {undoAsk && lastImport && undoPreview && <Modal title="Undo last import?" subtitle={`“${lastImport.name}” · ${lastImport.fileName}`} onClose={() => { setUndoAsk(false); setUndoText(""); }} size="sm">
      <p>This removes the <b>{undoPreview.removed}</b> task{undoPreview.removed === 1 ? "" : "s"} that this import added, plus its timetable entry.{undoPreview.kept ? ` ${undoPreview.kept} task${undoPreview.kept === 1 ? " was" : "s were"} already started, logged or completed — those stay.` : ""} Tasks you added yourself are never touched.</p>
      <label className="field-label">Type <b>undo</b> to confirm<input value={undoText} onChange={e => setUndoText(e.target.value)} placeholder="undo" autoFocus autoComplete="off" aria-label="Type undo to confirm" /></label>
      <div className="form-actions"><Button variant="secondary" onClick={() => { setUndoAsk(false); setUndoText(""); }}>Cancel</Button><Button onClick={undoLastImport} disabled={undoText.trim().toLowerCase() !== "undo"}><Undo2 size={14} /> Remove imported tasks</Button></div>
    </Modal>}

    {removeTarget && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setRemoveTarget(null); }}>
      <section className="panel confirm-modal" role="dialog" aria-modal="true">
        <h2>Delete “{removeTarget.name}”?</h2>
        <p>Tasks that were already started, logged or completed are always kept. What should happen to the tasks that haven’t been started yet?</p>
        <div className="form-actions stack-mobile">
          <Button variant="secondary" onClick={() => setRemoveTarget(null)}>Cancel</Button>
          <Button variant="secondary" onClick={() => deleteTimetable(removeTarget, false)}>Delete, keep all tasks</Button>
          <Button onClick={() => deleteTimetable(removeTarget, true)}>Delete + remove unstarted tasks</Button>
        </div>
      </section>
    </div>}

    {scheduleModal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) closeRule(); }}><section className="panel form-panel schedule-modal">
      <div className="panel-heading"><div><h2>Edit repeating task</h2><p>Changes preserve existing Daily Tracker task and completion records.</p></div><button className="icon-button" type="button" aria-label="Close schedule form" onClick={closeRule}><span aria-hidden="true">×</span></button></div>
      <form className="project-form" onSubmit={saveRecurring}>
        <label>Task name *<input required value={scheduleForm.name} onChange={e => setScheduleForm({ ...scheduleForm, name: e.target.value })} placeholder="e.g. JavaScript practice" /></label>
        <label>Description<textarea value={scheduleForm.description || ""} onChange={e => setScheduleForm({ ...scheduleForm, description: e.target.value })} placeholder="What should you work on?" /></label>
        <div className="form-two"><label>Start time<input type="time" value={scheduleForm.start} onChange={e => setScheduleForm({ ...scheduleForm, start: e.target.value })} /></label><label>End time<input type="time" value={scheduleForm.end} onChange={e => setScheduleForm({ ...scheduleForm, end: e.target.value })} /></label></div>
        <div className="form-two"><label>Frequency<select value={scheduleForm.recurrence} onChange={e => setScheduleForm({ ...scheduleForm, recurrence: e.target.value })}><option value="once">One-time</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="custom">Custom (every other day)</option></select></label><DayDateField label="Start date" day={scheduleForm.startDay} onDay={d => setScheduleForm({ ...scheduleForm, startDay: d })} startDate={startDate} duration={duration} /></div>
        <div className="form-two"><DayDateField label="End date" day={scheduleForm.endDay} onDay={d => setScheduleForm({ ...scheduleForm, endDay: d })} startDate={startDate} duration={duration} minDay={Number(scheduleForm.startDay) || 1} />
          {scheduleForm.recurrence === "weekly" && <div className="weekday-field"><span>Weekdays</span><div className="weekday-row">{[1, 2, 3, 4, 5, 6, 0].map(d => { const on = (scheduleForm.weekdays || []).includes(d); return <button type="button" key={d} className={`weekday-chip ${on ? "selected" : ""}`} aria-pressed={on} onClick={() => setScheduleForm({ ...scheduleForm, weekdays: on ? scheduleForm.weekdays.filter(x => x !== d) : [...(scheduleForm.weekdays || []), d] })}>{WEEKDAY_NAMES[d]}</button>; })}</div></div>}
        </div>
        {error && <div className="error-box">{error}</div>}
        <div className="form-actions"><Button variant="secondary" onClick={closeRule}>Cancel</Button><Button type="submit"><Save size={14} /> Save changes</Button></div>
      </form>
    </section></div>}

    {conflict && <ConflictDialog {...conflict} onCancel={() => setConflict(null)} />}
  </>;
}
