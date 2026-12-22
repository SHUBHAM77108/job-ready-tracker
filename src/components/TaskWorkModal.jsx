import { useState } from "react";
import { ImagePlus, Link2, Plus, Save, Trash2 } from "lucide-react";
import Modal from "./Modal";
import Button from "./Button";
import { cleanUrl, emptyWork } from "../services/taskWork";
import { makeId } from "../utils/dates";

// Pop-up on every task: what you did, resources / websites you used and image links.
export default function TaskWorkModal({ task, dateLabel, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({ ...emptyWork(), ...(task.work || {}), links: [...(task.work?.links || [])], images: [...(task.work?.images || [])] }));
  const [error, setError] = useState("");
  const setLink = (id, patch) => setDraft(d => ({ ...d, links: d.links.map(l => l.id === id ? { ...l, ...patch } : l) }));
  const setImage = (id, patch) => setDraft(d => ({ ...d, images: d.images.map(l => l.id === id ? { ...l, ...patch } : l) }));

  const submit = e => {
    e.preventDefault();
    const links = [], images = [];
    for (const [i, l] of draft.links.entries()) {
      const kind = l.kind === "text" || l.kind === "image" ? l.kind : "link";
      if (kind === "text") {
        const text = (l.text || "").trim();
        if (!text && !l.title?.trim()) continue;
        if (!text) return setError(`Resource ${i + 1}: write some text (or remove the row).`);
        links.push({ id: l.id, kind, title: (l.title || "").trim() || text.split("\n")[0].slice(0, 60), text, url: "" });
        continue;
      }
      const url = cleanUrl(l.url);
      if (url === null) return setError(`Resource ${i + 1}: this is not a valid web address.`);
      if (!url && !l.title?.trim()) continue;
      if (!url) return setError(`Resource ${i + 1}: add its web address (or remove the row).`);
      links.push({ id: l.id, kind, title: (l.title || "").trim(), url, text: "" });
    }
    for (const [i, im] of draft.images.entries()) {
      const url = cleanUrl(im.url);
      if (url === null) return setError(`Image ${i + 1}: this is not a valid image address.`);
      if (!url) continue;
      images.push({ id: im.id, url, caption: (im.caption || "").trim() });
    }
    const note = (draft.note || "").trim();
    onSave(note || links.length || images.length ? { note, links, images, updatedAt: new Date().toISOString() } : null);
  };

  return <Modal title="Notes & resources" subtitle={`${task.name} · ${dateLabel}`} size="lg" onClose={onClose}>
    <form className="work-form" onSubmit={submit}>
      <label className="field-label">What did you do in this task?
        <textarea rows={5} value={draft.note || ""} onChange={e => setDraft({ ...draft, note: e.target.value })} placeholder="Write what you did, what you learned, blockers, next steps…" autoFocus />
      </label>

      <div className="work-section">
        <div className="work-section-head"><h3><Link2 size={15} /> Resources & websites</h3><span>Pick a type: a link, a text note, or an image URL</span></div>
        {draft.links.map((l, i) => {
          const kind = l.kind === "text" || l.kind === "image" ? l.kind : "link";
          const preview = kind === "image" ? cleanUrl(l.url) : null;
          return <div className="work-row work-resource-row" key={l.id}>
            <label>Type<select value={kind} onChange={e => setLink(l.id, { kind: e.target.value })} aria-label={`Resource ${i + 1} type`}><option value="link">Link</option><option value="text">Text</option><option value="image">Image</option></select></label>
            <label>Title<input value={l.title || ""} onChange={e => setLink(l.id, { title: e.target.value })} placeholder="e.g. MDN – Closures" /></label>
            {kind === "text"
              ? <label>Text<textarea rows={3} value={l.text || ""} onChange={e => setLink(l.id, { text: e.target.value })} placeholder="Write the note here…" /></label>
              : <label>{kind === "image" ? "Image URL" : "Web address"}<input value={l.url || ""} onChange={e => setLink(l.id, { url: e.target.value })} placeholder={kind === "image" ? "https://…/image.png" : "https://developer.mozilla.org/…"} inputMode="url" autoCapitalize="none" /></label>}
            {preview && <span className="res-image-preview work-resource-preview"><img src={preview} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.display = "none"; }} onLoad={e => { e.currentTarget.style.display = ""; }} /></span>}
            <button type="button" className="icon-button danger" aria-label={`Remove resource ${i + 1}`} onClick={() => setDraft(d => ({ ...d, links: d.links.filter(x => x.id !== l.id) }))}><Trash2 size={15} /></button>
          </div>;
        })}
        <Button variant="secondary" type="button" onClick={() => setDraft(d => ({ ...d, links: [...d.links, { id: makeId(), title: "", url: "" }] }))}><Plus size={14} /> Add resource</Button>
      </div>

      <div className="work-section">
        <div className="work-section-head"><h3><ImagePlus size={15} /> Images</h3><span>Paste an image link (ending in .png, .jpg …)</span></div>
        {draft.images.map((im, i) => {
          const preview = cleanUrl(im.url);
          return <div className="work-row work-image-row" key={im.id}>
            <span className="work-thumb">{preview ? <img src={preview} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.visibility = "hidden"; }} onLoad={e => { e.currentTarget.style.visibility = "visible"; }} /> : <ImagePlus size={18} />}</span>
            <label>Image address<input value={im.url || ""} onChange={e => setImage(im.id, { url: e.target.value })} placeholder="https://…/screenshot.png" inputMode="url" autoCapitalize="none" /></label>
            <label>Caption (optional)<input value={im.caption || ""} onChange={e => setImage(im.id, { caption: e.target.value })} placeholder="What does it show?" /></label>
            <button type="button" className="icon-button danger" aria-label={`Remove image ${i + 1}`} onClick={() => setDraft(d => ({ ...d, images: d.images.filter(x => x.id !== im.id) }))}><Trash2 size={15} /></button>
          </div>;
        })}
        <Button variant="secondary" type="button" onClick={() => setDraft(d => ({ ...d, images: [...d.images, { id: makeId(), url: "", caption: "" }] }))}><Plus size={14} /> Add image</Button>
      </div>

      {error && <div className="error-box" role="alert">{error}</div>}
      <div className="form-actions"><Button variant="secondary" type="button" onClick={onClose}>Cancel</Button><Button type="submit"><Save size={14} /> Save</Button></div>
    </form>
  </Modal>;
}
