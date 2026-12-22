import { Fragment, useMemo, useState } from "react";
import { ArrowLeft, BookMarked, Copy, Eye, EyeOff, Lock, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import Modal from "./Modal";
import Button from "./Button";
import { makeId } from "../utils/dates";

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/g;
// Plain text with clickable http(s) links.
const linkify = text => String(text || "").split(URL_PATTERN).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a> : <Fragment key={i}>{part}</Fragment>);
const shortDate = iso => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""; };
const longDate = iso => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : ""; };

// Notes that stay with you on every page: important links, passwords, key topics. Opened from the top bar.
// The list shows small cards (title + a short preview); tap a card to read the whole note.
export default function SpecialNotes({ state, update, flash, onClose }) {
  const notes = state.specialNotes || [];
  const [editing, setEditing] = useState(null);   // note being created / edited
  const [openId, setOpenId] = useState(null);     // note shown in full
  const [revealed, setRevealed] = useState(false);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => notes.filter(n => !needle || `${n.title} ${n.hidden ? "" : n.body}`.toLowerCase().includes(needle)), [notes, needle]);
  const current = openId ? notes.find(n => n.id === openId) || null : null;

  const write = list => update(s => ({ ...s, specialNotes: list(s.specialNotes || []) }));
  const open = id => { setRevealed(false); setOpenId(id); };
  const startNew = () => setEditing({ id: makeId(), title: "", body: "", hidden: false, isNew: true });
  const save = e => {
    e.preventDefault();
    const title = editing.title.trim(), body = editing.body.trim();
    if (!title && !body) { flash("Write a title or some text first."); return; }
    const note = { id: editing.id, title: title || "Untitled note", body: editing.body.replace(/\s+$/, ""), hidden: !!editing.hidden, createdAt: editing.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    write(list => editing.isNew ? [note, ...list] : list.map(n => n.id === note.id ? note : n));
    if (!editing.isNew) open(note.id);
    setEditing(null);
    flash("Special note saved.");
  };
  const remove = note => { if (!confirm(`Delete “${note.title}”? This cannot be undone.`)) return; write(list => list.filter(n => n.id !== note.id)); setOpenId(null); flash("Special note deleted."); };
  const copy = async note => { try { await navigator.clipboard.writeText(note.body); flash("Copied."); } catch { flash("Could not copy. Select the text and copy it."); } };

  const back = (label, onClick) => <button type="button" className="sn-back" onClick={onClick}><ArrowLeft size={15} /> {label}</button>;

  /* ---------- create / edit ---------- */
  if (editing) return <Modal title={editing.isNew ? "New special note" : "Edit special note"} subtitle="Always here, on every page" size="lg" onClose={onClose}>
    <form className="sn-form" onSubmit={save}>
      <label>Title<input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} placeholder="e.g. GitHub login, Interview links, Important topics" autoFocus /></label>
      <label>Note<textarea rows={9} value={editing.body} onChange={e => setEditing({ ...editing, body: e.target.value })} placeholder="Links, passwords, topics… anything you always want to see." /></label>
      <label className="inline-check"><input type="checkbox" checked={!!editing.hidden} onChange={e => setEditing({ ...editing, hidden: e.target.checked })} /> <Lock size={13} /> Hide the text until I tap Show (good for passwords)</label>
      <div className="form-actions"><Button variant="secondary" type="button" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit"><Save size={14} /> Save note</Button></div>
    </form>
  </Modal>;

  /* ---------- one note, full text ---------- */
  if (current) {
    const masked = current.hidden && !revealed;
    return <Modal title="Special notes" subtitle="Always here, on every page" size="lg" onClose={onClose}>
      {back("All notes", () => setOpenId(null))}
      <article className="sn-view">
        <div className="sn-view-head">
          <h3>{current.hidden && <Lock size={15} />}{current.title}</h3>
          <small>{current.updatedAt && current.updatedAt !== current.createdAt ? `Updated ${longDate(current.updatedAt)}` : current.createdAt ? `Saved ${longDate(current.createdAt)}` : ""}</small>
        </div>
        <div className={`sn-full ${masked ? "is-masked" : ""}`}>{!current.body ? <span className="sn-empty">This note has no text.</span> : masked ? "••••••••••" : linkify(current.body)}</div>
        <div className="sn-view-actions">
          {current.hidden && <Button variant="secondary" onClick={() => setRevealed(v => !v)}>{revealed ? <EyeOff size={14} /> : <Eye size={14} />} {revealed ? "Hide" : "Show"}</Button>}
          {current.body && <Button variant="secondary" onClick={() => copy(current)}><Copy size={14} /> Copy</Button>}
          <Button variant="secondary" onClick={() => setEditing({ ...current })}><Pencil size={14} /> Edit</Button>
          <Button variant="secondary" className="danger-text" onClick={() => remove(current)}><Trash2 size={14} /> Delete</Button>
        </div>
      </article>
    </Modal>;
  }

  /* ---------- list of small cards ---------- */
  return <Modal title="Special notes" subtitle="Always here, on every page" size="lg" onClose={onClose}>
    <div className="sn-toolbar">
      {notes.length > 3 && <label className="search-pill"><Search size={14} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search notes…" aria-label="Search special notes" /></label>}
      <Button onClick={startNew}><Plus size={14} /> Add note</Button>
    </div>
    {!notes.length && <div className="empty-state small"><div className="empty-icon"><BookMarked size={22} /></div><h3>Keep important things handy</h3><p>Add links, passwords, key topics or anything else you always want to find quickly. Add as many notes as you like, each with its own title.</p></div>}
    {notes.length > 0 && <div className="sn-grid">
      {visible.map(note => <button type="button" className="sn-tile" key={note.id} onClick={() => open(note.id)} aria-label={`Open note ${note.title}`}>
        <span className="sn-tile-top"><span className="sn-icon">{note.hidden ? <Lock size={15} /> : <BookMarked size={15} />}</span><small>{shortDate(note.updatedAt || note.createdAt)}</small></span>
        <strong>{note.title}</strong>
        <span className={`sn-preview ${note.hidden ? "is-masked" : ""}`}>{note.hidden ? "Hidden note · tap to open" : (note.body || "No text").replace(/\s+/g, " ")}</span>
      </button>)}
    </div>}
    {needle && !visible.length && <p className="muted-text">No note matches “{query}”.</p>}
    <p className="sn-hint"><Lock size={12} /> Notes are saved in your account together with the rest of your tracker. For very sensitive passwords (banking, email) a password manager is safer.</p>
  </Modal>;
}
