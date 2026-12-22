import { useMemo, useState } from "react";
import { BookOpen, Plus, Trash2, Pencil, Upload, CheckCircle2, CalendarDays, Settings2, ChevronDown, ChevronUp, Search, X } from "lucide-react";
import ConnectTasksDropdown from "../components/ConnectTasksDropdown";
import PageHeader from "../components/PageHeader";
import Button from "../components/Button";
import ImportPreview from "../components/ImportPreview";
import Modal from "../components/Modal";
import SpreadTopicsDialog from "../components/SpreadTopicsDialog";
import { WEEKDAY_NAMES, isRoadmapSlot, isUnstarted, linkedTopicTask, removeTopicTasks, syncTopicTasks, toMin } from "../services/scheduling";
import { cleanSkipWeekdays, nextStudyDay, placeNewTopics, retargetTopicTasks } from "../services/schedulingFix.jsx";
import { dayDate, formatDate, makeId, roadmapDayForDate } from "../utils/dates";
import WhenPicker, { whenInfo } from "../components/WhenPicker";
import { parseScheduleFile } from "../services/importService";
import { cleanConnectedTasks, connectedNamesOf, taskNameOptions } from "../services/roadmapLinks.jsx";

export default function Roadmap({state,update,selectedDay,setSelectedDay,flash,navigate}) {
 const [spread,setSpread]=useState(false),[form,setForm]=useState(null),[repeat,setRepeat]=useState("once"),[formDate,setFormDate]=useState(""),[editingId,setEditingId]=useState(null),[preview,setPreview]=useState(null),[error,setError]=useState("");
 // One small dialog state for duration / new roadmap / delete-confirm (no browser prompt popups).
 const [dialog,setDialog]=useState(null);
 const [showSettings,setShowSettings]=useState(false);
 const [nameDraft,setNameDraft]=useState("");
 const [topicSearch,setTopicSearch]=useState("");
 const [previewNew,setPreviewNew]=useState(false);
 const roadmaps=state.roadmaps||[];
 const active=roadmaps.find(r=>r.id===state.activeRoadmapId)||roadmaps[0]||{id:"roadmap-default",name:"My learning roadmap",description:"",startDate:state.settings.startDate,durationDays:state.settings.durationDays,topics:state.roadmap||[]};
 const topics=active.topics||[]; const duration=Number(active.durationDays||state.settings.durationDays)||60;
 const skipWeekdays=cleanSkipWeekdays(active.skipWeekdays);
 const connectedNames=connectedNamesOf(active); // null = purana roadmap, Concept study se connected mana jayega
 const taskOptions=taskNameOptions(state);
 const connectedList=connectedNames===null?taskOptions.filter(n=>/^\s*concept study/i.test(n)||/roadmap\s*topic/i.test(n)):connectedNames;
 const startDate=state.settings.startDate;
 const persist=(s,nextTopics,extra={})=>{const nextRoadmaps=(s.roadmaps||[]).map(r=>r.id===active.id?{...r,...extra,topics:nextTopics}:r);return {...s,roadmaps:nextRoadmaps,activeRoadmapId:active.id,roadmap:nextTopics};};
 const clampDuration=v=>Math.max(1,Math.min(365,Math.round(Number(v))||60));
 const validDuration=v=>{const n=Number(v);return Number.isFinite(n)&&n>=1&&n<=365?Math.round(n):null;};
 const openDuration=()=>setDialog({type:"duration",days:String(duration),error:"",confirmShrink:false});
 const saveDuration=()=>{const nd=validDuration(dialog.days);if(!nd){setDialog({...dialog,error:"Enter a duration between 1 and 365 days, for example 60, 90 or 120."});return;}
  if(nd===duration){setDialog(null);return;}
  const affected=topics.filter(t=>Number(t.day)>nd).length;
  if(nd<duration&&affected>0&&!dialog.confirmShrink){setDialog({...dialog,confirmShrink:true,error:`Reducing the duration from ${duration} to ${nd} days will leave ${affected} topic${affected===1?"":"s"} outside the plan (with no date). Press the button again to confirm.`});return;}
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,durationDays:nd,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{durationDays:nd});});
  setDialog(null);flash(`Roadmap duration is now ${nd} days.`);};
 const toggleSkipDay=wd=>{const next=skipWeekdays.includes(wd)?skipWeekdays.filter(d=>d!==wd):[...skipWeekdays,wd];
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,skipWeekdays:next,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{skipWeekdays:next});});
  flash(next.length?`Weekly off: ${next.map(d=>WEEKDAY_NAMES[d]).join(", ")}. New imports and schedules will skip these days; existing dates stay the same.`:"Weekly off removed. Topics can now be placed on any day.");};
 const toggleConnected=name=>{const next=connectedList.includes(name)?connectedList.filter(n=>n!==name):[...connectedList,name];
  if(!next.length){flash("Select at least one task, otherwise the roadmap topic will not show in the Daily Tracker.");return;}
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,connectedTasks:next,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{connectedTasks:next});});
  flash(next.length?`This roadmap is now connected to: ${next.join(", ")}. Today's topic will show inside those tasks.`:"This roadmap is not connected to any task. The topic will not show in the Daily Tracker.");};
 const saveName=()=>{const name=nameDraft.trim();if(!name){flash("Roadmap name cannot be empty. Please enter a name.");return;}
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,name,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{name});});
  flash(`Roadmap name is now "${name}".`);};
 const begin=(topic=null,roadmapId=null)=>{setRepeat("once");const dur0=Number(active.durationDays||state.settings.durationDays)||60;setFormDate(dayDate(state.settings.startDate,Math.max(1,Math.min(dur0,Number(topic?.day)||roadmapDayForDate(state.settings.startDate)||1))));setEditingId(topic?.id||null);const link=topic?linkedTopicTask(state.days,topic.id)?.task:null;setForm(topic?{...topic,roadmapId:roadmapId||active.id,start:topic.start||link?.start||"",end:topic.end||link?.end||""}:{id:makeId(),title:"",description:"",phase:"My roadmap",day:1,completed:false,start:"",end:"",roadmapId:roadmapId||active.id});};
 const clearForm=()=>{setForm(null);setEditingId(null);};
 // adds new topics to the roadmap AND creates their Daily tasks (at the given time, in the "Concept study" slot, or in a free slot)
 const addWithTasks=(s,newItems,opts={})=>{const dur=opts.duration||duration;const base=opts.replace?[]:topics;const res=placeNewTopics({topics:newItems,days:s.days,duration:dur,roadmapId:active.id,startDate,connectedNames:opts.connectedTasks||connectedList,skipWeekdays:opts.skipWeekdays||skipWeekdays});const placed=newItems.map(t=>res.placedDay[t.id]?{...t,day:res.placedDay[t.id]}:t);const extra={...(opts.duration?{durationDays:dur}:{}),...(opts.connectedTasks?{connectedTasks:opts.connectedTasks}:{}),...(opts.name?{name:opts.name}:{}),...(opts.skipWeekdays?{skipWeekdays:opts.skipWeekdays}:{})};return {...persist(s,[...base,...placed],extra),days:res.days};};
 const taskNote=res=>[res.created?`${res.created} daily task${res.created===1?"":"s"} created`:"",res.viaSlot?`${res.viaSlot} shown in your "Concept study" slot`:"",res.skipped?`${res.skipped} did not fit`:""].filter(Boolean).join(" · ");
 const save=e=>{e.preventDefault();const title=form.title.trim();if(!title)return;const mode=editingId?"once":repeat;const info=whenInfo({startDate:state.settings.startDate,duration,mode,date:formDate});if(!info.valid){flash(`Pick a date between ${formatDate(info.planStart)} and ${formatDate(info.planEnd)}.`);return;}
  const start=form.start||"",end=form.end||"";if(start&&toMin(start)===null){flash("Enter a valid start time.");return;}if(end&&toMin(start)!==null&&toMin(end)!==null&&toMin(end)<=toMin(start)){flash("End time must be after the start time.");return;}
  const timing={start:toMin(start)!==null?start:"",end:toMin(start)!==null&&toMin(end)!==null?end:""};
  if(mode==="every"){const repeatId=makeId();const copies=Array.from({length:duration-info.day+1},(_,i)=>({...form,...timing,title,id:makeId(),repeatId,day:info.day+i,completed:false}));const preview=placeNewTopics({topics:copies,days:state.days,duration,roadmapId:active.id,skipWeekdays,startDate,connectedNames:connectedList});update(s=>addWithTasks(s,copies));clearForm();flash(`Topic added every day: ${copies.length} days.${taskNote(preview)?` ${taskNote(preview)}.`:""}`);return;}
  const item={...form,...timing,title,day:info.day};delete item.roadmapId;
  if(!editingId&&form.roadmapId&&form.roadmapId!==active.id){const target=roadmaps.find(r=>r.id===form.roadmapId);if(target){update(s=>({...s,roadmaps:(s.roadmaps||[]).map(r=>r.id===target.id?{...r,topics:[...(r.topics||[]),item]}:r),activeRoadmapId:target.id,roadmap:[...(target.topics||[]),item]}));clearForm();flash(`Topic "${title}" added to ${target.name}, showing on Day ${info.day}.`);return;}}
  if(!editingId){const preview=placeNewTopics({topics:[item],days:state.days,duration,roadmapId:active.id,skipWeekdays,startDate,connectedNames:connectedList});update(s=>addWithTasks(s,[item]));clearForm();flash(`Roadmap topic saved.${taskNote(preview)?` ${taskNote(preview)}.`:""}`);return;}
  // editing: keep the linked Daily task in step with the topic (title, notes, time, day) unless it was already started
  update(s=>{let days=s.days;const link=linkedTopicTask(days,item.id);
   if(link){const {day:from,task}=link;const started=!isUnstarted(task);const patched={...task,name:item.title,description:item.description||item.phase||"",...(item.start?{start:item.start,end:item.end||task.end}:{})};const toDay=!started&&from!==item.day?item.day:from;
    // If the new day already shows the topic in its "Concept study" slot, the separate task
    // would duplicate it — remove the task instead of moving it there.
    const slot=(days[toDay]?.tasks||[]).find(t=>t.id!==task.id&&(isRoadmapSlot(t)||connectedList.some(n=>n.trim().toLowerCase()===(t.name||"").trim().toLowerCase())));
    const dropTask=!started&&!!slot;
    days={...days,[from]:{...(days[from]||{}),tasks:(days[from]?.tasks||[]).filter(t=>t.id!==task.id||(toDay===from&&!dropTask)).map(t=>t.id===task.id?patched:t)}};
    if(toDay!==from&&!dropTask)days={...days,[toDay]:{...(days[toDay]||{}),tasks:[...(days[toDay]?.tasks||[]),patched]}};}
   else{const res=placeNewTopics({topics:[item],days,duration,roadmapId:active.id,skipWeekdays,startDate,connectedNames:connectedList});days=res.days;if(res.placedDay[item.id])item.day=res.placedDay[item.id];}
   return {...persist({...s,days},topics.map(t=>t.id===editingId?item:t)),days};});
  clearForm();flash("Roadmap topic saved.");};
 const remove=topic=>setDialog({type:"delete",topic});
 const confirmRemove=()=>{const topic=dialog.topic;update(s=>{const gone=removeTopicTasks(s.days,[topic.id]);return {...persist({...s,days:gone.days},topics.filter(t=>t.id!==topic.id)),days:gone.days,undoItem:{type:"roadmap",item:topic,roadmapId:active.id,tasks:gone.removed}};});setDialog(null);flash("Topic deleted. Press Undo if that was a mistake.");};
 const followPerDay=d=>d?.follow==="two"?2:d?.follow==="slots"?Math.max(1,cleanConnectedTasks(d.connected).length||1):d?.follow==="custom"?Math.max(1,Math.min(12,Number(d.perDay)||1)):1;
 const defaultTask=()=>{const c=taskOptions.find(n=>/^\s*concept study/i.test(n))||taskOptions[0];return c?[c]:[];};
 const createRoadmap=()=>setDialog({type:"new",name:`Roadmap ${roadmaps.length+1}`,days:String(clampDuration(state.settings.durationDays)),error:"",connected:defaultTask(),skip:[0],follow:"one",perDay:2});
 const saveNewRoadmap=()=>{const name=dialog.name.trim();const nd=validDuration(dialog.days);
  if(!name){setDialog({...dialog,error:"Enter a roadmap name."});return;}
  if(!nd){setDialog({...dialog,error:"Enter a duration between 1 and 365 days, for example 60, 90 or 120."});return;}
  if(!cleanConnectedTasks(dialog.connected).length){setDialog({...dialog,error:"Select at least one task — which daily task should this roadmap connect to? Without a task, today's topic will not show."});return;}
  const r={id:makeId(),name,description:"",startDate:state.settings.startDate,durationDays:nd,skipWeekdays:cleanSkipWeekdays(dialog.skip),connectedTasks:cleanConnectedTasks(dialog.connected),followMode:dialog.follow||"one",topicsPerDay:followPerDay(dialog),topics:[]};
  update(s=>({...s,roadmaps:[...(s.roadmaps||[]),r],activeRoadmapId:r.id,roadmap:[]}));setForm(null);setDialog(null);flash(`New roadmap created (${nd} days).`);};
 const selectRoadmap=id=>{const r=roadmaps.find(x=>x.id===id);if(!r)return;update(s=>({...s,activeRoadmapId:id,roadmap:r.topics||[]}));setForm(null);};
 const importRows=({rows,name,replace=false,skipDuplicates=true,connectedTasks,skipWeekdays:importSkip,followMode="file",topicsPerDay=1})=>{const makeNew=previewNew;setPreviewNew(false);const nextConnected=connectedTasks?cleanConnectedTasks(connectedTasks):connectedList;
  const useSkip=importSkip?cleanSkipWeekdays(importSkip):skipWeekdays;
  const existing=new Set(topics.map(t=>t.title.trim().toLowerCase()));
  let usable=rows.filter(r=>r.title?.trim());
  const dupCount=replace?0:usable.filter(r=>existing.has(r.title.trim().toLowerCase())).length;
  if(skipDuplicates&&!replace)usable=usable.filter(r=>!existing.has(r.title.trim().toLowerCase()));
  if(!usable.length){setPreview(null);setError(dupCount?"All topics are already in the roadmap, so nothing was imported. Turn off 'Skip duplicates' in the preview and try again if you want duplicates.":"Selected rows need a Topic or Task column.");return;}
  // Place topics in file order, keeping weekly off days free: each topic goes to its Day or the
  // next study day after the previous topic, so nothing lands on a Sunday-off day or doubles up.
  let assigned;
  if(followMode&&followMode!=="file"){const per=Math.max(1,Math.min(12,Number(topicsPerDay)||1));let cursor=nextStudyDay(startDate,makeNew||replace?1:Math.max(1,...topics.map(t=>Number(t.day)||0))+ (topics.length?1:0),useSkip);let used=0;assigned=usable.map(()=>{const d=cursor;used++;if(used>=per){used=0;cursor=nextStudyDay(startDate,cursor+1,useSkip);}return d;});}
  else{let prevDay=0;assigned=usable.map(r=>{let d=Number(r.day)>=1?Number(r.day):prevDay+1;if(useSkip.length)d=nextStudyDay(startDate,Math.max(d,prevDay+1),useSkip);prevDay=Math.max(prevDay,d);return d;});}
  const dur=Math.max(duration,clampDuration(Math.max(0,...assigned)));
  const items=usable.map((r,i)=>({id:makeId(),title:r.title.trim(),description:r.description||"",phase:r.day?`Day ${r.day}`:name,day:Math.min(dur,assigned[i]),completed:false,start:toMin(r.start)!==null?r.start:"",end:toMin(r.start)!==null&&toMin(r.end)!==null?r.end:""}));
  if(makeNew){const r={id:makeId(),name:name?.trim()||"New roadmap",description:"",startDate,durationDays:dur,skipWeekdays:useSkip,connectedTasks:nextConnected,followMode,topicsPerDay:Math.max(1,Number(topicsPerDay)||1),topics:items};
   const previewNewRes=placeNewTopics({topics:items,days:state.days,duration:dur,roadmapId:r.id,skipWeekdays:useSkip,startDate,connectedNames:nextConnected});
   const placedItems=items.map(t=>previewNewRes.placedDay[t.id]?{...t,day:previewNewRes.placedDay[t.id]}:t);
   update(s=>({...s,roadmaps:[...(s.roadmaps||[]),{...r,topics:placedItems}],activeRoadmapId:r.id,roadmap:placedItems,days:previewNewRes.days}));
   setPreview(null);setError("");flash(`New roadmap "${r.name}" created with ${items.length} topics.${taskNote(previewNewRes)?` ${taskNote(previewNewRes)}.`:""}`);return;}
  const preview=placeNewTopics({topics:items,days:state.days,duration:dur,roadmapId:active.id,skipWeekdays:useSkip,startDate,connectedNames:nextConnected});
  update(s=>{const base=replace?{...s,days:removeTopicTasks(s.days,topics.map(t=>t.id)).days}:s;return addWithTasks(base,items,{duration:dur,replace,connectedTasks:nextConnected,name:name?.trim()||undefined,skipWeekdays:useSkip});});
  setPreview(null);setError("");
  flash(`${items.length} roadmap topics imported${replace?" (previous topics replaced)":""}${skipDuplicates&&dupCount?` · ${dupCount} duplicates skipped`:""}${dur>duration?` · duration is now ${dur} days`:""}.${taskNote(preview)?` ${taskNote(preview)}.`:""}`);};
 const readFile=async(file,asNew=false)=>{try{setError("");setPreviewNew(asNew);setPreview(await parseScheduleFile(file));setDialog(null);}catch(e){setError(e.message||"Could not read the file. Please choose a CSV or Excel file.");}};
 const toggleTopic=topic=>update(s=>{const base=persist(s,topics.map(t=>t.id===topic.id?{...t,completed:!t.completed,completedAt:!t.completed?new Date().toISOString():null}:t));return {...base,days:syncTopicTasks(base.days,topic.id,!topic.completed)};});
 const applySpread=plan=>{update(s=>({...persist({...s,days:retargetTopicTasks(s.days,plan.assign,connectedList)},topics.map(t=>plan.assign[t.id]?{...t,day:plan.assign[t.id]}:t)),days:retargetTopicTasks(s.days,plan.assign,connectedList),undoItem:{type:"roadmapDays",roadmapId:active.id,prev:plan.prev}}));setSpread(false);flash(`${plan.count} topic${plan.count===1?"":"s"} spread over Day ${Math.min(...Object.values(plan.assign))}–${plan.lastDay}. Not right? Press Undo.`);};
 const complete=topics.filter(t=>t.completed).length;
 const todayDay=roadmapDayForDate(startDate);
 const sortedTopics=[...topics].filter(t=>Number(t.day)>=1).sort((a,b)=>Number(a.day)-Number(b.day));
 const todayTopic=sortedTopics.find(t=>Number(t.day)===todayDay);
 const nextTopic=sortedTopics.find(t=>Number(t.day)>todayDay&&!t.completed);
 const daysLeft=Math.max(0,duration-Math.max(1,todayDay)+1);
 const grouped=useMemo(()=>{const byDay=Array.from({length:duration},(_,i)=>({day:i+1,topics:topics.filter(t=>Number(t.day)===i+1)})).filter(d=>d.topics.length);const loose=topics.filter(t=>!(Number(t.day)>=1)||Number(t.day)>duration);return loose.length?[{day:0,topics:loose},...byDay]:byDay;},[topics,duration]);
 return <><PageHeader eyebrow="YOUR PERSONAL LEARNING PLAN" title="Learning roadmap" description="Create multiple roadmaps, organise topics by day and track topic completion."/>
 <section className="panel roadmap-tools"><div className="tool-copy"><span className="resource-icon"><BookOpen size={21}/></span><div><h2>Your roadmaps</h2><p>{roadmaps.length} personal roadmap{roadmaps.length===1?"":"s"} · {topics.length} topics in selected plan</p></div></div>
 {roadmaps.length>1&&<div className="roadmap-switcher" role="group" aria-label="Choose roadmap">{roadmaps.map(r=><span key={r.id} className="roadmap-switch-item"><button type="button" className={`roadmap-switch-chip ${r.id===active.id?"selected":""}`} onClick={()=>selectRoadmap(r.id)} aria-pressed={r.id===active.id}><BookOpen size={14}/> {r.name} <small>{(r.topics||[]).length} topics · {r.durationDays||duration} days</small></button><button type="button" className="icon-button roadmap-add-topic" title={`Add topic to ${r.name}`} aria-label={`Add topic to ${r.name}`} onClick={()=>{selectRoadmap(r.id);begin(null,r.id);}}><Plus size={15}/></button></span>)}</div>}
 <div className="tool-actions roadmap-actions">
  <Button onClick={createRoadmap}><Plus size={15}/> New roadmap</Button>
 </div>
 <p className="field-hint roadmap-tools-hint">Create a roadmap with a name, connected task(s) and a follow style — or upload a CSV/Excel file inside New roadmap. Use Add topic on a roadmap to add a topic to that roadmap.</p>
 </section>
 <section className="panel"><div className="panel-heading"><div><h2>{active.name}</h2><p>{complete} of {topics.length} topics completed · {Math.round(complete/Math.max(1,topics.length)*100)}% progress · {duration} days</p></div><span className="status-pill progress">{Math.round(complete/Math.max(1,topics.length)*100)}%</span><Button variant="secondary" onClick={()=>begin(null,active.id)} aria-label={`Add topic to ${active.name}`}><Plus size={15}/> Add topic</Button><Button variant="secondary" onClick={()=>{setShowSettings(v=>!v);setNameDraft(active.name||"");}} aria-expanded={showSettings} aria-label="Open or close roadmap settings"><Settings2 size={15}/> Roadmap settings {showSettings?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</Button></div><div className="progress-track"><div className="progress-fill" style={{width:`${Math.round(complete/Math.max(1,topics.length)*100)}%`}}/></div>
 <div className="roadmap-summary" aria-label="Roadmap summary">
  <span><strong>Today's topic:</strong> {todayTopic?todayTopic.title:(todayDay>duration?"Plan finished":"No topic today (it may be an off day)")}</span>
  <span><strong>Next topic:</strong> {nextTopic?`${nextTopic.title} · ${formatDate(dayDate(startDate,Number(nextTopic.day)))}`:"—"}</span>
  <span><strong>Days left:</strong> {daysLeft} of {duration}</span>
  <span><strong>Connected task:</strong> {connectedList.length?connectedList.join(", "):"none"}</span>
  <span><strong>Weekly off:</strong> {skipWeekdays.length?skipWeekdays.map(d=>WEEKDAY_NAMES[d]).join(", "):"no days off"}</span>
 </div>
 {showSettings&&<div className="roadmap-settings">
  <div className="roadmap-name-edit"><label className="field-label">Roadmap name<input value={nameDraft} onChange={e=>setNameDraft(e.target.value)} placeholder="e.g. JavaScript Roadmap" aria-label="Roadmap name"/></label><Button variant="secondary" onClick={saveName}>Save name</Button>
  <Button variant="secondary" onClick={openDuration} aria-label="Edit roadmap duration in days">Edit duration ({duration} days)</Button></div>
 <div className="skip-days"><span className="when-label" id="skip-days-label">Weekly off (no new topics on these days)</span>
  <div className="skip-days-row" role="group" aria-labelledby="skip-days-label">{[1,2,3,4,5,6,0].map(wd=><label key={wd} className={`skip-day-chip ${skipWeekdays.includes(wd)?"selected":""}`}><input type="checkbox" checked={skipWeekdays.includes(wd)} onChange={()=>toggleSkipDay(wd)} aria-label={`Keep ${WEEKDAY_NAMES[wd]} off`}/>{WEEKDAY_NAMES[wd]}</label>)}</div>
  <small className="field-hint">This applies to future imports and schedules only. Existing topic dates will not change.</small>
 </div>
 <div className="skip-days connect-tasks">
  <ConnectTasksDropdown options={taskOptions} selected={connectedList} onToggle={toggleConnected} label="Connect to task(s)" />
  <small className="field-hint">Today's topic shows inside each connected task. Connect one roadmap to 2–3 tasks and later slots show the next topics. For other work (English speaking, aptitude, Interior design), create a separate roadmap and connect it to that task.</small>
 </div>
 <div className="skip-days"><span className="when-label">How to follow</span>
  <div className="skip-days-row" role="group" aria-label="How to follow">{[["one","1 topic per day"],["two","2 topics per day"],["slots","Different times (slots)"],["custom","Custom"]].map(([v,label])=><label key={v} className={`skip-day-chip ${(active.followMode||"one")===v?"selected":""}`}><input type="radio" name="follow-mode" checked={(active.followMode||"one")===v} onChange={()=>update(s=>persist(s,topics,{followMode:v,topicsPerDay:v==="two"?2:v==="slots"?Math.max(1,connectedList.length):v==="custom"?(active.topicsPerDay||2):1}))}/>{label}</label>)}</div>
  <small className="field-hint">Current: {active.followMode==="two"?"2 topics per day":active.followMode==="slots"?`different slots (${connectedList.length} tasks)` :active.followMode==="custom"?`custom, ${active.topicsPerDay||1} topics per day`:"1 topic per day"}. This applies to new imports and schedules; existing dates will not change.</small>
 </div></div>}</section>
 {error&&<div className="error-box">{error}</div>}{form&&<Modal title={editingId?"Edit topic":"Add topic"} subtitle="Topic completion is separate from Daily Tracker task completion." onClose={()=>{setForm(null);setEditingId(null);}}><form className="project-form" onSubmit={save}>{!editingId&&roadmaps.length>1&&<label>Add to which roadmap?<select value={form.roadmapId||active.id} onChange={e=>setForm({...form,roadmapId:e.target.value})} aria-label="Choose roadmap">{roadmaps.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}<label>Topic title *<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. React useEffect"/></label><label>Description / learning outcome<textarea value={form.description||""} onChange={e=>setForm({...form,description:e.target.value})}/></label><label>Phase / category<input value={form.phase||""} onChange={e=>setForm({...form,phase:e.target.value})}/></label><WhenPicker label="When to learn it" mode={editingId?"once":repeat} onMode={setRepeat} date={formDate} onDate={setFormDate} startDate={state.settings.startDate} duration={duration} allowEvery={!editingId}/><div className="topic-time"><span className="when-label">Time (optional)</span><div className="topic-time-row"><label>Start<input type="time" value={form.start||""} onChange={e=>setForm({...form,start:e.target.value})}/></label><label>End<input type="time" value={form.end||""} onChange={e=>setForm({...form,end:e.target.value})}/></label></div><small className="field-hint">{form.start?"A Daily task is created at this time on that day.":"No time: it shows inside your connected task, or gets a free time slot automatically."}</small></div><div className="form-actions"><Button variant="secondary" onClick={()=>{setForm(null);setEditingId(null);}}>Cancel</Button><Button type="submit">Save topic</Button></div></form></Modal>}
 {preview&&<ImportPreview preview={preview} onCancel={()=>{setPreview(null);setPreviewNew(false);}} onImport={importRows} mode="roadmap" existingTitles={previewNew?[]:topics.map(t=>t.title)} taskOptions={taskOptions} initialConnected={previewNew?[]:connectedList} initialSkipWeekdays={skipWeekdays.length?skipWeekdays:[0]} asNew={previewNew}/> }
 {grouped.length?<section className="panel"><div className="panel-heading"><div><h2>Topics by day</h2><p>Tick each topic when you have learned it. Progress saves to this roadmap.</p></div></div>
 <div className="topic-tools"><label className="topic-search"><Search size={16} className="topic-search-icon"/><span className="sr-only">Search topics</span><input type="search" value={topicSearch} onChange={e=>setTopicSearch(e.target.value)} placeholder="Search topics…" aria-label="Search topics"/>{topicSearch&&<button type="button" className="topic-search-clear" aria-label="Clear search" onClick={()=>setTopicSearch("")}><X size={15}/></button>}</label>
 <Button variant="secondary" onClick={()=>{setTopicSearch("");window.setTimeout(()=>document.getElementById(`roadmap-day-${grouped.find(g=>g.day>=todayDay)?.day||grouped[grouped.length-1]?.day}`)?.scrollIntoView({behavior:"smooth",block:"start"}),50);}}>Go to today</Button>
 {topicSearch&&<span className="muted-text">{grouped.flatMap(g=>g.topics).filter(t=>t.title.toLowerCase().includes(topicSearch.trim().toLowerCase())).length} topics found</span>}</div>{grouped.map(group=>{const shown=topicSearch.trim()?group.topics.filter(t=>t.title.toLowerCase().includes(topicSearch.trim().toLowerCase())):group.topics;if(!shown.length)return null;return <div className={`roadmap-day-group${group.day===todayDay?" is-today":""}`} id={`roadmap-day-${group.day}`} key={group.day}><div className="summary-pair"><strong><CalendarDays size={14} style={{display:"inline",verticalAlign:"middle"}}/> {group.day?`${formatDate(dayDate(state.settings.startDate,group.day))} · Day ${group.day}`:"Not on a date yet"}{group.day===todayDay&&<span className="today-pill">Today</span>}</strong>{group.day?<button className="link-button" onClick={()=>{setSelectedDay(group.day);navigate?.("/daily");}}>Open tracker →</button>:<span className="group-actions"><button className="link-button" onClick={()=>setSpread(true)}>Give them days →</button></span>}</div><div className="roadmap-list">{shown.map(topic=><div className={`roadmap-item${topic.completed?" is-done":""}${group.day===todayDay?" is-today":""}`} key={topic.id}><label className="roadmap-topic-main"><input type="checkbox" checked={!!topic.completed} onChange={()=>toggleTopic(topic)} aria-label={`Mark "${topic.title}" as ${topic.completed?"not completed":"completed"}`}/><span className="topic-number">{topic.completed?<CheckCircle2 size={15}/>:topics.indexOf(topic)+1}</span><span><strong>{topic.title}</strong><small>{topic.description||topic.phase||"Personal topic"}</small></span></label><button className="icon-button" title="Edit topic" aria-label={`Edit topic ${topic.title}`} onClick={()=>begin(topic)}><Pencil size={15}/></button><button className="icon-button danger" title="Delete topic" aria-label={`Delete topic ${topic.title}`} onClick={()=>remove(topic)}><Trash2 size={15}/></button></div>)}</div></div>;})}</section>:<div className="empty-state panel"><div className="empty-icon"><BookOpen size={25}/></div><h3>Your roadmap starts here</h3><p>Create a roadmap and add topics, or upload a CSV/Excel file from New roadmap.</p><div className="empty-actions"><Button onClick={()=>begin()}><Plus size={15}/> Add first topic</Button></div></div>}
 {dialog&&(dialog.type==="duration"||dialog.type==="new")&&<Modal title={dialog.type==="duration"?"Change roadmap duration":"Create a new roadmap"} subtitle={dialog.type==="duration"?`Current duration is ${duration} days. Topics can be placed up to Day ${duration}.`:"Set a name and duration — you can change them any time later."} onClose={()=>setDialog(null)} size="sm">
  <form className="project-form" onSubmit={e=>{e.preventDefault();dialog.type==="duration"?saveDuration():saveNewRoadmap();}}>
   {dialog.type!=="duration"&&<label>Roadmap name *<input required autoFocus value={dialog.name} onChange={e=>setDialog({...dialog,name:e.target.value,error:""})} placeholder="e.g. Learn React" aria-label="Roadmap name"/></label>}
   {dialog.type!=="duration"&&taskOptions.length>0&&<div className="connect-tasks">
    <ConnectTasksDropdown options={taskOptions} selected={dialog.connected||[]} onToggle={name=>setDialog({...dialog,connected:(dialog.connected||[]).includes(name)?dialog.connected.filter(n=>n!==name):[...(dialog.connected||[]),name],error:""})} label="Connect to task(s)" />
    <small className="field-hint">Select at least one task. You can select multiple tasks, and change this later in Roadmap settings.</small></div>}
   {dialog.type!=="duration"&&<div className="connect-tasks"><span className="when-label">Weekly off — which days should have no topics?</span>
    <div className="skip-days-row" role="group" aria-label="Weekly off days">{[1,2,3,4,5,6,0].map(wd=><label key={wd} className={`skip-day-chip ${(dialog.skip||[]).includes(wd)?"selected":""}`}><input type="checkbox" checked={(dialog.skip||[]).includes(wd)} onChange={()=>setDialog({...dialog,skip:(dialog.skip||[]).includes(wd)?dialog.skip.filter(d=>d!==wd):[...(dialog.skip||[]),wd]})} aria-label={`Keep ${WEEKDAY_NAMES[wd]} off`}/>{WEEKDAY_NAMES[wd]}</label>)}</div>
    <small className="field-hint">Sunday is selected by default. Select another day if you want a different day off, or clear Sunday.</small></div>}
   {dialog.type!=="duration"&&<div className="connect-tasks"><span className="when-label">How do you want to follow it?</span>
    <div className="follow-presets" role="radiogroup" aria-label="How to follow">
     {[["one","1 topic per day","One topic a day, steady pace"],["two","2 topics per day","Two topics a day, faster pace"],["slots","Different times","Next topic in each connected task/slot"],["custom","Custom","Choose topics per day yourself"]].map(([v,label,hint])=><label key={v} className={`follow-preset ${(dialog.follow||"one")===v?"selected":""}`}><input type="radio" name="dialog-follow" checked={(dialog.follow||"one")===v} onChange={()=>setDialog({...dialog,follow:v})}/><span><strong>{label}</strong><small>{hint}</small></span></label>)}
    </div>
    {dialog.follow==="custom"&&<label>Topics per day?<input type="number" min="1" max="12" value={dialog.perDay||2} onChange={e=>setDialog({...dialog,perDay:e.target.value})} aria-label="Topics per day"/></label>}
    {dialog.follow==="slots"&&<small className="field-hint">The more tasks you select above, the more topics advance each day — the next topic in each slot.</small>}
   </div>}
   {dialog.type==="new"&&<div className="connect-tasks"><span className="when-label">Or create from a file</span>
    <label className="button secondary file-button"><Upload size={15}/> Upload CSV / Excel file<input type="file" accept=".csv,.txt,.xlsx,.xls" aria-label="Choose a roadmap CSV or Excel file" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)readFile(f,true);}}/></label>
    <small className="field-hint">All topics will show in a preview after upload. There you can set the name, task, weekly off and follow style, and remove any topic you do not want.</small></div>}
   <label>Duration (days) *<input required autoFocus={dialog.type==="duration"} type="number" min="1" max="365" inputMode="numeric" value={dialog.days} onChange={e=>setDialog({...dialog,days:e.target.value,error:"",confirmShrink:false})} aria-label="Duration in days, 1 to 365"/><small className="field-hint">1 to 365 days. For example 60, 90, 107 or 120.</small></label>
   {dialog.error&&<div className="error-box" role="alert">{dialog.error}</div>}
   <div className="form-actions stack-mobile"><Button variant="secondary" onClick={()=>setDialog(null)}>Cancel</Button><Button type="submit">{dialog.confirmShrink?"Yes, reduce duration":dialog.type==="duration"?"Save duration":"Create roadmap"}</Button></div>
  </form></Modal>}
 {dialog?.type==="delete"&&<Modal title="Delete this topic?" subtitle={dialog.topic.title} onClose={()=>setDialog(null)} size="sm">
  <p>The topic will be removed from the roadmap, along with its daily task if it has not started. Press <b>Undo</b> right after if that was a mistake.</p>
  <div className="form-actions stack-mobile"><Button variant="secondary" onClick={()=>setDialog(null)}>Cancel</Button><Button onClick={confirmRemove}><Trash2 size={15}/> Yes, delete</Button></div></Modal>}
 {spread&&<SpreadTopicsDialog topics={topics} duration={duration} startDate={state.settings.startDate} skipWeekdays={skipWeekdays} onCancel={()=>setSpread(false)} onApply={applySpread}/>}
</>;
}
