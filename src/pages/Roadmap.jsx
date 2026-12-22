import { useMemo, useState } from "react";
import { BookOpen, Plus, Trash2, Pencil, Upload, CheckCircle2, CalendarDays, Settings2, ChevronDown, ChevronUp } from "lucide-react";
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
 const saveDuration=()=>{const nd=validDuration(dialog.days);if(!nd){setDialog({...dialog,error:"Duration 1 se 365 din ke beech likho, jaise 60, 90 ya 120."});return;}
  if(nd===duration){setDialog(null);return;}
  const affected=topics.filter(t=>Number(t.day)>nd).length;
  if(nd<duration&&affected>0&&!dialog.confirmShrink){setDialog({...dialog,confirmShrink:true,error:`Duration ${duration} se ${nd} din karne par ${affected} topic${affected===1?"":"s"} plan ke bahar ho jayenge (unke paas date nahi rahegi). Pakka karna hai to dobara button dabao.`});return;}
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,durationDays:nd,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{durationDays:nd});});
  setDialog(null);flash(`Roadmap duration ab ${nd} din hai.`);};
 const toggleSkipDay=wd=>{const next=skipWeekdays.includes(wd)?skipWeekdays.filter(d=>d!==wd):[...skipWeekdays,wd];
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,skipWeekdays:next,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{skipWeekdays:next});});
  flash(next.length?`Weekly off: ${next.map(d=>WEEKDAY_NAMES[d]).join(", ")}. Naye import/schedule in dinon ko skip karenge; purani dates waisi hi rahengi.`:"Weekly off hata diya. Ab har din topic lag sakta hai.");};
 const toggleConnected=name=>{const next=connectedList.includes(name)?connectedList.filter(n=>n!==name):[...connectedList,name];
  if(!next.length){flash("Kam se kam ek task select karna zaroori hai, warna roadmap ka topic Daily tracker mein nahi dikhega.");return;}
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,connectedTasks:next,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{connectedTasks:next});});
  flash(next.length?`Ye roadmap ab in tasks se connected hai: ${next.join(", ")}. Un tasks ke neeche roz aaj ka topic dikhega.`:"Roadmap kisi task se connected nahi hai. Daily tracker mein topic nahi dikhega.");};
 const saveName=()=>{const name=nameDraft.trim();if(!name){flash("Roadmap ka naam khaali nahi ho sakta. Koi naam likho.");return;}
  update(s=>{if(!(s.roadmaps||[]).some(r=>r.id===active.id))return {...s,roadmaps:[...(s.roadmaps||[]),{...active,name,topics}],activeRoadmapId:active.id,roadmap:topics};return persist(s,topics,{name});});
  flash(`Roadmap ka naam ab "${name}" hai.`);};
 const begin=(topic=null)=>{setRepeat("once");const dur0=Number(active.durationDays||state.settings.durationDays)||60;setFormDate(dayDate(state.settings.startDate,Math.max(1,Math.min(dur0,Number(topic?.day)||roadmapDayForDate(state.settings.startDate)||1))));setEditingId(topic?.id||null);const link=topic?linkedTopicTask(state.days,topic.id)?.task:null;setForm(topic?{...topic,roadmapId:active.id,start:topic.start||link?.start||"",end:topic.end||link?.end||""}:{id:makeId(),title:"",description:"",phase:"My roadmap",day:1,completed:false,start:"",end:"",roadmapId:active.id});};
 const clearForm=()=>{setForm(null);setEditingId(null);};
 // adds new topics to the roadmap AND creates their Daily tasks (at the given time, in the "Concept study" slot, or in a free slot)
 const addWithTasks=(s,newItems,opts={})=>{const dur=opts.duration||duration;const base=opts.replace?[]:topics;const res=placeNewTopics({topics:newItems,days:s.days,duration:dur,roadmapId:active.id,startDate,connectedNames:opts.connectedTasks||connectedList,skipWeekdays:opts.skipWeekdays||skipWeekdays});const placed=newItems.map(t=>res.placedDay[t.id]?{...t,day:res.placedDay[t.id]}:t);const extra={...(opts.duration?{durationDays:dur}:{}),...(opts.connectedTasks?{connectedTasks:opts.connectedTasks}:{}),...(opts.name?{name:opts.name}:{}),...(opts.skipWeekdays?{skipWeekdays:opts.skipWeekdays}:{})};return {...persist(s,[...base,...placed],extra),days:res.days};};
 const taskNote=res=>[res.created?`${res.created} daily task${res.created===1?"":"s"} created`:"",res.viaSlot?`${res.viaSlot} shown in your "Concept study" slot`:"",res.skipped?`${res.skipped} did not fit`:""].filter(Boolean).join(" · ");
 const save=e=>{e.preventDefault();const title=form.title.trim();if(!title)return;const mode=editingId?"once":repeat;const info=whenInfo({startDate:state.settings.startDate,duration,mode,date:formDate});if(!info.valid){flash(`Pick a date between ${formatDate(info.planStart)} and ${formatDate(info.planEnd)}.`);return;}
  const start=form.start||"",end=form.end||"";if(start&&toMin(start)===null){flash("Enter a valid start time.");return;}if(end&&toMin(start)!==null&&toMin(end)!==null&&toMin(end)<=toMin(start)){flash("End time must be after the start time.");return;}
  const timing={start:toMin(start)!==null?start:"",end:toMin(start)!==null&&toMin(end)!==null?end:""};
  if(mode==="every"){const repeatId=makeId();const copies=Array.from({length:duration-info.day+1},(_,i)=>({...form,...timing,title,id:makeId(),repeatId,day:info.day+i,completed:false}));const preview=placeNewTopics({topics:copies,days:state.days,duration,roadmapId:active.id,skipWeekdays,startDate,connectedNames:connectedList});update(s=>addWithTasks(s,copies));clearForm();flash(`Topic added every day: ${copies.length} days.${taskNote(preview)?` ${taskNote(preview)}.`:""}`);return;}
  const item={...form,...timing,title,day:info.day};delete item.roadmapId;
  if(!editingId&&form.roadmapId&&form.roadmapId!==active.id){const target=roadmaps.find(r=>r.id===form.roadmapId);if(target){update(s=>({...s,roadmaps:(s.roadmaps||[]).map(r=>r.id===target.id?{...r,topics:[...(r.topics||[]),item]}:r),activeRoadmapId:target.id,roadmap:[...(target.topics||[]),item]}));clearForm();flash(`Topic "${title}" ${target.name} roadmap mein add ho gaya, Day ${info.day} par dikhega.`);return;}}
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
 const confirmRemove=()=>{const topic=dialog.topic;update(s=>{const gone=removeTopicTasks(s.days,[topic.id]);return {...persist({...s,days:gone.days},topics.filter(t=>t.id!==topic.id)),days:gone.days,undoItem:{type:"roadmap",item:topic,roadmapId:active.id,tasks:gone.removed}};});setDialog(null);flash("Topic delete ho gaya. Galti ho gayi ho to Undo dabao.");};
 const followPerDay=d=>d?.follow==="two"?2:d?.follow==="slots"?Math.max(1,cleanConnectedTasks(d.connected).length||1):d?.follow==="custom"?Math.max(1,Math.min(12,Number(d.perDay)||1)):1;
 const defaultTask=()=>{const c=taskOptions.find(n=>/^\s*concept study/i.test(n))||taskOptions[0];return c?[c]:[];};
 const createRoadmap=()=>setDialog({type:"new",name:`Roadmap ${roadmaps.length+1}`,days:String(clampDuration(state.settings.durationDays)),error:"",connected:defaultTask(),skip:[0],follow:"one",perDay:2});
 const saveNewRoadmap=()=>{const name=dialog.name.trim();const nd=validDuration(dialog.days);
  if(!name){setDialog({...dialog,error:"Roadmap ka naam likho."});return;}
  if(!nd){setDialog({...dialog,error:"Duration 1 se 365 din ke beech likho, jaise 60, 90 ya 120."});return;}
  if(!cleanConnectedTasks(dialog.connected).length){setDialog({...dialog,error:"Kam se kam ek task select karo — ye roadmap kis daily task ke saath connect hoga? Bina task ke aaj ka topic nahi dikhega."});return;}
  const r={id:makeId(),name,description:"",startDate:state.settings.startDate,durationDays:nd,skipWeekdays:cleanSkipWeekdays(dialog.skip),connectedTasks:cleanConnectedTasks(dialog.connected),followMode:dialog.follow||"one",topicsPerDay:followPerDay(dialog),topics:[]};
  update(s=>({...s,roadmaps:[...(s.roadmaps||[]),r],activeRoadmapId:r.id,roadmap:[]}));setForm(null);setDialog(null);flash(`Naya roadmap ban gaya (${nd} din).`);};
 const selectRoadmap=id=>{const r=roadmaps.find(x=>x.id===id);if(!r)return;update(s=>({...s,activeRoadmapId:id,roadmap:r.topics||[]}));setForm(null);};
 const importRows=({rows,name,replace=false,skipDuplicates=true,connectedTasks,skipWeekdays:importSkip,followMode="file",topicsPerDay=1})=>{const makeNew=previewNew;setPreviewNew(false);const nextConnected=connectedTasks?cleanConnectedTasks(connectedTasks):connectedList;
  const useSkip=importSkip?cleanSkipWeekdays(importSkip):skipWeekdays;
  const existing=new Set(topics.map(t=>t.title.trim().toLowerCase()));
  let usable=rows.filter(r=>r.title?.trim());
  const dupCount=replace?0:usable.filter(r=>existing.has(r.title.trim().toLowerCase())).length;
  if(skipDuplicates&&!replace)usable=usable.filter(r=>!existing.has(r.title.trim().toLowerCase()));
  if(!usable.length){setPreview(null);setError(dupCount?"Saare topics pehle se roadmap mein hain, isliye kuch import nahi hua. Duplicate bhi chahiye to preview mein 'Skip duplicates' band karke dobara try karo.":"Selected rows need a Topic or Task column.");return;}
  // Place topics in file order, keeping weekly off days free: each topic goes to its Day or the
  // next study day after the previous topic, so nothing lands on a Sunday-off day or doubles up.
  let assigned;
  if(followMode&&followMode!=="file"){const per=Math.max(1,Math.min(12,Number(topicsPerDay)||1));let cursor=nextStudyDay(startDate,makeNew||replace?1:Math.max(1,...topics.map(t=>Number(t.day)||0))+ (topics.length?1:0),useSkip);let used=0;assigned=usable.map(()=>{const d=cursor;used++;if(used>=per){used=0;cursor=nextStudyDay(startDate,cursor+1,useSkip);}return d;});}
  else{let prevDay=0;assigned=usable.map(r=>{let d=Number(r.day)>=1?Number(r.day):prevDay+1;if(useSkip.length)d=nextStudyDay(startDate,Math.max(d,prevDay+1),useSkip);prevDay=Math.max(prevDay,d);return d;});}
  const dur=Math.max(duration,clampDuration(Math.max(0,...assigned)));
  const items=usable.map((r,i)=>({id:makeId(),title:r.title.trim(),description:r.description||"",phase:r.day?`Day ${r.day}`:name,day:Math.min(dur,assigned[i]),completed:false,start:toMin(r.start)!==null?r.start:"",end:toMin(r.start)!==null&&toMin(r.end)!==null?r.end:""}));
  if(makeNew){const r={id:makeId(),name:name?.trim()||"Naya roadmap",description:"",startDate,durationDays:dur,skipWeekdays:useSkip,connectedTasks:nextConnected,followMode,topicsPerDay:Math.max(1,Number(topicsPerDay)||1),topics:items};
   const previewNewRes=placeNewTopics({topics:items,days:state.days,duration:dur,roadmapId:r.id,skipWeekdays:useSkip,startDate,connectedNames:nextConnected});
   const placedItems=items.map(t=>previewNewRes.placedDay[t.id]?{...t,day:previewNewRes.placedDay[t.id]}:t);
   update(s=>({...s,roadmaps:[...(s.roadmaps||[]),{...r,topics:placedItems}],activeRoadmapId:r.id,roadmap:placedItems,days:previewNewRes.days}));
   setPreview(null);setError("");flash(`Naya roadmap "${r.name}" ban gaya, ${items.length} topics ke saath.${taskNote(previewNewRes)?` ${taskNote(previewNewRes)}.`:""}`);return;}
  const preview=placeNewTopics({topics:items,days:state.days,duration:dur,roadmapId:active.id,skipWeekdays:useSkip,startDate,connectedNames:nextConnected});
  update(s=>{const base=replace?{...s,days:removeTopicTasks(s.days,topics.map(t=>t.id)).days}:s;return addWithTasks(base,items,{duration:dur,replace,connectedTasks:nextConnected,name:name?.trim()||undefined,skipWeekdays:useSkip});});
  setPreview(null);setError("");
  flash(`${replace?"Purane topics hatakar":""} ${items.length} roadmap topics import ho gaye${skipDuplicates&&dupCount?` · ${dupCount} duplicate skip hue`:""}${dur>duration?` · duration ${dur} din ho gayi`:""}.${taskNote(preview)?` ${taskNote(preview)}.`:""}`);};
 const readFile=async(file,asNew=false)=>{try{setError("");setPreviewNew(asNew);setPreview(await parseScheduleFile(file));setDialog(null);}catch(e){setError(e.message||"File padh nahi paye. CSV ya Excel file chuno.");}};
 const toggleTopic=topic=>update(s=>{const base=persist(s,topics.map(t=>t.id===topic.id?{...t,completed:!t.completed,completedAt:!t.completed?new Date().toISOString():null}:t));return {...base,days:syncTopicTasks(base.days,topic.id,!topic.completed)};});
 const applySpread=plan=>{update(s=>({...persist({...s,days:retargetTopicTasks(s.days,plan.assign,connectedList)},topics.map(t=>plan.assign[t.id]?{...t,day:plan.assign[t.id]}:t)),days:retargetTopicTasks(s.days,plan.assign,connectedList),undoItem:{type:"roadmapDays",roadmapId:active.id,prev:plan.prev}}));setSpread(false);flash(`${plan.count} topic${plan.count===1?"":"s"} spread over Day ${Math.min(...Object.values(plan.assign))}–${plan.lastDay}. Not right? Press Undo.`);};
 const complete=topics.filter(t=>t.completed).length;
 const todayDay=roadmapDayForDate(startDate);
 const sortedTopics=[...topics].filter(t=>Number(t.day)>=1).sort((a,b)=>Number(a.day)-Number(b.day));
 const todayTopic=sortedTopics.find(t=>Number(t.day)===todayDay);
 const nextTopic=sortedTopics.find(t=>Number(t.day)>todayDay&&!t.completed);
 const daysLeft=Math.max(0,duration-Math.max(1,todayDay)+1);
 const grouped=useMemo(()=>{const byDay=Array.from({length:duration},(_,i)=>({day:i+1,topics:topics.filter(t=>Number(t.day)===i+1)})).filter(d=>d.topics.length);const loose=topics.filter(t=>!(Number(t.day)>=1)||Number(t.day)>duration);return loose.length?[{day:0,topics:loose},...byDay]:byDay;},[topics,duration]);
 return <><PageHeader eyebrow="YOUR PERSONAL LEARNING PLAN" title="Learning roadmap" description="Create multiple roadmaps, organise topics by day and track topic completion." action={<Button onClick={()=>begin()}><Plus size={15}/> Add topic</Button>}/>
 <section className="panel roadmap-tools"><div className="tool-copy"><span className="resource-icon"><BookOpen size={21}/></span><div><h2>Your roadmaps</h2><p>{roadmaps.length} personal roadmap{roadmaps.length===1?"":"s"} · {topics.length} topics in selected plan</p></div></div>
 {roadmaps.length>1&&<div className="roadmap-switcher" role="group" aria-label="Roadmap chuno">{roadmaps.map(r=><button key={r.id} type="button" className={`roadmap-switch-chip ${r.id===active.id?"selected":""}`} onClick={()=>selectRoadmap(r.id)} aria-pressed={r.id===active.id}><BookOpen size={14}/> {r.name} <small>{(r.topics||[]).length} topics · {r.durationDays||duration} din</small></button>)}</div>}
 <div className="tool-actions roadmap-actions">
  <Button onClick={createRoadmap}><Plus size={15}/> New roadmap</Button>
  <label className="button secondary file-button"><Upload size={15}/> Import CSV / Excel<input type="file" accept=".csv,.txt,.xlsx,.xls" aria-label="CSV ya Excel file chuno" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)readFile(f);}}/></label>
  <Button variant="secondary" onClick={()=>begin()}><Plus size={15}/> Add topic</Button>
 </div>
 <p className="field-hint roadmap-tools-hint">Import: CSV/Excel file se topics lao, preview mein dekhkar hatana ho to hata sakte ho. New roadmap: naam, task aur follow ka tareeka select karke naya roadmap banao, chaaho to file se bhi.</p>
 </section>
 <section className="panel"><div className="panel-heading"><div><h2>{active.name}</h2><p>{complete} of {topics.length} topics completed · {Math.round(complete/Math.max(1,topics.length)*100)}% progress · {duration} days</p></div><span className="status-pill progress">{Math.round(complete/Math.max(1,topics.length)*100)}%</span><Button variant="secondary" onClick={()=>{setShowSettings(v=>!v);setNameDraft(active.name||"");}} aria-expanded={showSettings} aria-label="Roadmap settings kholo ya band karo"><Settings2 size={15}/> Roadmap settings {showSettings?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</Button></div><div className="progress-track"><div className="progress-fill" style={{width:`${Math.round(complete/Math.max(1,topics.length)*100)}%`}}/></div>
 <div className="roadmap-summary" aria-label="Roadmap summary">
  <span><strong>Aaj ka topic:</strong> {todayTopic?todayTopic.title:(todayDay>duration?"Plan khatm ho gaya":"Aaj koi topic nahi (off day ho sakta hai)")}</span>
  <span><strong>Agla topic:</strong> {nextTopic?`${nextTopic.title} · ${formatDate(dayDate(startDate,Number(nextTopic.day)))}`:"—"}</span>
  <span><strong>Din bache:</strong> {daysLeft} of {duration}</span>
  <span><strong>Connected task:</strong> {connectedList.length?connectedList.join(", "):"koi nahi"}</span>
  <span><strong>Weekly off:</strong> {skipWeekdays.length?skipWeekdays.map(d=>WEEKDAY_NAMES[d]).join(", "):"koi din off nahi"}</span>
 </div>
 {showSettings&&<div className="roadmap-settings">
  <div className="roadmap-name-edit"><label className="field-label">Roadmap ka naam<input value={nameDraft} onChange={e=>setNameDraft(e.target.value)} placeholder="e.g. JavaScript Roadmap" aria-label="Roadmap ka naam"/></label><Button variant="secondary" onClick={saveName}>Naam save karo</Button>
  <Button variant="secondary" onClick={openDuration} aria-label="Edit roadmap duration in days">Edit duration ({duration} din)</Button></div>
 <div className="skip-days"><span className="when-label" id="skip-days-label">Weekly off (in dinon par naya topic nahi lagega)</span>
  <div className="skip-days-row" role="group" aria-labelledby="skip-days-label">{[1,2,3,4,5,6,0].map(wd=><label key={wd} className={`skip-day-chip ${skipWeekdays.includes(wd)?"selected":""}`}><input type="checkbox" checked={skipWeekdays.includes(wd)} onChange={()=>toggleSkipDay(wd)} aria-label={`${WEEKDAY_NAMES[wd]} off rakho`}/>{WEEKDAY_NAMES[wd]}</label>)}</div>
  <small className="field-hint">Ye sirf aage ke import aur schedule par lagega. Jo topics pehle se lage hain, unki dates nahi badlengi.</small>
 </div>
 <div className="skip-days connect-tasks"><span className="when-label" id="connect-tasks-label">Connect to task(s) — ye roadmap kin daily tasks ke saath join hai?</span>
  {taskOptions.length?<div className="skip-days-row" role="group" aria-labelledby="connect-tasks-label">{taskOptions.map(name=><label key={name} className={`skip-day-chip ${connectedList.includes(name)?"selected":""}`}><input type="checkbox" checked={connectedList.includes(name)} onChange={()=>toggleConnected(name)} aria-label={`Connect roadmap to ${name}`}/>{name}</label>)}</div>
  :<small className="field-hint">Abhi koi daily task nahi hai. Pehle timetable ya daily task banao, phir yahan se connect kar sakte ho.</small>}
  <small className="field-hint">Tick kiye hue task ke neeche roz aaj ka topic dikhega. Ek hi roadmap ko 2-3 tasks se connect kar sakte ho — pehle slot mein aaj ka topic, dusre slot mein agla topic, aise hi aage. Dusre kaam (English speaking, aptitude, Interior design) ke liye alag roadmap banakar use uske task se connect karo.</small>
 </div>
 <div className="skip-days"><span className="when-label">Follow karne ka tareeka</span>
  <div className="skip-days-row" role="group" aria-label="Follow karne ka tareeka">{[["one","Har din 1 topic"],["two","Har din 2 topics"],["slots","Alag-alag time par (slots)"],["custom","Custom"]].map(([v,label])=><label key={v} className={`skip-day-chip ${(active.followMode||"one")===v?"selected":""}`}><input type="radio" name="follow-mode" checked={(active.followMode||"one")===v} onChange={()=>update(s=>persist(s,topics,{followMode:v,topicsPerDay:v==="two"?2:v==="slots"?Math.max(1,connectedList.length):v==="custom"?(active.topicsPerDay||2):1}))}/>{label}</label>)}</div>
  <small className="field-hint">Abhi: {active.followMode==="two"?"har din 2 topics":active.followMode==="slots"?`alag-alag slots mein (${connectedList.length} task)` :active.followMode==="custom"?`custom, ${active.topicsPerDay||1} topic roz`:"har din 1 topic"}. Ye naye import/schedule par lagega; purani dates nahi badlengi.</small>
 </div></div>}</section>
 {error&&<div className="error-box">{error}</div>}{form&&<Modal title={editingId?"Edit topic":"Add topic"} subtitle="Topic completion is separate from Daily Tracker task completion." onClose={()=>{setForm(null);setEditingId(null);}}><form className="project-form" onSubmit={save}>{!editingId&&roadmaps.length>1&&<label>Kis roadmap mein add karna hai?<select value={form.roadmapId||active.id} onChange={e=>setForm({...form,roadmapId:e.target.value})} aria-label="Roadmap chuno">{roadmaps.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}<label>Topic title *<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. React useEffect"/></label><label>Description / learning outcome<textarea value={form.description||""} onChange={e=>setForm({...form,description:e.target.value})}/></label><label>Phase / category<input value={form.phase||""} onChange={e=>setForm({...form,phase:e.target.value})}/></label><WhenPicker label="When to learn it" mode={editingId?"once":repeat} onMode={setRepeat} date={formDate} onDate={setFormDate} startDate={state.settings.startDate} duration={duration} allowEvery={!editingId}/><div className="topic-time"><span className="when-label">Time (optional)</span><div className="topic-time-row"><label>Start<input type="time" value={form.start||""} onChange={e=>setForm({...form,start:e.target.value})}/></label><label>End<input type="time" value={form.end||""} onChange={e=>setForm({...form,end:e.target.value})}/></label></div><small className="field-hint">{form.start?"A Daily task is created at this time on that day.":"No time: it shows inside your connected task, or gets a free time slot automatically."}</small></div><div className="form-actions"><Button variant="secondary" onClick={()=>{setForm(null);setEditingId(null);}}>Cancel</Button><Button type="submit">Save topic</Button></div></form></Modal>}
 {preview&&<ImportPreview preview={preview} onCancel={()=>{setPreview(null);setPreviewNew(false);}} onImport={importRows} mode="roadmap" existingTitles={previewNew?[]:topics.map(t=>t.title)} taskOptions={taskOptions} initialConnected={previewNew?[]:connectedList} initialSkipWeekdays={skipWeekdays.length?skipWeekdays:[0]} asNew={previewNew}/> }
 {grouped.length?<section className="panel"><div className="panel-heading"><div><h2>Topics by day</h2><p>Tick each topic when you have learned it. Progress saves to this roadmap.</p></div></div>
 <div className="topic-tools"><label className="topic-search"><span className="sr-only">Topic search karo</span><input type="search" value={topicSearch} onChange={e=>setTopicSearch(e.target.value)} placeholder="Topic search karo…" aria-label="Topic search karo"/></label>
 <Button variant="secondary" onClick={()=>{setTopicSearch("");window.setTimeout(()=>document.getElementById(`roadmap-day-${grouped.find(g=>g.day>=todayDay)?.day||grouped[grouped.length-1]?.day}`)?.scrollIntoView({behavior:"smooth",block:"start"}),50);}}>Aaj par jao</Button>
 {topicSearch&&<span className="muted-text">{grouped.flatMap(g=>g.topics).filter(t=>t.title.toLowerCase().includes(topicSearch.trim().toLowerCase())).length} topic mile</span>}</div>{grouped.map(group=>{const shown=topicSearch.trim()?group.topics.filter(t=>t.title.toLowerCase().includes(topicSearch.trim().toLowerCase())):group.topics;if(!shown.length)return null;return <div className="roadmap-day-group" id={`roadmap-day-${group.day}`} key={group.day}><div className="summary-pair"><strong><CalendarDays size={14} style={{display:"inline",verticalAlign:"middle"}}/> {group.day?`${formatDate(dayDate(state.settings.startDate,group.day))} · Day ${group.day}`:"Not on a date yet"}</strong>{group.day?<button className="link-button" onClick={()=>{setSelectedDay(group.day);navigate?.("/daily");}}>Open tracker →</button>:<span className="group-actions"><button className="link-button" onClick={()=>setSpread(true)}>Give them days →</button></span>}</div><div className="roadmap-list">{shown.map(topic=><div className="roadmap-item" key={topic.id}><label className="roadmap-topic-main"><input type="checkbox" checked={!!topic.completed} onChange={()=>toggleTopic(topic)} aria-label={`Mark "${topic.title}" as ${topic.completed?"not completed":"completed"}`}/><span className="topic-number">{topic.completed?<CheckCircle2 size={15}/>:topics.indexOf(topic)+1}</span><span><strong>{topic.title}</strong><small>{topic.description||topic.phase||"Personal topic"}</small></span></label><button className="icon-button" title="Edit topic" aria-label={`Edit topic ${topic.title}`} onClick={()=>begin(topic)}><Pencil size={15}/></button><button className="icon-button danger" title="Delete topic" aria-label={`Delete topic ${topic.title}`} onClick={()=>remove(topic)}><Trash2 size={15}/></button></div>)}</div></div>;})}</section>:<div className="empty-state panel"><div className="empty-icon"><BookOpen size={25}/></div><h3>Your roadmap starts here</h3><p>Create a roadmap, add topics, or import CSV/Excel.</p><div className="empty-actions"><Button onClick={()=>begin()}><Plus size={15}/> Add first topic</Button></div></div>}
 {dialog&&(dialog.type==="duration"||dialog.type==="new")&&<Modal title={dialog.type==="duration"?"Roadmap duration badlo":"Naya roadmap banao"} subtitle={dialog.type==="duration"?`Abhi duration ${duration} din hai. Topics Day ${duration} tak lag sakte hain.`:"Naam aur duration set karo — baad mein kabhi bhi badal sakte ho."} onClose={()=>setDialog(null)} size="sm">
  <form className="project-form" onSubmit={e=>{e.preventDefault();dialog.type==="duration"?saveDuration():saveNewRoadmap();}}>
   {dialog.type!=="duration"&&<label>Roadmap ka naam *<input required autoFocus value={dialog.name} onChange={e=>setDialog({...dialog,name:e.target.value,error:""})} placeholder="e.g. React seekhna hai" aria-label="Roadmap name"/></label>}
   {dialog.type!=="duration"&&taskOptions.length>0&&<div className="connect-tasks"><span className="when-label">Connect to task(s) — ye roadmap kin daily tasks ke saath join hai?</span>
    <div className="skip-days-row" role="group" aria-label="Connect roadmap to tasks">{taskOptions.map(name=><label key={name} className={`skip-day-chip ${(dialog.connected||[]).includes(name)?"selected":""}`}><input type="checkbox" checked={(dialog.connected||[]).includes(name)} onChange={()=>setDialog({...dialog,connected:(dialog.connected||[]).includes(name)?dialog.connected.filter(n=>n!==name):[...(dialog.connected||[]),name]})} aria-label={`Connect to ${name}`}/>{name}</label>)}</div>
    <small className="field-hint">Kam se kam ek task select karna zaroori hai. Chaaho to multiple tasks bhi select kar sakte ho. Baad mein Roadmap settings se kabhi bhi badal sakte ho.</small></div>}
   {dialog.type!=="duration"&&<div className="connect-tasks"><span className="when-label">Weekly off — kin dinon par topic nahi lagega?</span>
    <div className="skip-days-row" role="group" aria-label="Weekly off days">{[1,2,3,4,5,6,0].map(wd=><label key={wd} className={`skip-day-chip ${(dialog.skip||[]).includes(wd)?"selected":""}`}><input type="checkbox" checked={(dialog.skip||[]).includes(wd)} onChange={()=>setDialog({...dialog,skip:(dialog.skip||[]).includes(wd)?dialog.skip.filter(d=>d!==wd):[...(dialog.skip||[]),wd]})} aria-label={`${WEEKDAY_NAMES[wd]} off rakho`}/>{WEEKDAY_NAMES[wd]}</label>)}</div>
    <small className="field-hint">Sunday pehle se tick hai. Koi aur din off rakhna ho to woh tick karo, Sunday hata bhi sakte ho.</small></div>}
   {dialog.type!=="duration"&&<div className="connect-tasks"><span className="when-label">Kaise follow karna hai?</span>
    <div className="follow-presets" role="radiogroup" aria-label="Follow karne ka tareeka">
     {[["one","Har din 1 topic","Roz ek topic, aaram se"],["two","Har din 2 topics","Roz do topics, tez pace"],["slots","Alag-alag time par","Har connected task/slot mein agla topic"],["custom","Custom","Khud tay karo roz kitne topics"]].map(([v,label,hint])=><label key={v} className={`follow-preset ${(dialog.follow||"one")===v?"selected":""}`}><input type="radio" name="dialog-follow" checked={(dialog.follow||"one")===v} onChange={()=>setDialog({...dialog,follow:v})}/><span><strong>{label}</strong><small>{hint}</small></span></label>)}
    </div>
    {dialog.follow==="custom"&&<label>Roz kitne topics?<input type="number" min="1" max="12" value={dialog.perDay||2} onChange={e=>setDialog({...dialog,perDay:e.target.value})} aria-label="Roz kitne topics"/></label>}
    {dialog.follow==="slots"&&<small className="field-hint">Upar jitne task select karoge, roz utne hi topics aage badhenge — har slot mein agla topic.</small>}
   </div>}
   {dialog.type==="new"&&<div className="connect-tasks"><span className="when-label">Ya file se banao</span>
    <label className="button secondary file-button"><Upload size={15}/> CSV / Excel file upload karo<input type="file" accept=".csv,.txt,.xlsx,.xls" aria-label="Roadmap ki CSV ya Excel file chuno" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)readFile(f,true);}}/></label>
    <small className="field-hint">File upload karte hi saare topics preview mein dikhenge. Wahan naam, task, weekly off aur follow ka tareeka select karke, jo topic nahi chahiye use hata bhi sakte ho.</small></div>}
   <label>Duration (din) *<input required autoFocus={dialog.type==="duration"} type="number" min="1" max="365" inputMode="numeric" value={dialog.days} onChange={e=>setDialog({...dialog,days:e.target.value,error:"",confirmShrink:false})} aria-label="Duration in days, 1 to 365"/><small className="field-hint">1 se 365 din. Jaise 60, 90, 107 ya 120.</small></label>
   {dialog.error&&<div className="error-box" role="alert">{dialog.error}</div>}
   <div className="form-actions stack-mobile"><Button variant="secondary" onClick={()=>setDialog(null)}>Cancel</Button><Button type="submit">{dialog.confirmShrink?"Haan, duration kam karo":dialog.type==="duration"?"Duration save karo":"Roadmap banao"}</Button></div>
  </form></Modal>}
 {dialog?.type==="delete"&&<Modal title="Ye topic delete kar dein?" subtitle={dialog.topic.title} onClose={()=>setDialog(null)} size="sm">
  <p>Topic roadmap se hat jayega aur uska daily task bhi (agar shuru nahi hua hai). Galti ho jaye to turant baad <b>Undo</b> dabakar wapas la sakte ho.</p>
  <div className="form-actions stack-mobile"><Button variant="secondary" onClick={()=>setDialog(null)}>Cancel</Button><Button onClick={confirmRemove}><Trash2 size={15}/> Haan, delete karo</Button></div></Modal>}
 {spread&&<SpreadTopicsDialog topics={topics} duration={duration} startDate={state.settings.startDate} skipWeekdays={skipWeekdays} onCancel={()=>setSpread(false)} onApply={applySpread}/>}
</>;
}
