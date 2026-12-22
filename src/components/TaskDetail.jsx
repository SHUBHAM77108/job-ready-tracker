import { ExternalLink, ImageIcon, Link2, NotebookPen, Paperclip, Pencil, X } from "lucide-react";
import Button from "./Button";
import { priorityOf, timeLabel } from "../services/scheduling";
import { hasWork } from "../services/taskWork";

export const realLogs = (task) => (task?.workLogs || []).filter(l => l.note?.trim() || l.url?.trim() || Number(l.minutes) > 0);
const when = iso => { if (!iso) return ""; const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-IN", {day:"numeric", month:"short", hour:"numeric", minute:"2-digit"}); };

// Read-only view of a task: details + every work log that was saved for it.
export default function TaskDetail({task,state,dateLabel,onClose,onEdit,onWork}) {
  const logs = realLogs(task);
  // Roadmap tasks: show where the topic comes from.
  let topic = null, roadmapName = "";
  if (task.topicId && state) {
    for (const r of state.roadmaps || []) { const t = (r.topics || []).find(x => x.id === task.topicId); if (t) { topic = t; roadmapName = r.name; break; } }
  }
  const timetable = task.scheduleId && state ? (state.schedules || []).find(x => x.id === task.scheduleId) : null;
  const minutes = logs.reduce((n,l)=>n+(Number(l.minutes)||0),0);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section className="panel form-panel task-modal task-detail" role="dialog" aria-modal="true" aria-label={`${task.name} details`}>
      <div className="panel-heading"><div><h2>{task.name}</h2><p>{dateLabel} · {timeLabel(task)}</p></div><button className="icon-button" aria-label="Close" onClick={onClose}><X size={18}/></button></div>
      <div className="detail-badges"><span className={`status-pill st-${task.status||"upcoming"} ${task.status==="completed"?"success":task.status==="progress"?"progress":"muted"}`}>{task.status||"upcoming"}</span>{task.required===false&&<span className="status-pill">Optional</span>}{priorityOf(task)==="high"&&<span className="status-pill st-pending">Priority</span>}{priorityOf(task)==="low"&&<span className="status-pill">Low priority</span>}{task.topicId&&<span className="status-pill st-ready">Roadmap topic</span>}{task.scheduleId&&<span className="status-pill">{timetable?.kind==="recurring"?"Recurring rule":"Timetable"}</span>}</div>
      {(topic||timetable)&&<dl className="detail-facts">{topic&&<><dt>Roadmap</dt><dd>{roadmapName}</dd>{topic.phase&&<><dt>Phase</dt><dd>{topic.phase}</dd></>}<dt>Topic</dt><dd>{topic.completed?"Learned":"Not learned yet"}</dd></>}{timetable&&<><dt>From</dt><dd>{timetable.name}</dd></>}</dl>}
      {task.description&&<p className="detail-desc">{task.description}</p>}
      {(task.url||task.attachmentName)&&<div className="detail-links">{task.url&&<a href={task.url} target="_blank" rel="noreferrer"><ExternalLink size={14}/> {task.url}</a>}{task.attachmentName&&<span><Paperclip size={14}/> {task.attachmentName}</span>}</div>}
      {hasWork(task)&&<div className="detail-work">
        <div className="detail-logs-head"><h3><Paperclip size={16}/> Notes & resources</h3></div>
        {task.work.note&&<p className="detail-work-note">{task.work.note}</p>}
        {task.work.links?.length>0&&<ul className="detail-work-links">{task.work.links.map(l=><li key={l.id}><a href={l.url} target="_blank" rel="noreferrer"><Link2 size={13}/> <span>{l.title||l.url}</span><ExternalLink size={12}/></a>{l.title&&<small>{l.url}</small>}</li>)}</ul>}
        {task.work.images?.length>0&&<div className="detail-work-images">{task.work.images.map(im=><figure key={im.id}><a href={im.url} target="_blank" rel="noreferrer" title="Open image"><img src={im.url} alt={im.caption||"Task image"} loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.parentElement.classList.add("is-broken");e.currentTarget.style.display="none";}}/><span className="img-fallback"><ImageIcon size={18}/> Open image</span></a>{im.caption&&<figcaption>{im.caption}</figcaption>}</figure>)}</div>}
      </div>}
      {logs.length>0&&<div className="detail-logs-head"><h3><NotebookPen size={16}/> Work log</h3><span className="muted-text">{`${logs.length} entr${logs.length===1?"y":"ies"}${minutes?` · ${minutes} min total`:""}`}</span></div>}
      {logs.length>0&&<ol className="log-list">{logs.map((log,i)=><li key={log.id||i}>
        <div className="log-meta"><strong>Log {i+1}</strong>{log.createdAt&&<span>{when(log.createdAt)}</span>}{Number(log.minutes)>0&&<span className="log-minutes">{log.minutes} min</span>}</div>
        {log.note&&<p>{log.note}</p>}
        {log.url&&<a href={log.url} target="_blank" rel="noreferrer"><ExternalLink size={13}/> {log.url}</a>}
      </li>)}</ol>}
      {!hasWork(task)&&!logs.length&&<div className="empty-state small"><p>Nothing added yet. Use “Notes & resources” to write what you did and add links or images.</p></div>}
      <div className="form-actions"><Button variant="secondary" onClick={onClose}>Close</Button><Button variant="secondary" onClick={onEdit}><Pencil size={14}/> Edit</Button><Button onClick={onWork}><Paperclip size={14}/> Notes & resources</Button></div>
    </section>
  </div>;
}
