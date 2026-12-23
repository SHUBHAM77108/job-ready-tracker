import { useState } from "react";
import { AlignLeft, Check, ExternalLink, Globe, Image as ImageIcon, Link2, ListVideo, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import Modal from "./Modal";
import Button from "./Button";
import { SingleSelectMenu } from "./SelectMenu.jsx";
import { cleanUrl } from "../services/taskWork";
import { makeId } from "../utils/dates";

// Resources belong to the task name (see services/taskResources.jsx):
// callers pass the shared link list in task.work.links, and onSaveLinks
// saves it for that task on every day.
//
// A resource has a type the user picks: "link" (video / playlist / website),
// "text" (a plain note) or "image" (an image URL, shown as a picture).
// Older resources have no type and are treated as links; a link that points
// at an image file is shown as an image automatically.
export const resourceCount = (task) => task?.work?.links?.length || 0;

export const isImageUrl = (rawUrl) => {
  try {
    const url = new URL(rawUrl);
    return /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(url.pathname);
  } catch { return false; }
};

// The type a saved resource is shown as.
export const resourceType = (link) =>
  link?.kind === "text" ? "text" : link?.kind === "image" || isImageUrl(link?.url) ? "image" : "link";

// What kind of link is this? Shown as a small label next to each resource.
export function resourceKind(rawUrl, link) {
  const type = link ? resourceType(link) : null;
  if (type === "text") return { id: "text", label: "Text" };
  if (type === "image" || isImageUrl(rawUrl)) return { id: "image", label: "Image" };
  let url;
  try { url = new URL(rawUrl); } catch { return { id: "website", label: "Website" }; }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const isYouTube = host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be" || host === "music.youtube.com";
  if (isYouTube && (url.pathname.startsWith("/playlist") || url.searchParams.has("list"))) return { id: "playlist", label: "YouTube playlist" };
  if (isYouTube) return { id: "video", label: "YouTube video" };
  return { id: "website", label: "Website" };
}

export const ResourceKindIcon = ({ kind, size = 16 }) =>
  kind === "playlist" ? <ListVideo size={size} />
    : kind === "video" ? <Play size={size} />
      : kind === "image" ? <ImageIcon size={size} />
        : kind === "text" ? <AlignLeft size={size} />
          : <Globe size={size} />;

const hostOf = (rawUrl) => { try { return new URL(rawUrl).hostname.replace(/^www\./, ""); } catch { return rawUrl; } };

export const RESOURCE_TYPE_OPTIONS = [
  { value: "link", label: "Link", hint: "Video, playlist or website link" },
  { value: "text", label: "Text", hint: "A plain text note" },
  { value: "image", label: "Image", hint: "Image URL — the picture is shown" },
];

// Fields for one resource, switched by the type the user selected.
// value: { title, url, text } — onChange(patch)
export function ResourceFields({ type, value, onChange, autoFocus, titlePlaceholder }) {
  return <>
    <label>Title<input value={value.title} onChange={e => onChange({ title: e.target.value })} placeholder={titlePlaceholder || (type === "text" ? "e.g. Key points" : type === "image" ? "e.g. Diagram" : "e.g. Closures video")} autoFocus={autoFocus} /></label>
    {type === "text"
      ? <label>Text<textarea rows={4} value={value.text} onChange={e => onChange({ text: e.target.value })} placeholder="Write the note here…" /></label>
      : <label>{type === "image" ? "Image URL" : "Link"}<input value={value.url} onChange={e => onChange({ url: e.target.value })} placeholder={type === "image" ? "https://…/image.png" : "Paste a video, playlist or website link"} inputMode="url" autoCapitalize="none" /></label>}
    {type === "image" && cleanUrl(value.url) && <span className="res-image-preview"><img src={cleanUrl(value.url)} alt={value.title || "Resource image"} loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.display = "none"; }} onLoad={e => { e.currentTarget.style.display = ""; }} /></span>}
  </>;
}

// Build a saved resource from the form, or return { error }.
export function buildResource(type, value, id) {
  if (type === "text") {
    const text = (value.text || "").trim();
    if (!text) return { error: "Write some text first." };
    return { resource: { id, kind: "text", title: (value.title || "").trim() || text.split("\n")[0].slice(0, 60), text, url: "" } };
  }
  const clean = cleanUrl(value.url);
  if (!clean) return { error: type === "image" ? "Add a valid image address, like https://…/image.png" : "Add a valid web address, like https://youtube.com/… or https://developer.mozilla.org/…" };
  return { resource: { id, kind: type, title: (value.title || "").trim() || hostOf(clean), url: clean, text: "" } };
}

// Pop-up behind every task's Resources button: see, open, add, edit and
// delete the links / text notes / images saved for that task.
// Every change saves straight away through onSaveLinks(links).
// The same pop-up also serves "My work" (one day's own record of what was
// done): callers pass that day's items in task.work.links and override the
// wording. `extra` renders older per-day records under the list.
export default function TaskResourcesModal({ task, dateLabel, onSaveLinks, onClose,
  title = "Resources", emptyTitle = "No resources yet",
  emptyText = "Add a link, a text note or an image for this task below — it will show on this task every day, and on the Timetable & resources page.",
  addTitle = "Add a resource", itemLabel = "resource", titlePlaceholder, extra = null }) {
  const [links, setLinks] = useState(() => [...(task.work?.links || [])]);
  const [type, setType] = useState("link");
  const [draft, setDraft] = useState({ title: "", url: "", text: "" });
  const [editingId, setEditingId] = useState(null);
  const [editType, setEditType] = useState("link");
  const [editDraft, setEditDraft] = useState({ title: "", url: "", text: "" });
  const [error, setError] = useState("");

  const commit = (next) => { setLinks(next); onSaveLinks(next); };

  const addResource = (e) => {
    e.preventDefault();
    const { resource, error: problem } = buildResource(type, draft, makeId());
    if (problem) return setError(problem);
    commit([...links, resource]);
    setDraft({ title: "", url: "", text: "" }); setError("");
  };

  const startEdit = (link) => {
    setEditingId(link.id);
    setEditType(resourceType(link));
    setEditDraft({ title: link.title || "", url: link.url || "", text: link.text || "" });
    setError("");
  };

  const saveEdit = (id) => {
    const { resource, error: problem } = buildResource(editType, editDraft, id);
    if (problem) return setError(problem);
    commit(links.map(l => l.id === id ? resource : l));
    setEditingId(null); setError("");
  };

  const removeResource = (id) => {
    commit(links.filter(l => l.id !== id));
    if (editingId === id) setEditingId(null);
  };

  return <Modal title={title} subtitle={`${task.name}${dateLabel ? ` · ${dateLabel}` : ""}`} size="lg" onClose={onClose}>
    <div className="task-resources">
      {links.length === 0
        ? <div className="empty-state small res-empty">
            <div className="empty-icon"><Link2 size={22} /></div>
            <h3>{emptyTitle}</h3>
            <p>{emptyText}</p>
          </div>
        : <ul className="res-list">
            {links.map(link => {
              const kind = resourceKind(link.url, link);
              if (editingId === link.id) return <li className="res-row res-row-editing" key={link.id}>
                <div className="res-edit-fields">
                  <SingleSelectMenu label="Type" options={RESOURCE_TYPE_OPTIONS} value={editType} onChange={setEditType} />
                  <ResourceFields type={editType} value={editDraft} titlePlaceholder={titlePlaceholder} onChange={patch => setEditDraft(d => ({ ...d, ...patch }))} />
                </div>
                <div className="res-row-actions">
                  <button type="button" className="icon-button res-save" aria-label={`Save ${itemLabel}`} title="Save" onClick={() => saveEdit(link.id)}><Check size={16} /></button>
                  <button type="button" className="icon-button" aria-label="Cancel editing" title="Cancel" onClick={() => setEditingId(null)}><X size={16} /></button>
                </div>
              </li>;
              return <li className="res-row" key={link.id}>
                <span className={`res-kind-icon kind-${kind.id}`}><ResourceKindIcon kind={kind.id} /></span>
                <span className="res-copy">
                  {kind.id === "text"
                    ? <><strong className="res-text-title">{link.title || "Text note"}</strong><span className="res-text-body">{link.text}</span></>
                    : <a href={link.url} target="_blank" rel="noreferrer">{link.title || hostOf(link.url)} <ExternalLink size={12} /></a>}
                  <small><span className={`res-kind-label kind-${kind.id}`}>{kind.label}</span>{kind.id !== "text" && <> · {link.url}</>}</small>
                  {kind.id === "image" && <a className="res-image-preview" href={link.url} target="_blank" rel="noreferrer"><img src={link.url} alt={link.title || "Resource image"} loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.closest(".res-image-preview").style.display = "none"; }} /></a>}
                </span>
                <span className="res-row-actions">
                  <button type="button" className="icon-button" aria-label={`Edit ${link.title || itemLabel}`} title="Edit" onClick={() => startEdit(link)}><Pencil size={15} /></button>
                  <button type="button" className="icon-button danger" aria-label={`Delete ${link.title || itemLabel}`} title="Delete" onClick={() => removeResource(link.id)}><Trash2 size={15} /></button>
                </span>
              </li>;
            })}
          </ul>}

      <form className="res-add" onSubmit={addResource}>
        <h3><Plus size={15} /> {addTitle}</h3>
        <SingleSelectMenu label="Type" options={RESOURCE_TYPE_OPTIONS} value={type} onChange={setType} />
        <div className="res-add-fields">
          <ResourceFields type={type} value={draft} titlePlaceholder={titlePlaceholder} onChange={patch => setDraft(d => ({ ...d, ...patch }))} />
          <Button type="submit"><Plus size={14} /> Add</Button>
        </div>
        {error && <div className="error-box" role="alert">{error}</div>}
      </form>

      {extra}
      <div className="form-actions"><Button variant="secondary" type="button" onClick={onClose}>Done</Button></div>
    </div>
  </Modal>;
}
