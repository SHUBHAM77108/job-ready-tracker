import { useState } from "react";
import { Check, ExternalLink, Globe, Link2, ListVideo, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import Modal from "./Modal";
import Button from "./Button";
import { cleanUrl } from "../services/taskWork";
import { makeId } from "../utils/dates";

// Resources belong to the task name (see services/taskResources.jsx):
// callers pass the shared link list in task.work.links, and onSaveLinks
// saves it for that task on every day.
export const resourceCount = (task) => task?.work?.links?.length || 0;

// What kind of link is this? Shown as a small label next to each resource.
export function resourceKind(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { return { id: "website", label: "Website" }; }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const isYouTube = host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be" || host === "music.youtube.com";
  if (isYouTube && (url.pathname.startsWith("/playlist") || url.searchParams.has("list"))) return { id: "playlist", label: "YouTube playlist" };
  if (isYouTube) return { id: "video", label: "YouTube video" };
  return { id: "website", label: "Website" };
}

export const ResourceKindIcon = ({ kind, size = 16 }) =>
  kind === "playlist" ? <ListVideo size={size} /> : kind === "video" ? <Play size={size} /> : <Globe size={size} />;

const hostOf = (rawUrl) => { try { return new URL(rawUrl).hostname.replace(/^www\./, ""); } catch { return rawUrl; } };

// Pop-up behind every task's Resources button: see, open, add, edit and
// delete the video / playlist / website links saved for that task.
// Every change saves straight away through onSaveLinks(links).
export default function TaskResourcesModal({ task, dateLabel, onSaveLinks, onClose }) {
  const [links, setLinks] = useState(() => [...(task.work?.links || [])]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [error, setError] = useState("");

  const commit = (next) => { setLinks(next); onSaveLinks(next); };

  const addResource = (e) => {
    e.preventDefault();
    const clean = cleanUrl(url);
    if (!clean) return setError("Add a valid web address, like https://youtube.com/… or https://developer.mozilla.org/…");
    commit([...links, { id: makeId(), title: title.trim() || hostOf(clean), url: clean }]);
    setTitle(""); setUrl(""); setError("");
  };

  const startEdit = (link) => { setEditingId(link.id); setEditTitle(link.title || ""); setEditUrl(link.url || ""); setError(""); };

  const saveEdit = (id) => {
    const clean = cleanUrl(editUrl);
    if (!clean) return setError("That is not a valid web address.");
    commit(links.map(l => l.id === id ? { ...l, title: editTitle.trim() || hostOf(clean), url: clean } : l));
    setEditingId(null); setError("");
  };

  const removeResource = (id) => {
    commit(links.filter(l => l.id !== id));
    if (editingId === id) setEditingId(null);
  };

  return <Modal title="Resources" subtitle={`${task.name}${dateLabel ? ` · ${dateLabel}` : ""}`} size="lg" onClose={onClose}>
    <div className="task-resources">
      {links.length === 0
        ? <div className="empty-state small res-empty">
            <div className="empty-icon"><Link2 size={22} /></div>
            <h3>No resources yet</h3>
            <p>Add a video, playlist or website link for this task below — it will show on this task every day, and on the Timetable &amp; resources page.</p>
          </div>
        : <ul className="res-list">
            {links.map(link => {
              const kind = resourceKind(link.url);
              if (editingId === link.id) return <li className="res-row res-row-editing" key={link.id}>
                <div className="res-edit-fields">
                  <label>Title<input value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="e.g. JavaScript playlist" /></label>
                  <label>Link<input value={editUrl} onChange={e => setEditUrl(e.target.value)} placeholder="https://…" inputMode="url" autoCapitalize="none" /></label>
                </div>
                <div className="res-row-actions">
                  <button type="button" className="icon-button res-save" aria-label="Save resource" title="Save" onClick={() => saveEdit(link.id)}><Check size={16} /></button>
                  <button type="button" className="icon-button" aria-label="Cancel editing" title="Cancel" onClick={() => setEditingId(null)}><X size={16} /></button>
                </div>
              </li>;
              return <li className="res-row" key={link.id}>
                <span className={`res-kind-icon kind-${kind.id}`}><ResourceKindIcon kind={kind.id} /></span>
                <span className="res-copy">
                  <a href={link.url} target="_blank" rel="noreferrer">{link.title || hostOf(link.url)} <ExternalLink size={12} /></a>
                  <small><span className={`res-kind-label kind-${kind.id}`}>{kind.label}</span> · {link.url}</small>
                </span>
                <span className="res-row-actions">
                  <button type="button" className="icon-button" aria-label={`Edit ${link.title || "resource"}`} title="Edit" onClick={() => startEdit(link)}><Pencil size={15} /></button>
                  <button type="button" className="icon-button danger" aria-label={`Delete ${link.title || "resource"}`} title="Delete" onClick={() => removeResource(link.id)}><Trash2 size={15} /></button>
                </span>
              </li>;
            })}
          </ul>}

      <form className="res-add" onSubmit={addResource}>
        <h3><Plus size={15} /> Add a resource</h3>
        <div className="res-add-fields">
          <label>Title<input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Closures video" /></label>
          <label>Link<input value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste a video, playlist or website link" inputMode="url" autoCapitalize="none" /></label>
          <Button type="submit"><Plus size={14} /> Add</Button>
        </div>
        {error && <div className="error-box" role="alert">{error}</div>}
      </form>

      <div className="form-actions"><Button variant="secondary" type="button" onClick={onClose}>Done</Button></div>
    </div>
  </Modal>;
}
