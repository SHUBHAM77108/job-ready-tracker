import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import Button from "./Button";
import ConnectTasksDropdown from "./ConnectTasksDropdown";

// Preview of an imported CSV/Excel file before anything is saved.
// For roadmaps it also warns about topics that already exist (same name), so importing the
// same file twice does not silently create duplicates.
export default function ImportPreview({ preview, onCancel, onImport, mode = "roadmap", existingTitles = [], taskOptions = [], initialConnected = [], initialSkipWeekdays = [0], asNew = false }) {
  const [selected, setSelected] = useState(() => Object.fromEntries(preview.rows.map((r) => [r.id, true])));
  const [name, setName] = useState(preview.fileName.replace(/\.[^.]+$/, ""));
  const [replace, setReplace] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [connected, setConnected] = useState(() => [...(initialConnected || [])]);
  const [skipWeekdays, setSkipWeekdays] = useState(() => [...(initialSkipWeekdays?.length ? initialSkipWeekdays : [0])]);
  const [formError, setFormError] = useState("");
  const [follow, setFollow] = useState("one");
  const [perDay, setPerDay] = useState(2);
  const WEEKDAYS = [[1,"Mon"],[2,"Tue"],[3,"Wed"],[4,"Thu"],[5,"Fri"],[6,"Sat"],[0,"Sun"]];
  const toggleSkip = (wd) => setSkipWeekdays((list) => (list.includes(wd) ? list.filter((d) => d !== wd) : [...list, wd]));
  const submit = () => {
    if (mode === "roadmap") {
      if (!name.trim()) { setFormError("Enter a roadmap name — for example JavaScript Roadmap or English Speaking."); return; }
      if (taskOptions.length && !connected.length) { setFormError("Select at least one task — which daily task should this roadmap connect to? Without a task, today's topic will not show in the Daily Tracker."); return; }
    }
    setFormError("");
    const topicsPerDay = follow === "two" ? 2 : follow === "slots" ? Math.max(1, connected.length || 1) : follow === "custom" ? Math.max(1, Math.min(12, Number(perDay) || 1)) : 1;
    onImport({ rows: rows.filter((r) => selected[r.id]), name: name.trim(), replace: asNew ? false : replace, skipDuplicates, connectedTasks: connected, skipWeekdays, followMode: follow, topicsPerDay });
  };
  const toggleConnected = (name) =>
    setConnected((list) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]));
  const rows = preview.rows;
  const existing = useMemo(
    () => new Set((existingTitles || []).map((t) => String(t).trim().toLowerCase())),
    [existingTitles]
  );
  const isDuplicate = (row) => mode === "roadmap" && !!row.title?.trim() && existing.has(row.title.trim().toLowerCase());
  const duplicateCount = rows.filter((r) => selected[r.id] && isDuplicate(r)).length;
  const all = rows.length > 0 && rows.every((r) => selected[r.id]);
  const count = useMemo(() => rows.filter((r) => selected[r.id]).length, [rows, selected]);
  const importCount = replace || !skipDuplicates ? count : count - duplicateCount;

  return (
    <section className="panel import-preview">
      <div className="panel-heading">
        <div>
          <h2>Preview before importing</h2>
          <p>{preview.fileName} · {rows.length} topics found{asNew ? " · a new roadmap will be created" : ""}. Remove any topic you do not want.</p>
        </div>
        <button className="icon-button" onClick={onCancel} aria-label="Close preview"><X size={17} /></button>
      </div>

      <label className="field-label">
        {mode === "roadmap" ? "Roadmap name *" : "Name for this timetable"}
        <input value={name} onChange={(e) => { setName(e.target.value); setFormError(""); }} placeholder="e.g. JavaScript Roadmap" aria-label={`Name for this ${mode}`} />
        {mode === "roadmap" && <small className="field-hint">Suggested from the file name — change it if you like. You can also rename it later in Roadmap settings.</small>}
      </label>

      {mode === "roadmap" && duplicateCount > 0 && !replace && (
        <div className="warn-box" role="alert">
          {duplicateCount} topic{duplicateCount === 1 ? "" : "s"} already in the roadmap (same name).
          {skipDuplicates
            ? " These will be skipped, so no duplicates are created."
            : " 'Skip duplicates' is off, so these will be added again as duplicates."}
        </div>
      )}

      <div className="table-wrap preview-table">
        <table>
          <thead>
            <tr>
              <th><input type="checkbox" checked={all} aria-label="Select all rows" onChange={(e) => setSelected(Object.fromEntries(rows.map((r) => [r.id, e.target.checked])))} /></th>
              <th>{mode === "roadmap" ? "Topic / task" : "Task"}</th>
              <th>Start</th><th>End</th><th>Description</th><th>Day</th><th>Remove</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={selected[row.id] ? "" : "preview-row-removed"}>
                <td><input type="checkbox" checked={!!selected[row.id]} aria-label={`Select ${row.title || "row"}`} onChange={(e) => setSelected((s) => ({ ...s, [row.id]: e.target.checked }))} /></td>
                <td>
                  {row.title || "Untitled row"}
                  {isDuplicate(row) && <span className="dup-badge"> already exists</span>}
                </td>
                <td>{row.start || "—"}</td>
                <td>{row.end || "—"}</td>
                <td>{row.description || "—"}</td>
                <td>{row.day || (mode === "timetable" ? "Every day" : "—")}</td>
                <td>{selected[row.id]
                  ? <button type="button" className="icon-button danger" title="Remove this topic" aria-label={`Remove ${row.title || "topic"}`} onClick={() => setSelected((s2) => ({ ...s2, [row.id]: false }))}><X size={15} /></button>
                  : <button type="button" className="link-button" onClick={() => setSelected((s2) => ({ ...s2, [row.id]: true }))}>Restore</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mode === "roadmap" && (
        <>
          {!asNew && <label className="field-label check-row">
            <input type="checkbox" checked={skipDuplicates} disabled={replace} onChange={(e) => setSkipDuplicates(e.target.checked)} />
            <span>Skip duplicates — do not add topics that already exist (recommended)</span>
          </label>}
          {taskOptions.length > 0 && (
            <div className="connect-tasks">
              <ConnectTasksDropdown options={taskOptions} selected={connected} onToggle={toggleConnected} label="Connect to task(s)" />
              <small className="field-hint">Select at least one task. Today's topic shows inside each connected task, and later slots show the next topics.</small>
            </div>
          )}
          <div className="connect-tasks">
            <span className="when-label">How do you want to follow it?</span>
            <div className="follow-presets" role="radiogroup" aria-label="How to follow">
              {[["one","1 topic per day","One topic a day, steady pace"],["two","2 topics per day","Two topics a day, faster pace"],["slots","Different times","Next topic in each connected task/slot"],["file","Use the Day column","Use the Day values from the CSV file"],["custom","Custom","Choose topics per day yourself"]].map(([v,label,hint]) => (
                <label key={v} className={`follow-preset ${follow === v ? "selected" : ""}`}>
                  <input type="radio" name="import-follow" checked={follow === v} onChange={() => setFollow(v)} />
                  <span><strong>{label}</strong><small>{hint}</small></span>
                </label>
              ))}
            </div>
            {follow === "custom" && <label className="field-label">Topics per day?<input type="number" min="1" max="12" value={perDay} onChange={(e) => setPerDay(e.target.value)} aria-label="Topics per day" /></label>}
            {follow === "slots" && <small className="field-hint">The more tasks you select above, the more topics advance each day — the next topic in each slot.</small>}
            {follow !== "file" && <small className="field-hint">Topics will be placed in this order, skipping weekly off days.</small>}
          </div>
          <div className="connect-tasks">
            <span className="when-label">Weekly off — which days should have no topics?</span>
            <div className="skip-days-row" role="group" aria-label="Weekly off days">
              {WEEKDAYS.map(([wd, label]) => (
                <label key={wd} className={`skip-day-chip ${skipWeekdays.includes(wd) ? "selected" : ""}`}>
                  <input type="checkbox" checked={skipWeekdays.includes(wd)} onChange={() => toggleSkip(wd)} aria-label={`Keep ${label} off`} />
                  {label}
                </label>
              ))}
            </div>
            <small className="field-hint">Sunday is selected by default. Select another day if you want a different day off. You can change this later in Roadmap settings.</small>
          </div>
          {!asNew && <label className="field-label check-row">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            <span>Replace all current topics with this file — all current topics will be removed</span>
          </label>}
        </>
      )}

      {formError && <div className="error-box" role="alert">{formError}</div>}
      <div className="form-actions">
        <span className="muted-text">
          {count} topics selected{mode === "roadmap" && importCount !== count ? ` · ${importCount} will be imported` : ""}
        </span>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button
          disabled={mode === "roadmap" && importCount === 0}
          onClick={submit}
        >
          <Check size={15} /> {mode === "timetable" ? "Continue" : asNew ? "Create roadmap" : "Import selected"}
        </Button>
      </div>
    </section>
  );
}
