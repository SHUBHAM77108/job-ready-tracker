import { useMemo, useState } from "react";
import { ExternalLink, Eye, FileSpreadsheet, History, Link2, Pencil, Plus, Repeat, Trash2, Undo2, Upload } from "lucide-react";
import PageHeader from "../components/PageHeader";
import Button from "../components/Button";
import Modal from "../components/Modal";
import TimetableEditorModal from "../components/TimetableEditorModal.jsx";
import AddTaskModal from "../components/AddTaskModal.jsx";
import TimetableViewModal from "../components/TimetableViewModal";
import { saveTimetableTable } from "../services/timetableSync.jsx";
import { dayDate, formatDate, roadmapDayForDate } from "../utils/dates";
import TaskResourcesModal, { ResourceKindIcon, resourceKind } from "../components/TaskResourcesModal.jsx";
import { SingleSelectMenu } from "../components/SelectMenu.jsx";
import { sharedLinksForTask, taskResourceGroups, withTaskResourceLinks } from "../services/taskResources.jsx";
import { ALL_WEEKDAYS, WEEKDAY_NAMES, removeTimetableTasks, timetableDays, undoImportTasks } from "../services/scheduling";

const weekdayLabel = (list = ALL_WEEKDAYS) => list.length === 7 ? "Every day" : [1, 2, 3, 4, 5, 6, 0].filter(d => list.includes(d)).map(d => WEEKDAY_NAMES[d]).join(", ");
export default function Resources({ state, update, flash, selectedDay = 1 }) {
  const duration = Number(state.settings.durationDays) || 60;
  const startDate = state.settings.startDate;
  const todayDay = Math.max(1, Math.min(duration, roadmapDayForDate(startDate)));

  const [error, setError] = useState("");
  const [editor, setEditor] = useState(null);   // {existing: timetable|null} table pop-up
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [undoAsk, setUndoAsk] = useState(false);
  const [undoText, setUndoText] = useState("");
  const [viewTarget, setViewTarget] = useState(null);   // timetable shown in the big table pop-up
  const [resourceTarget, setResourceTarget] = useState(null);   // {day, taskId} whose Resources pop-up is open
  const [addResourceTaskId, setAddResourceTaskId] = useState("");   // today's task picked for a new resource
  const [historyOpen, setHistoryOpen] = useState(false);   // Import history pop-up

  const schedules = state.schedules || [];
  const timetables = useMemo(() => schedules.filter(s => s.kind === "timetable"), [schedules]);
  // Import history: new entries are recorded on every timetable create/update
  // (state.importHistory); older imported files kept in schedules are merged in.
  const history = useMemo(() => {
    const recorded = (state.importHistory || []).map(h => ({ ...h, legacy: false }));
    const legacy = schedules
      .filter(x => x.kind !== "timetable" && x.kind !== "recurring")
      .map(x => ({ id: x.id, name: x.name, fileName: x.sourceFile || "Imported file", action: "Imported", taskCount: x.taskCount, day: x.day, at: x.createdAt || x.importedAt || "", legacy: true }));
    const seen = new Set(recorded.map(h => h.id));
    return [...recorded, ...legacy.filter(h => !seen.has(h.id))]
      .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  }, [schedules, state.importHistory]);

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

  /* ---------- render ---------- */
  const mainTimetable = timetables[0] || null;
  return <>
    <PageHeader eyebrow="YOUR MATERIALS" title="Timetable & resources" description="One timetable, edited as a whole table — updating it never creates duplicate tasks." action={<div className="header-actions"><Button variant="secondary" onClick={() => setAddTaskOpen(true)}><Plus size={15} /> Add new task</Button>{mainTimetable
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
      {mainTimetable && <div className="tt-main-meta">
        <span>{mainTimetable.rows.length} tasks / day</span>
        <span>{formatDate(dayDate(startDate, mainTimetable.startDay))} to {formatDate(dayDate(startDate, mainTimetable.endDay))} · {timetableDays(mainTimetable, startDate, duration).length} days</span>
        <span>{weekdayLabel(mainTimetable.weekdays)}</span>
      </div>}
      <div className="tt-main-actions">
        {mainTimetable && <Button variant="secondary" onClick={() => setViewTarget(mainTimetable)}><Eye size={15} /> View timetable</Button>}
        {mainTimetable && <Button variant="secondary" onClick={() => setAddTaskOpen(true)}><Plus size={15} /> Add new task</Button>}
        {mainTimetable
          ? <Button onClick={() => setEditor({ existing: mainTimetable })}><Pencil size={15} /> Update table</Button>
          : <Button onClick={() => setEditor({ existing: null })}><Upload size={15} /> Create timetable</Button>}
        <Button variant="secondary" onClick={() => setHistoryOpen(true)}><History size={15} /> Import history</Button>
        {mainTimetable && <Button variant="secondary" onClick={() => setRemoveTarget(mainTimetable)} aria-label="Delete timetable"><Trash2 size={15} /></Button>}
      </div>
      {error && <div className="error-box">{error}</div>}
    </section>



    <section className="panel task-resources-panel">
      <div className="panel-heading">
        <div><h2>Task resources</h2><p>{totalResources ? `${totalResources} resource${totalResources === 1 ? "" : "s"} saved for ${resourceGroups.length} task${resourceGroups.length === 1 ? "" : "s"} — each one shows on that task every day.` : "Links, text notes and images you save on a task will appear here, grouped by task, and show on that task every day."}</p></div>
        <span className="resource-icon"><Link2 size={18} /></span>
      </div>
      {todayTasks.length > 0
        ? <div className="res-add-bar">
            <div className="res-add-select">
              <SingleSelectMenu
                label="Add a resource to"
                value={addResourceTaskId || todayTasks[0].id}
                onChange={setAddResourceTaskId}
                options={todayTasks.map(t => ({ value: t.id, label: t.name, hint: t.start ? `${t.start}${t.end ? ` – ${t.end}` : ""} · shown on this task every day` : "Shown on this task every day" }))}
              />
            </div>
            <Button onClick={() => { const t = todayTasks.find(x => x.id === (addResourceTaskId || todayTasks[0].id)) || todayTasks[0]; setResourceTarget({ day: todayDay, taskId: t.id, name: t.name }); }}><Plus size={15} /> Add resource</Button>
          </div>
        : <p className="muted-text">Add a task in the Daily tracker first, then its resources can be saved here.</p>}
      {resourceGroups.length === 0
        ? <div className="empty-state small compact-empty"><h3>No task resources yet</h3><p>Use the Resources button on any task in the Daily tracker, or add one above.</p></div>
        : <div className="res-groups">{resourceGroups.map(group => <article className="res-group" key={group.key}>
            <div className="res-group-head">
              <span className="res-group-avatar" aria-hidden="true">{(group.name || "?").trim().charAt(0).toUpperCase()}</span>
              <div><strong title={group.name}>{group.name}</strong><small>Shown on this task every day{group.days.length ? ` · ${group.days.length} day${group.days.length === 1 ? "" : "s"}` : ""}{group.exampleTask?.start ? ` · ${group.exampleTask.start}${group.exampleTask.end ? `–${group.exampleTask.end}` : ""}` : ""}</small></div>
              <span className="res-count-chip">{group.links.length} resource{group.links.length === 1 ? "" : "s"}</span>
              <Button variant="secondary" onClick={() => setResourceTarget({ day: group.exampleDay, taskId: group.exampleTask?.id, name: group.name })}><Plus size={14} /> Add</Button>
            </div>
            <ul className="res-list">{group.links.map(link => {
              const kind = resourceKind(link.url, link);
              return <li className="res-row" key={link.id}>
                <span className={`res-kind-icon kind-${kind.id}`}><ResourceKindIcon kind={kind.id} /></span>
                <span className="res-copy">
                  {kind.id === "text"
                    ? <><strong className="res-text-title" title={link.title || "Text note"}>{link.title || "Text note"}</strong><span className="res-text-body" title={link.text}>{link.text}</span></>
                    : <a href={link.url} target="_blank" rel="noreferrer" title={link.title ? `${link.title} — ${link.url}` : link.url}>{link.title || link.url} <ExternalLink size={12} /></a>}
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

    {lastImport && undoPreview && (undoPreview.removed > 0 || undoPreview.kept > 0) && <section className="panel undo-import-bar">
      <span className="resource-icon"><Undo2 size={18} /></span>
      <div className="undo-import-copy"><strong>Last import: {lastImport.name}</strong><span>{lastImport.taskCount} tasks added · {undoPreview.removed} can still be removed{undoPreview.kept ? ` · ${undoPreview.kept} already started (will stay)` : ""}</span></div>
      <Button variant="secondary" onClick={() => { setUndoText(""); setUndoAsk(true); }} disabled={!undoPreview.removed && !undoPreview.kept}><Undo2 size={14} /> Undo last import</Button>
    </section>}

    {historyOpen && <Modal title="Import history" subtitle="Every timetable create and update is recorded here, newest first." onClose={() => setHistoryOpen(false)} size="md">
      {history.length === 0
        ? <div className="empty-state small compact-empty"><h3>No imports yet</h3><p>Create or update your timetable and it will be listed here.</p></div>
        : <div className="saved-schedules import-history-list">{history.map(h => <div className="saved-schedule" key={h.id}>
            <span className="file-icon"><FileSpreadsheet size={18} /></span>
            <div className="saved-schedule-info">
              <strong title={h.name}>{h.name}</strong>
              <span title={`${h.action || "Imported"}${h.fileName ? ` · ${h.fileName}` : ""}`}>{h.action || "Imported"}{h.fileName ? ` · ${h.fileName}` : ""}{h.taskCount != null ? ` · ${h.taskCount} task${h.taskCount === 1 ? "" : "s"}` : ""}{h.day ? ` · Day ${h.day}` : ""}{h.at ? ` · ${new Date(h.at).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}</span>
            </div>
            {h.legacy && <button className="icon-button danger" title="Remove from history (tasks stay)" aria-label="Remove from history" onClick={() => update(st => ({ ...st, schedules: st.schedules.filter(x => x.id !== h.id) }))}><Trash2 size={15} /></button>}
          </div>)}</div>}
    </Modal>}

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

  </>;
}
