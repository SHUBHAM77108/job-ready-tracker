import { useMemo, useState } from "react";
import { AlertTriangle, Check, Expand, FileSpreadsheet, Plus, Trash2, Upload } from "lucide-react";
import Button from "./Button";
import Modal from "./Modal";
import DayDateField from "./DayDateField";
import { ALL_WEEKDAYS, WEEKDAY_NAMES, timetableDays, weekdayOf } from "../services/scheduling";
import { parseScheduleFile } from "../services/importService";
import { dayDate, formatDate, makeId, roadmapDayForDate } from "../utils/dates";

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const blankRow = () => ({ key: `row-${makeId()}`, name: "", description: "", start: "09:00", end: "10:00", day: "" });
const toRow = (r) => ({
  key: r.key || `row-${makeId()}`,
  name: r.name ?? r.title ?? "",
  description: r.description || "",
  start: r.start || "",
  end: r.end || "",
  day: r.day ?? "",
});

// One table pop-up for the whole timetable flow:
//  - first time: upload a CSV/Excel file (or type rows), see the full
//    table, edit/remove rows, then Create timetable.
//  - later: Update table opens the same pop-up with the current table;
//    a new file replaces the rows in the preview, and a warning is shown
//    before anything is changed. Nothing is saved until Create/Update.
export default function TimetableEditorModal({ existing = null, state, onSave, onClose }) {
  const duration = Number(state.settings.durationDays) || 60;
  const startDate = state.settings.startDate;
  const todayDay = clamp(roadmapDayForDate(startDate), 1, duration);
  const [name, setName] = useState(existing?.name || "My timetable");
  const [sourceFile, setSourceFile] = useState(existing?.sourceFile || "");
  const [rows, setRows] = useState(() => {
    const current = [...(existing?.rows || []), ...(existing?.dayRows || [])].map(toRow);
    return current.length ? current : [blankRow()];
  });
  const [startDay, setStartDay] = useState(existing?.startDay || todayDay);
  const [endDay, setEndDay] = useState(existing?.endDay || duration);
  const [weekdays, setWeekdays] = useState(existing?.weekdays || ALL_WEEKDAYS);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState(false);
  const [loadedFile, setLoadedFile] = useState("");
  const [textEdit, setTextEdit] = useState(null); // {key, field, label, value} big text pop-up

  const clean = rows.filter((r) => r.name.trim());
  const looseCount = clean.filter((r) => !String(r.day).trim()).length;
  const dayCountRows = clean.length - looseCount;
  const repeatDays = useMemo(
    () => timetableDays({ startDay, endDay, weekdays }, startDate, duration).length,
    [startDay, endDay, weekdays, startDate, duration]
  );

  const patchRow = (key, patch) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const removeRow = (key) => setRows((list) => (list.length > 1 ? list.filter((r) => r.key !== key) : [blankRow()]));
  const toggleWeekday = (d) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort()));

  const loadFile = async (file) => {
    try {
      setError("");
      const parsed = await parseScheduleFile(file);
      const next = parsed.rows.map(toRow).filter((r) => r.name.trim());
      if (!next.length) { setError("No tasks found in that file. Check the Task/Activity column."); return; }
      setRows(next);
      setSourceFile(parsed.fileName);
      setLoadedFile(parsed.fileName);
      if (!existing) setName(parsed.fileName.replace(/\.[^.]+$/, "") || "My timetable");
    } catch (e) {
      setError(e.message || "Could not read that file.");
    }
  };

  const submit = () => {
    if (!clean.length) { setError("Add at least one task row, or upload a CSV / Excel file."); return; }
    if (looseCount && !repeatDays) { setError("Pick at least one day of the week for the repeating tasks."); return; }
    if (endDay < startDay) { setError("End date must be on or after the start date."); return; }
    setError("");
    // Updating replaces the old table, so warn first. Cancel changes nothing.
    if (existing && !warning) { setWarning(true); return; }
    onSave({ name: name.trim(), sourceFile, rows: clean, startDay, endDay, weekdays });
  };

  return (
    <Modal
      title={existing ? `Update table — ${existing.name}` : "Create your timetable"}
      subtitle={existing
        ? "Edit the table below, or load a new CSV / Excel file to replace it. Nothing changes until you press Update table."
        : "Upload a CSV / Excel file or type the rows yourself. Check the full table, edit anything, then create it."}
      onClose={onClose}
      size="lg"
    >
      <div className="tt-editor">
        <div className="tt-editor-section"><h3 className="tt-editor-heading">1 · Name &amp; file</h3><div className="tt-editor-top">
          <label className="field-label tt-name-field">Timetable name
            <input value={name} title={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Daily study timetable" />
          </label>
          <label className="tt-upload-zone">
            <span className="tt-upload-icon"><Upload size={22} /></span>
            <span className="tt-upload-copy">
              <strong>{existing ? "Load new CSV / Excel file" : "Upload CSV / Excel file"}</strong>
              <small>{loadedFile ? `Loaded: ${loadedFile} — tap to choose a different file` : "Tap to choose a file — it fills the table below for checking first"}</small>
            </span>
            <span className="tt-upload-cta">Choose file</span>
            <input type="file" accept=".csv,.txt,.xlsx,.xls" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) loadFile(f); e.target.value = ""; }} />
          </label>
        </div>
        <p className="field-hint">
          <FileSpreadsheet size={13} /> Columns: Task, Start, End, Description, Day (optional).
          Rows without a Day repeat on the days you pick below; a row with a Day goes only to that day.
          {loadedFile ? <> Loaded <b>{loadedFile}</b> into the preview — edit it before saving.</> : null}
        </p></div>

        <div className="tt-editor-section"><h3 className="tt-editor-heading">2 · Tasks in the table <span>{clean.length} task{clean.length === 1 ? "" : "s"}</span></h3>
        <div className="table-wrap tt-editor-table">
          <table>
            <colgroup><col className="tt-col-num" /><col className="tt-col-task" /><col className="tt-col-time" /><col className="tt-col-time" /><col className="tt-col-desc" /><col className="tt-col-day" /><col className="tt-col-action" /></colgroup>
            <thead><tr><th>#</th><th>Task</th><th>Start</th><th>End</th><th>Description</th><th>Day</th><th aria-label="Remove" /></tr></thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.key}>
                  <td className="tt-row-num">{i + 1}</td>
                  <td><span className="tt-text-cell"><input readOnly value={row.name} title={row.name || "Click to write the task name"} placeholder="Task name — click to write" aria-label={`Task ${i + 1} name, click to edit in a big box`} onClick={() => setTextEdit({ key: row.key, field: "name", label: `Task ${i + 1} — task name`, value: row.name })} /><Expand size={14} aria-hidden="true" /></span></td>
                  <td><input type="time" value={row.start} onChange={(e) => patchRow(row.key, { start: e.target.value })} title={row.start} aria-label={`Task ${i + 1} start time`} /></td>
                  <td><input type="time" value={row.end} onChange={(e) => patchRow(row.key, { end: e.target.value })} title={row.end} aria-label={`Task ${i + 1} end time`} /></td>
                  <td><span className="tt-text-cell"><input readOnly value={row.description} title={row.description || "Click to write a description"} placeholder="Optional — click to write" aria-label={`Task ${i + 1} description, click to edit in a big box`} onClick={() => setTextEdit({ key: row.key, field: "description", label: `${row.name || `Task ${i + 1}`} — description`, value: row.description })} /><Expand size={14} aria-hidden="true" /></span></td>
                  <td><input className="tt-day-input" inputMode="numeric" value={row.day} onChange={(e) => patchRow(row.key, { day: e.target.value.replace(/\D/g, "") })} placeholder="Every day" title={row.day ? `Day ${row.day} only` : "Repeats on the days picked below"} aria-label={`Task ${i + 1} day (blank repeats)`} /></td>
                  <td><button type="button" className="icon-button danger tt-row-action" title={`Remove ${row.name || "row"}`} aria-label={`Remove row ${i + 1}`} onClick={() => removeRow(row.key)}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tt-editor-row-actions"><Button variant="secondary" onClick={() => setRows((list) => [...list, blankRow()])}><Plus size={14} /> Add row</Button><span className="muted-text">Blank Day = repeats · a Day number = only that day</span></div></div>

        <div className="tt-editor-section tt-editor-days"><h3 className="tt-editor-heading">3 · Repeat days</h3>
          <div className="form-two">
            <DayDateField label="Repeat from" day={startDay} onDay={(d) => setStartDay(clamp(d, 1, duration))} startDate={startDate} duration={duration} />
            <DayDateField label="Until (last day)" day={endDay} onDay={(d) => setEndDay(clamp(d, 1, duration))} startDate={startDate} duration={duration} minDay={startDay} />
          </div>
          <div className="weekday-row" role="group" aria-label="Days of the week">
            <span className="weekday-row-label">Repeat on</span>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button type="button" key={d} className={`weekday-chip ${weekdays.includes(d) ? "selected" : ""}`} aria-pressed={weekdays.includes(d)} onClick={() => toggleWeekday(d)}>{WEEKDAY_NAMES[d]}</button>
            ))}
          </div>
          <p className="field-hint tt-repeat-summary">
            {looseCount} repeating task{looseCount === 1 ? "" : "s"} × {repeatDays} day{repeatDays === 1 ? "" : "s"} ({formatDate(dayDate(startDate, startDay))} to {formatDate(dayDate(startDate, endDay))})
            {dayCountRows ? ` · ${dayCountRows} day-specific task${dayCountRows === 1 ? "" : "s"}` : ""}
          </p>
        </div>

        {warning && existing && (
          <div className="warn-box tt-update-warning" role="alert">
            <AlertTriangle size={17} />
            <div>
              <strong>Update the whole table?</strong>
              <p>The tasks from the old table will be replaced by this table on every day — names, times and removed rows will change, and no duplicates will be created. Tasks you already started or completed stay as your record. Press Cancel if you do not want this.</p>
            </div>
          </div>
        )}
        {error && <div className="error-box" role="alert">{error}</div>}
        <div className="form-actions tt-editor-actions">
          <span className="muted-text">{clean.length} task{clean.length === 1 ? "" : "s"} in the table</span>
          <Button variant="secondary" onClick={warning ? () => setWarning(false) : onClose}>Cancel</Button>
          <Button onClick={submit}><Check size={15} /> {existing ? (warning ? "Yes, update table" : "Update table") : "Create timetable"}</Button>
        </div>
      </div>
      {textEdit && (
        <Modal title={textEdit.label} subtitle="Write the full text here — Save puts it back into the table." onClose={() => setTextEdit(null)} size="md">
          <div className="tt-big-text">
            <textarea autoFocus rows={textEdit.field === "description" ? 8 : 4} value={textEdit.value}
              onChange={(e) => setTextEdit((t) => ({ ...t, value: e.target.value }))}
              placeholder={textEdit.field === "description" ? "Write the full description…" : "Write the full task name…"}
              aria-label={textEdit.label} />
            <div className="form-actions">
              <Button variant="secondary" onClick={() => setTextEdit(null)}>Cancel</Button>
              <Button onClick={() => { patchRow(textEdit.key, { [textEdit.field]: textEdit.value }); setTextEdit(null); }}><Check size={15} /> Save text</Button>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
