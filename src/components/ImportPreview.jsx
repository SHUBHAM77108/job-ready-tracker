import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import Button from "./Button";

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
      if (!name.trim()) { setFormError("Roadmap ka naam likho — jaise JavaScript Roadmap ya English Speaking."); return; }
      if (taskOptions.length && !connected.length) { setFormError("Kam se kam ek task select karo — ye roadmap kis daily task ke saath connect hoga? Bina task select kiye upload nahi hoga, kyunki phir aaj ka topic Daily tracker mein nahi dikhega."); return; }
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
          <p>{preview.fileName} · {rows.length} topics mile{asNew ? " · naya roadmap banega" : ""}. Jo topic nahi chahiye, use hata do.</p>
        </div>
        <button className="icon-button" onClick={onCancel} aria-label="Close preview"><X size={17} /></button>
      </div>

      <label className="field-label">
        {mode === "roadmap" ? "Roadmap ka naam *" : "Name for this timetable"}
        <input value={name} onChange={(e) => { setName(e.target.value); setFormError(""); }} placeholder="e.g. JavaScript Roadmap" aria-label={`Name for this ${mode}`} />
        {mode === "roadmap" && <small className="field-hint">File ke naam se suggestion bhara hai — chaaho to apna naam likh do. Baad mein Roadmap settings se badal bhi sakte ho.</small>}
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
              <th>Start</th><th>End</th><th>Description</th><th>Day</th><th>Hatao</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={selected[row.id] ? "" : "preview-row-removed"}>
                <td><input type="checkbox" checked={!!selected[row.id]} aria-label={`Select ${row.title || "row"}`} onChange={(e) => setSelected((s) => ({ ...s, [row.id]: e.target.checked }))} /></td>
                <td>
                  {row.title || "Untitled row"}
                  {isDuplicate(row) && <span className="dup-badge"> pehle se hai</span>}
                </td>
                <td>{row.start || "—"}</td>
                <td>{row.end || "—"}</td>
                <td>{row.description || "—"}</td>
                <td>{row.day || (mode === "timetable" ? "Every day" : "—")}</td>
                <td>{selected[row.id]
                  ? <button type="button" className="icon-button danger" title="Ye topic hata do" aria-label={`Hatao ${row.title || "topic"}`} onClick={() => setSelected((s2) => ({ ...s2, [row.id]: false }))}><X size={15} /></button>
                  : <button type="button" className="link-button" onClick={() => setSelected((s2) => ({ ...s2, [row.id]: true }))}>Wapas lao</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mode === "roadmap" && (
        <>
          {!asNew && <label className="field-label check-row">
            <input type="checkbox" checked={skipDuplicates} disabled={replace} onChange={(e) => setSkipDuplicates(e.target.checked)} />
            <span>Skip duplicates — jo topics pehle se hain, unhe dobara mat add karo (recommended)</span>
          </label>}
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
              <small className="field-hint">Kam se kam ek task select karna zaroori hai. Tick kiye hue task ke neeche roz aaj ka topic dikhega. Ek se zyada task tick kar sakte ho — dusre slot mein agla topic dikhega.</small>
            </div>
          )}
          <div className="connect-tasks">
            <span className="when-label">Kaise follow karna hai?</span>
            <div className="follow-presets" role="radiogroup" aria-label="Follow karne ka tareeka">
              {[["one","Har din 1 topic","Roz ek topic, aaram se"],["two","Har din 2 topics","Roz do topics, tez pace"],["slots","Alag-alag time par","Har connected task/slot mein agla topic"],["file","File ke Day ke hisaab se","CSV mein jo Day likha hai, wahi date"],["custom","Custom","Khud tay karo roz kitne topics"]].map(([v,label,hint]) => (
                <label key={v} className={`follow-preset ${follow === v ? "selected" : ""}`}>
                  <input type="radio" name="import-follow" checked={follow === v} onChange={() => setFollow(v)} />
                  <span><strong>{label}</strong><small>{hint}</small></span>
                </label>
              ))}
            </div>
            {follow === "custom" && <label className="field-label">Roz kitne topics?<input type="number" min="1" max="12" value={perDay} onChange={(e) => setPerDay(e.target.value)} aria-label="Roz kitne topics" /></label>}
            {follow === "slots" && <small className="field-hint">Upar jitne task select karoge, roz utne hi topics aage badhenge — har slot mein agla topic.</small>}
            {follow !== "file" && <small className="field-hint">Topics isi kram mein dates par lagenge, weekly off wale din skip karke.</small>}
          </div>
          <div className="connect-tasks">
            <span className="when-label">Weekly off — kin dinon par topic nahi lagega?</span>
            <div className="skip-days-row" role="group" aria-label="Weekly off days">
              {WEEKDAYS.map(([wd, label]) => (
                <label key={wd} className={`skip-day-chip ${skipWeekdays.includes(wd) ? "selected" : ""}`}>
                  <input type="checkbox" checked={skipWeekdays.includes(wd)} onChange={() => toggleSkip(wd)} aria-label={`${label} off rakho`} />
                  {label}
                </label>
              ))}
            </div>
            <small className="field-hint">Sunday pehle se tick hai. Koi aur din off rakhna ho to woh tick karo. Baad mein Roadmap settings se badal bhi sakte ho.</small>
          </div>
          {!asNew && <label className="field-label check-row">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            <span>Replace all current topics with this file — purane saare topics hat jayenge, sirf file wale rahenge</span>
          </label>}
        </>
      )}

      {formError && <div className="error-box" role="alert">{formError}</div>}
      <div className="form-actions">
        <span className="muted-text">
          {count} topics selected{mode === "roadmap" && importCount !== count ? ` · ${importCount} import honge` : ""}
        </span>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button
          disabled={mode === "roadmap" && importCount === 0}
          onClick={submit}
        >
          <Check size={15} /> {mode === "timetable" ? "Continue" : asNew ? "Roadmap banao" : "Import selected"}
        </Button>
      </div>
    </section>
  );
}
