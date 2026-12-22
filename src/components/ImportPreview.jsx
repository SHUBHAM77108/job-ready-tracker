import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import Button from "./Button";

// Preview of an imported CSV/Excel file before anything is saved.
// For roadmaps it also warns about topics that already exist (same name), so importing the
// same file twice does not silently create duplicates.
export default function ImportPreview({ preview, onCancel, onImport, mode = "roadmap", existingTitles = [], taskOptions = [], initialConnected = [] }) {
  const [selected, setSelected] = useState(() => Object.fromEntries(preview.rows.map((r) => [r.id, true])));
  const [name, setName] = useState(preview.fileName.replace(/\.[^.]+$/, ""));
  const [replace, setReplace] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [connected, setConnected] = useState(() => [...(initialConnected || [])]);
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
          <p>{preview.fileName} · {rows.length} rows detected</p>
        </div>
        <button className="icon-button" onClick={onCancel} aria-label="Close preview"><X size={17} /></button>
      </div>

      <label className="field-label">
        Name for this {mode === "roadmap" ? "roadmap" : "timetable"}
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label={`Name for this ${mode}`} />
      </label>

      {mode === "roadmap" && duplicateCount > 0 && !replace && (
        <div className="warn-box" role="alert">
          {duplicateCount} topic{duplicateCount === 1 ? "" : "s"} pehle se roadmap mein hai (same naam).
          {skipDuplicates
            ? " Ye skip ho jayenge, duplicate nahi banenge."
            : " 'Skip duplicates' band hai, isliye ye dobara add ho jayenge aur duplicate ban jayenge."}
        </div>
      )}

      <div className="table-wrap preview-table">
        <table>
          <thead>
            <tr>
              <th><input type="checkbox" checked={all} aria-label="Select all rows" onChange={(e) => setSelected(Object.fromEntries(rows.map((r) => [r.id, e.target.checked])))} /></th>
              <th>{mode === "roadmap" ? "Topic / task" : "Task"}</th>
              <th>Start</th><th>End</th><th>Description</th><th>Day</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><input type="checkbox" checked={!!selected[row.id]} aria-label={`Select ${row.title || "row"}`} onChange={(e) => setSelected((s) => ({ ...s, [row.id]: e.target.checked }))} /></td>
                <td>
                  {row.title || "Untitled row"}
                  {isDuplicate(row) && <span className="dup-badge"> pehle se hai</span>}
                </td>
                <td>{row.start || "—"}</td>
                <td>{row.end || "—"}</td>
                <td>{row.description || "—"}</td>
                <td>{row.day || (mode === "timetable" ? "Every day" : "—")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mode === "roadmap" && (
        <>
          <label className="field-label">
            <input type="checkbox" checked={skipDuplicates} disabled={replace} onChange={(e) => setSkipDuplicates(e.target.checked)} />
            {" "}Skip duplicates — jo topics pehle se hain, unhe dobara mat add karo (recommended)
          </label>
          {taskOptions.length > 0 && (
            <div className="connect-tasks">
              <span className="when-label">Connect to task(s) — ye roadmap kin daily tasks ke saath join hai?</span>
              <div className="skip-days-row" role="group" aria-label="Connect roadmap to tasks">
                {taskOptions.map((name) => (
                  <label key={name} className={`skip-day-chip ${connected.includes(name) ? "selected" : ""}`}>
                    <input type="checkbox" checked={connected.includes(name)} onChange={() => toggleConnected(name)} aria-label={`Connect to ${name}`} />
                    {name}
                  </label>
                ))}
              </div>
              <small className="field-hint">Tick kiye hue task ke neeche roz aaj ka topic dikhega. Ek se zyada task tick kar sakte ho — dusre slot mein agla topic dikhega.</small>
            </div>
          )}
          <label className="field-label">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            {" "}Replace all current topics with this file — purane saare topics hat jayenge, sirf file wale rahenge
          </label>
        </>
      )}

      <div className="form-actions">
        <span className="muted-text">
          {count} rows selected{mode === "roadmap" && importCount !== count ? ` · ${importCount} import honge` : ""}
        </span>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button
          disabled={mode === "roadmap" && importCount === 0}
          onClick={() => onImport({ rows: rows.filter((r) => selected[r.id]), name, replace, skipDuplicates, connectedTasks: connected })}
        >
          <Check size={15} /> {mode === "timetable" ? "Continue" : "Import selected"}
        </Button>
      </div>
    </section>
  );
}
