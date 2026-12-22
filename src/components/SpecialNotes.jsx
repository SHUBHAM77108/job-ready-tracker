import { Fragment, useMemo, useState } from "react";
import { AlignLeft, ArrowLeft, BookMarked, Copy, ExternalLink, Eye, EyeOff, Image as ImageIcon, Link2, Lock, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import Modal from "./Modal";
import Button from "./Button";
import { SingleSelectMenu } from "./SelectMenu.jsx";
import { isImageUrl } from "./TaskResourcesModal.jsx";
import { cleanUrl } from "../services/taskWork";
import { makeId } from "../utils/dates";

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/g;
// Plain text with clickable http(s) links.
const linkify = text => String(text || "").split(URL_PATTERN).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a> : <Fragment key={i}>{part}</Fragment>);
const shortDate = iso => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""; };
const longDate = iso => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : ""; };
const hostOf = rawUrl => { try { return new URL(rawUrl).hostname.replace(/^www\./, ""); } catch { return rawUrl; } };

// A special note has a type the user picks: "text", "url" or "image".
// The content itself stays in `body` (text, or the URL / image URL), so
// older notes without a type keep working — a lone image URL is shown
// as a picture automatically.
export const noteKind = note => {
  if (note?.kind === "url" || note?.kind === "image" || note?.kind === "text") return note.kind;
  const body = String(note?.body || "").trim();
  if (/^https?:\/\/\S+$/.test(body) && isImageUrl(body)) return "image";
  return "text";
};

const NOTE_TYPE_OPTIONS = [
  { value: "text", label: "Text", hint: "Write anything — links inside stay clickable" },
  { value: "url", label: "URL", hint: "One link, shown as an openable card" },
  { value: "image", label: "Image", hint: "Image URL — the picture is shown" },
];

const KindIcon = ({ kind, size = 15 }) =>
  kind === "image" ? <ImageIcon size={size} /> : kind === "url" ? <Link2 size={size} /> : <AlignLeft size={size} />;

const KIND_LABEL = { text: "Text", url: "URL", image: "Image" };

// Image with a visible fallback: if the picture cannot load, show a clear
// message and the link instead of silently hiding the image.
const NoteImage = ({ src, alt = "", className = "" }) => {
  const [failed, setFailed] = useState(false);
  if (!src) return null;
  if (failed) return <span className={`sn-image-fallback ${className}`}><ImageIcon size={18} /><span>Image could not load. <a href={src} target="_blank" rel="noreferrer">Open image link</a></span><small>{src}</small></span>;
  return <img className={className} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
};

// Notes that stay with you on every page: important links, passwords, key topics. Opened from the top bar.
// The list shows small cards (title + a short preview); tap a card to read the whole note.
export default function SpecialNotes({ state, update, flash, onClose }) {
  const notes = state.specialNotes || [];
  const [editing, setEditing] = useState(null);   // note being created / edited
  const [openId, setOpenId] = useState(null);     // note shown in full
  const [revealed, setRevealed] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => notes.filter(n => !needle || `${n.title} ${n.hidden ? "" : n.body}`.toLowerCase().includes(needle)), [notes, needle]);
  const current = openId ? notes.find(n => n.id === openId) || null : null;

  const write = list => update(s => ({ ...s, specialNotes: list(s.specialNotes || []) }));
  const open = id => { setRevealed(false); setOpenId(id); };
  const startNew = () => { setError(""); setEditing({ id: makeId(), title: "", body: "", kind: "text", hidden: false, isNew: true }); };
  const startEdit = note => { setError(""); setEditing({ ...note, kind: noteKind(note) }); };
  const save = e => {
    e.preventDefault();
    const kind = editing.kind || "text";
    const title = editing.title.trim();
    let body = editing.body.trim();
    if (kind === "url" || kind === "image") {
      const clean = cleanUrl(body);
      if (!clean) { setError(kind === "image" ? "Add a valid image address, like https://…/image.png" : "Add a valid web address, like https://example.com/…"); return; }
      body = clean;
    } else if (!title && !body) { setError("Write a title or some text first."); return; }
    const note = { id: editing.id, title: title || (kind === "text" ? "Untitled note" : hostOf(body)), body: kind === "text" ? editing.body.replace(/\s+$/, "") : body, kind, hidden: !!editing.hidden, createdAt: editing.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    write(list => editing.isNew ? [note, ...list] : list.map(n => n.id === note.id ? note : n));
    if (!editing.isNew) open(note.id);
    setEditing(null); setError("");
    flash("Special note saved.");
  };
  const remove = note => setConfirmDelete(note);
  const doRemove = () => { if (!confirmDelete) return; write(list => list.filter(n => n.id !== confirmDelete.id)); setConfirmDelete(null); setOpenId(null); flash("Special note deleted."); };
  const deleteDialog = confirmDelete && <Modal title="Delete this note?" subtitle={confirmDelete.title} size="sm" onClose={() => setConfirmDelete(null)}>
    <p>This special note will be deleted. This cannot be undone.</p>
    <div className="form-actions stack-mobile"><Button variant="secondary" onClick={() => setConfirmDelete(null)}>Cancel</Button><Button onClick={doRemove}><Trash2 size={14} /> Yes, delete</Button></div>
  </Modal>;
  const copy = async note => { try { await navigator.clipboard.writeText(note.body); flash("Copied."); } catch { flash("Could not copy. Select the text and copy it."); } };

  const back = (label, onClick) => <button type="button" className="sn-back" onClick={onClick}><ArrowLeft size={15} /> {label}</button>;

  /* ---------- create / edit ---------- */
  if (editing) {
    const kind = editing.kind || "text";
    const imagePreview = kind === "image" ? cleanUrl(editing.body) : null;
    return <Modal title={editing.isNew ? "New special note" : "Edit special note"} subtitle="Always here, on every page" size="lg" onClose={onClose}>
      <form className="sn-form" onSubmit={save}>
        <div className="sn-field-row">
          <SingleSelectMenu label="Type" options={NOTE_TYPE_OPTIONS} value={kind} onChange={value => { setEditing({ ...editing, kind: value }); setError(""); }} />
          <label className="sn-field">Title
            <input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} placeholder={kind === "image" ? "e.g. Architecture diagram" : kind === "url" ? "e.g. Interview links" : "e.g. GitHub login, Important topics"} autoFocus />
          </label>
        </div>
        {kind === "text" && <label className="sn-field">Note
          <textarea rows={9} value={editing.body} onChange={e => setEditing({ ...editing, body: e.target.value })} placeholder="Links, passwords, topics… anything you always want to see." />
          <small className="sn-field-hint">Links written inside the note stay clickable.</small>
        </label>}
        {kind === "url" && <label className="sn-field">URL
          <input value={editing.body} onChange={e => setEditing({ ...editing, body: e.target.value })} placeholder="https://…" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <small className="sn-field-hint">One link, shown as an openable card.</small>
        </label>}
        {kind === "image" && <label className="sn-field">Image URL
          <input value={editing.body} onChange={e => setEditing({ ...editing, body: e.target.value })} placeholder="https://…/image.png" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <small className="sn-field-hint">Paste an image address — the picture shows below.</small>
        </label>}
        {imagePreview && <span className="sn-image-preview"><NoteImage src={imagePreview} alt={editing.title || "Note image"} /></span>}
        <label className="sn-hide-row">
          <input type="checkbox" checked={!!editing.hidden} onChange={e => setEditing({ ...editing, hidden: e.target.checked })} />
          <span className="sn-hide-copy"><strong><Lock size={14} /> Hide the content</strong><small>It stays hidden until you tap Show — good for passwords.</small></span>
        </label>
        {error && <div className="error-box" role="alert">{error}</div>}
        <div className="form-actions"><Button variant="secondary" type="button" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit"><Save size={14} /> Save note</Button></div>
      </form>
    </Modal>;
  }

  /* ---------- one note, full content ---------- */
  if (current) {
    const kind = noteKind(current);
    const masked = current.hidden && !revealed;
    return <Modal title="Special notes" subtitle="Always here, on every page" size="lg" onClose={onClose}>
      {back("All notes", () => setOpenId(null))}
      <article className="sn-view">
        <div className="sn-view-head">
          <h3>{current.hidden && <Lock size={15} />}{current.title}</h3>
          <small><span className="sn-kind-label"><KindIcon kind={kind} size={12} /> {KIND_LABEL[kind]}</span>{current.updatedAt && current.updatedAt !== current.createdAt ? ` · Updated ${longDate(current.updatedAt)}` : current.createdAt ? ` · Saved ${longDate(current.createdAt)}` : ""}</small>
        </div>
        {masked
          ? <div className="sn-full is-masked">••••••••••</div>
          : kind === "image"
            ? <span className="sn-image-full"><NoteImage src={current.body} alt={current.title} /><a className="sn-image-url" href={current.body} target="_blank" rel="noreferrer">{current.body} <ExternalLink size={12} /></a></span>
            : kind === "url"
              ? <a className="sn-url-card" href={current.body} target="_blank" rel="noreferrer"><span className="sn-icon"><Link2 size={16} /></span><span className="sn-url-copy"><strong>{hostOf(current.body)}</strong><small>{current.body}</small></span><ExternalLink size={15} /></a>
              : <div className="sn-full">{!current.body ? <span className="sn-empty">This note has no text.</span> : linkify(current.body)}</div>}
        <div className="sn-view-actions">
          {current.hidden && <Button variant="secondary" onClick={() => setRevealed(v => !v)}>{revealed ? <EyeOff size={14} /> : <Eye size={14} />} {revealed ? "Hide" : "Show"}</Button>}
          {current.body && <Button variant="secondary" onClick={() => copy(current)}><Copy size={14} /> Copy</Button>}
          <Button variant="secondary" onClick={() => startEdit(current)}><Pencil size={14} /> Edit</Button>
          <Button variant="secondary" className="danger-text" onClick={() => remove(current)}><Trash2 size={14} /> Delete</Button>
        </div>
      </article>
      {deleteDialog}
    </Modal>;
  }

  /* ---------- list of small cards ---------- */
  return <Modal title="Special notes" subtitle="Always here, on every page" size="lg" onClose={onClose}>
    <div className="sn-toolbar">
      {notes.length > 3 && <label className="search-pill"><Search size={14} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search notes…" aria-label="Search special notes" /></label>}
      <Button onClick={startNew}><Plus size={14} /> Add note</Button>
    </div>
    {!notes.length && <div className="empty-state small"><div className="empty-icon"><BookMarked size={22} /></div><h3>Keep important things handy</h3><p>Add a text note, a link or an image — anything you always want to find quickly. Add as many notes as you like, each with its own title.</p></div>}
    {notes.length > 0 && <div className="sn-grid">
      {visible.map(note => {
        const kind = noteKind(note);
        return <button type="button" className="sn-tile" key={note.id} onClick={() => open(note.id)} aria-label={`Open note ${note.title}`}>
          <span className="sn-tile-top"><span className="sn-icon">{note.hidden ? <Lock size={15} /> : <KindIcon kind={kind} />}</span><small>{KIND_LABEL[kind]} · {shortDate(note.updatedAt || note.createdAt)}</small></span>
          <strong>{note.title}</strong>
          {kind === "image" && !note.hidden
            ? <span className="sn-tile-image"><NoteImage src={note.body} alt="" /></span>
            : <span className={`sn-preview ${note.hidden ? "is-masked" : ""}`}>{note.hidden ? "Hidden note · tap to open" : kind === "url" ? hostOf(note.body) : (note.body || "No text").replace(/\s+/g, " ")}</span>}
        </button>;
      })}
    </div>}
    {needle && !visible.length && <p className="muted-text">No note matches “{query}”.</p>}
    {deleteDialog}
    <p className="sn-hint"><Lock size={12} /> Notes are saved in your account together with the rest of your tracker. For very sensitive passwords (banking, email) a password manager is safer.</p>
  </Modal>;
}
