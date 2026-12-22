import { useMemo, useState } from "react";
import { BookOpen, Plus, Trash2, Pencil, Upload, CheckCircle2, CalendarDays, Settings2, ChevronDown, ChevronUp, Search, X, Star, Repeat } from "lucide-react";
import ConnectTasksDropdown from "../components/ConnectTasksDropdown";
import { MultiSelectMenu, SingleSelectMenu, WEEKLY_OFF_OPTIONS, followOptions } from "../components/SelectMenu";
import PageHeader from "../components/PageHeader";
import Button from "../components/Button";
import ImportPreview from "../components/ImportPreview";
import Modal from "../components/Modal";
import SpreadTopicsDialog from "../components/SpreadTopicsDialog";
import { WEEKDAY_NAMES, isRoadmapSlot, isUnstarted, linkedTopicTask, removeTopicTasks, syncTopicTasks, toMin } from "../services/scheduling";
import { cleanSkipWeekdays, nextStudyDay, placeNewTopics, retargetTopicTasks } from "../services/schedulingFix.jsx";
import { dayDate, formatDate, makeId, roadmapDayForDate } from "../utils/dates";
import WhenPicker, { whenInfo, patternLabel } from "../components/WhenPicker";
import { parseScheduleFile } from "../services/importService";
import { cleanConnectedTasks, connectedNamesOf, taskNameOptions } from "../services/roadmapLinks.jsx";

export default function Roadmap({state,update,selectedDay,setSelectedDay,flash,navigate}) {
 const [spread,setSpread]=useState(false),[form,setForm]=useState(null),[repeat,setRepeat]=useState("once"),[formDate,setFormDate]=useState(""),[editingId,setEditingId]=useState(null),[preview,setPreview]=useState(null),[error,setError]=useState("");
 // One small dialog state for duration / new roadmap / delete-confirm (no browser prompt popups).
 const [dialog,setDialog]=useState(null);
 const [showSettings,setShowSettings]=useState(false);
 const [nameDraft,setNameDraft]=useState("");
 const [topicSearch,setTopicSearch]=useState("");
 const [previewNew,setPreviewNew]=useState(false);const [endDate,setEndDate]=useState("");const [pattern,setPattern]=useState("every");const [customDays,setCustomDays]=useState([0]);const [insertWarn,setInsertWarn]=useState(null);const [dateTouched,setDateTouched]=useState(false);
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
 const begin=(topic=null,roadmapId=null)=>{setRepeat("once");setPattern("every");setCustomDays([0]);setDateTouched(false);setInsertWarn(null);const dur0=Number(active.durationDays||state.settings.durationDays)||60;const firstDay=Math.max(1,Math.min(dur0,Number(topic?.day)||roadmapDayForDate(state.settings.startDate)||1));setFormDate(dayDate(state.settings.startDate,firstDay));setEndDate(dayDate(state.settings.startDate,Math.min(dur0,firstDay+27)));setEditingId(topic?.id||null);const link=topic?linkedTopicTask(state.days,topic.id)?.task:null;setForm(topic?{...topic,roadmapId:roadmapId||active.id,start:topic.start||link?.start||"",end:topic.end||link?.end||""}:{id:makeId(),title:"",description:"",phase:"",day:1,completed:false,start:"",end:"",roadmapId:roadmapId||active.id,topicNumber:"",impTopic:false});};
 const clearForm=()=>{setForm(null);setEditingId(null);};
 // adds new topics to the roadmap AND creates their Daily tasks (at the given time, in the "Concept study" slot, or in a free slot)
 const addWithTasks=(s,newItems,opts={})=>{const dur=opts.duration||duration;const base=opts.replace?[]:topics;const res=placeNewTopics({topics:newItems,days:s.days,duration:dur,roadmapId:active.id,startDate,connectedNames:opts.connectedTasks||connectedList,skipWeekdays:opts.skipWeekdays||skipWeekdays});const placed=newItems.map(t=>res.placedDay[t.id]?{...t,day:res.placedDay[t.id]}:t);const extra={...(opts.duration?{durationDays:dur}:{}),...(opts.connectedTasks?{connectedTasks:opts.connectedTasks}:{}),...(opts.name?{name:opts.name}:{}),...(opts.skipWeekdays?{skipWeekdays:opts.skipWeekdays}:{})};return {...persist(s,[...base,...placed],extra),days:res.days};};
 const taskNote=(res,connected=connectedList)=>[res.created?`${res.created} daily task${res.created===1?"":"s"} created`:"",res.viaSlot?`${res.viaSlot} shown in your "${(connected&&connected[0])||"Concept study"}" slot`:"",res.skipped?`${res.skipped} did not fit`:""].filter(Boolean).join(" · ");

 // Numbering counts normal topics only; Imp topics show a star badge instead of a number,
 // so inserting one never renumbers the rest.
 const normalTopicsOf=list=>(list||[]).filter(t=>!t.impTopic);
 const topicNumberOf=(list,topic)=>topic.impTopic?null:normalTopicsOf(list).findIndex(t=>t.id===topic.id)+1;
 const perDayOf=rm=>rm?.followMode==="two"?2:rm?.followMode==="slots"?Math.max(1,connectedList.length):rm?.followMode==="custom"?Math.max(1,Math.min(12,Number(rm.topicsPerDay)||1)):1;
 // Plan inserting `item` before normal topic number `pos` (1-based) in `list`.
 // Normal topic: following topics renumber (+1) and their dates cascade one study
 // slot later, skipping weekly-off days. Imp topic: no renumber, no date change
 // for others; it sits at that position on the same day as the topic after it
 // (or the chosen date when no position is given).
 const planInsert=(list,item,pos,rm)=>{
  const normals=normalTopicsOf(list);
  const insertAt=pos>normals.length?list.length:list.indexOf(normals[pos-1]);
  const skip=cleanSkipWeekdays(rm?.skipWeekdays??skipWeekdays);
  if(item.impTopic){
   const after=normals[pos-1],before=normals[pos-2];
   const day=!dateTouched&&(after||before)?Number((after||before).day)||item.day:item.day;
   const next=[...list];next.splice(insertAt,0,{...item,day});
   return {next,assign:{},affected:0,day,duration:duration};
  }
  const per=perDayOf(rm);
  const shifted=normals.slice(pos-1);
  const prev=normals[pos-2];
  let cursor=nextStudyDay(startDate,Number(shifted[0]?.day)>=1?Number(shifted[0].day):item.day,skip);
  let used=0;
  if(prev&&Number(prev.day)>=1){
   const prevDay=Number(prev.day);
   const onPrevDay=normals.slice(0,pos-1).filter(t=>Number(t.day)===prevDay).length;
   // Start after the previous topic's slot so 1-topic/day never puts the
   // inserted topic on the same day as the topic before it.
   const earliest=onPrevDay>=per?nextStudyDay(startDate,prevDay+1,skip):nextStudyDay(startDate,prevDay,skip);
   if(cursor<earliest)cursor=earliest;
   else if(cursor===prevDay)used=Math.min(per-1,onPrevDay);
  }const assign={};const newDay={};
  const place=t=>{newDay[t.id]=cursor;used++;if(used>=per){used=0;cursor=nextStudyDay(startDate,cursor+1,skip);}};
  place(item);shifted.forEach(place);
  const next=list.map(t=>newDay[t.id]?{...t,day:newDay[t.id]}:t);
  next.splice(insertAt,0,{...item,day:newDay[item.id]});
  shifted.forEach(t=>{if(Number(t.day)!==newDay[t.id])assign[t.id]=newDay[t.id];});
  const lastDay=Math.max(duration,...next.map(t=>Number(t.day)||0));
  return {next,assign,affected:shifted.length,day:newDay[item.id],duration:Math.min(365,lastDay)};
 };
 const doInsert=(target,item,pos)=>{
  const plan=planInsert(target.topics||[],item,pos,target);
  const isActive=target.id===active.id;
  update(s=>{
   let days=retargetTopicTasks(s.days,plan.assign,isActive?connectedList:[]);
   const placedItem=plan.next.find(t=>t.id===item.id);
   const targetConnected=connectedNamesOf(target)??connectedList;
   const res=placeNewTopics({topics:[placedItem],days,duration:plan.duration,roadmapId:target.id,skipWeekdays:cleanSkipWeekdays(target.skipWeekdays??skipWeekdays),startDate,connectedNames:targetConnected});
   days=res.days;
   // Keep the cascade-planned day: placeNewTopics may suggest another day,
   // which would break one-topic-per-day ordering after an insert.
   const finalTopics=plan.next;
   if(isActive)return {...persist({...s,days},finalTopics,{durationDays:plan.duration}),days};
   return {...s,days,roadmaps:(s.roadmaps||[]).map(r=>r.id===target.id?{...r,topics:finalTopics,durationDays:plan.duration}:r),activeRoadmapId:target.id,roadmap:finalTopics};
  });
  setInsertWarn(null);clearForm();
  flash(item.impTopic?`Imp topic "${item.title}" added to ${target.name} — other topic numbers stay the same.`:`Topic "${item.title}" added as number ${pos} in ${target.name}${plan.affected?`; ${plan.affected} topic${plan.affected===1?"":"s"} moved one number and one study slot later`:""}.`);
 };
 const save=e=>{e.preventDefault();const title=form.title.trim();if(!title)return;const mode=editingId?"once":repeat;const info=whenInfo({startDate:state.settings.startDate,duration,mode,date:formDate,endDate,pattern,customDays});if(!info.valid){flash(mode==="range"?(info.endDay<info.day?"End date must be on or after the start date.":pattern==="custom"&&!customDays.length?"Choose at least one day of the week.":`No day matches that pattern between those dates. Pick dates between ${formatDate(info.planStart)} and ${formatDate(info.planEnd)}.`):`Pick a date between ${formatDate(info.planStart)} and ${formatDate(info.planEnd)}.`);return;}
  const start=form.start||"",end=form.end||"";if(start&&toMin(start)===null){flash("Enter a valid start time.");return;}if(end&&toMin(start)!==null&&toMin(end)!==null&&toMin(end)<=toMin(start)){flash("End time must be after the start time.");return;}
  const timing={start:toMin(start)!==null?start:"",end:toMin(start)!==null&&toMin(end)!==null?end:""};
  if(mode==="range"){const target=roadmaps.find(r=>r.id===(form.roadmapId||active.id))||active;const repeatId=makeId();const label=patternLabel(pattern,customDays);const copies=info.days.map(day=>{const c={...form,...timing,title,id:makeId(),repeatId,repeatTopic:true,repeatLabel:label,impTopic:true,day,completed:false};delete c.roadmapId;delete c.topicNumber;return c;});
   if(target.id!==active.id){update(s=>({...s,roadmaps:(s.roadmaps||[]).map(r=>r.id===target.id?{...r,topics:[...(r.topics||[]),...copies]}:r),activeRoadmapId:target.id,roadmap:[...(target.topics||[]),...copies]}));clearForm();flash(`"${title}" added to ${target.name} on ${copies.length} days (${label}). Other topic numbers stay the same.`);return;}
   const preview=placeNewTopics({topics:copies,days:state.days,duration,roadmapId:active.id,skipWeekdays,startDate,connectedNames:connectedList});update(s=>addWithTasks(s,copies));clearForm();flash(`"${title}" added on ${copies.length} days (${label}). Other topic numbers stay the same.${taskNote(preview,connectedList)?` ${taskNote(preview,connectedList)}.`:""}`);return;}
  const item={...form,...timing,title,day:info.day};delete item.roadmapId;delete item.topicNumber;item.impTopic=!!form.impTopic;
  if(!editingId){
   const target=roadmaps.find(r=>r.id===(form.roadmapId||active.id))||active;
   const normals=normalTopicsOf(target.topics||[]);
   const raw=String(form.topicNumber??"").trim();
   const pos=raw===""?normals.length+1:Number(raw);
   if(!Number.isInteger(pos)||pos<1||pos>normals.length+1){flash(`Topic number must be between 1 and ${normals.length+1}, or leave it blank to add at the end.`);return;}
   if(item.impTopic||pos<=normals.length){
    const plan=planInsert(target.topics||[],item,pos,target);
    if(!item.impTopic&&plan.affected>0){setInsertWarn({target,item,pos,affected:plan.affected,day:plan.day});return;}
    doInsert(target,item,pos);return;
   }
   // plain append at the end (next number), date from the picker
   if(target.id!==active.id){update(s=>({...s,roadmaps:(s.roadmaps||[]).map(r=>r.id===target.id?{...r,topics:[...(r.topics||[]),item]}:r),activeRoadmapId:target.id,roadmap:[...(target.topics||[]),item]}));clearForm();flash(`Topic "${title}" added to ${target.name} as number ${pos}, showing on Day ${info.day}.`);return;}
   const preview=placeNewTopics({topics:[item],days:state.days,duration,roadmapId:active.id,skipWeekdays,startDate,connectedNames:connectedList});update(s=>addWithTasks(s,[item]));clearForm();flash(`Topic "${title}" added as number ${pos}.${taskNote(preview,connectedList)?` ${taskNote(preview,connectedList)}.`:""}`);return;
  }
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
 const confirmDeleteRoadmap=()=>{const target=active;update(s=>{const gone=removeTopicTasks(s.days,(target.topics||[]).map(t=>t.id));const rest=(s.roadmaps||[]).filter(r=>r.id!==target.id);const next=rest[0]||null;return {...s,days:gone.days,roadmaps:rest,activeRoadmapId:next?next.id:"",roadmap:next?(next.topics||[]):[],undoItem:null};});setDialog(null);setShowSettings(false);flash(`Roadmap "${target.name}" deleted.`);};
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
   setPreview(null);setError("");flash(`New roadmap "${r.name}" created with ${items.length} topics.${taskNote(previewNewRes,nextConnected)?` ${taskNote(previewNewRes,nextConnected)}.`:""}`);return;}
  const preview=placeNewTopics({topics:items,days:state.days,duration:dur,roadmapId:active.id,skipWeekdays:useSkip,startDate,connectedNames:nextConnected});
  update(s=>{const base=replace?{...s,days:removeTopicTasks(s.days,topics.map(t=>t.id)).days}:s;return addWithTasks(base,items,{duration:dur,replace,connectedTasks:nextConnected,name:name?.trim()||undefined,skipWeekdays:useSkip});});
  setPreview(null);setError("");
  flash(`${items.length} roadmap topics imported${replace?" (previous topics replaced)":""}${skipDuplicates&&dupCount?` · ${dupCount} duplicates skipped`:""}${dur>duration?` · duration is now ${dur} days`:""}.${taskNote(preview,connectedList)?` ${taskNote(preview,connectedList)}.`:""}`);};
 const readFile=async(file,asNew=false)=>{try{setError("");setPreviewNew(asNew);setPreview(await parseScheduleFile(file));setDialog(null);}catch(e){setError(e.message||"Could not read the file. Please choose a CSV or Excel file.");}};
 const toggleTopic=topic=>update(s=>{const base=persist(s,topics.map(t=>t.id===topic.id?{...t,completed:!t.completed,completedAt:!t.completed?new Date().toISOString():null}:t));return {...base,days:syncTopicTasks(base.days,topic.id,!topic.completed)};});
 const applySpread=plan=>{update(s=>({...persist({...s,days:retargetTopicTasks(s.days,plan.assign,connectedList)},topics.map(t=>plan.assign[t.id]?{...t,day:plan.assign[t.id]}:t)),days:retargetTopicTasks(s.days,plan.assign,connectedList),undoItem:{type:"roadmapDays",roadmapId:active.id,prev:plan.prev}}));setSpread(false);flash(`${plan.count} topic${plan.count===1?"":"s"} spread over Day ${Math.min(...Object.values(plan.assign))}–${plan.lastDay}. Not right? Press Undo.`);};
 const countable=topics.filter(t=>!t.repeatTopic);const complete=countable.filter(t=>t.completed).length;
 const todayDay=roadmapDayForDate(startDate);
 const sortedTopics=[...topics].filter(t=>Number(t.day)>=1).sort((a,b)=>Number(a.day)-Number(b.day));
 const todayTopic=sortedTopics.find(t=>Number(t.day)===todayDay&&!t.repeatTopic)||sortedTopics.find(t=>Number(t.day)===todayDay);
 const nextTopic=sortedTopics.find(t=>Number(t.day)>todayDay&&!t.completed&&!t.repeatTopic)||sortedTopics.find(t=>Number(t.day)>todayDay&&!t.completed);
 const daysLeft=Math.max(0,duration-Math.max(1,todayDay)+1);
 const grouped=useMemo(()=>{const byDay=Array.from({length:duration},(_,i)=>({day:i+1,topics:topics.filter(t=>Number(t.day)===i+1)})).filter(d=>d.topics.length);const loose=topics.filter(t=>!(Number(t.day)>=1)||Number(t.day)>duration);return loose.length?[{day:0,topics:loose},...byDay]:byDay;},[topics,duration]);
 return <><PageHeader eyebrow="YOUR PERSONAL LEARNING PLAN" title="Learning roadmap" description="Create multiple roadmaps, organise topics by day and track topic completion."/>
 <section className="panel roadmap-tools">
  <div className="roadmap-tools-head">
   <div className="tool-copy"><span className="resource-icon"><BookOpen size={21}/></span><div><h2>Your roadmaps</h2><p>{roadmaps.length} roadmap{roadmaps.length===1?"":"s"} · tap one to open it</p></div></div>
   <Button onClick={createRoadmap} aria-label="Create a new roadmap"><Plus size={16}/> New roadmap</Button>
  </div>
  <div className="roadmap-switcher" role="group" aria-label="Choose roadmap">{roadmaps.map(r=><span key={r.id} className={`roadmap-switch-item${r.id===active.id?" is-open":""}`}><button type="button" className={`roadmap-switch-chip ${r.id===active.id?"selected":""}`} onClick={()=>selectRoadmap(r.id)} aria-pressed={r.id===active.id}><span className="roadmap-chip-top"><BookOpen size={16}/><span className="roadmap-chip-name">{r.name}</span>{r.id===active.id&&<span className="roadmap-chip-open">Open</span>}</span><span className="roadmap-chip-meta"><span>{(r.topics||[]).length} topics</span><span>{r.durationDays||duration} days</span></span></button><button type="button" className="icon-button roadmap-add-topic" title={`Add topic to ${r.name}`} aria-label={`Add topic to ${r.name}`} onClick={()=>{selectRoadmap(r.id);begin(null,r.id);}}><Plus size={16}/></button></span>)}</div>
  <p className="field-hint roadmap-tools-hint">Want a new one? Tap <b>New roadmap</b> — you can start empty or upload a CSV / Excel file there. The <b>+</b> next to a roadmap adds a topic to it.</p>
 </section>
 <section className="panel roadmap-head-panel"><div className="panel-heading roadmap-head"><div className="roadmap-head-copy"><span className="roadmap-eyebrow">Current roadmap</span><h2>{active.name}</h2><div className="roadmap-meta-chips"><span>{countable.length} topics</span><span>{duration} days</span><span>{complete} completed</span><span>{daysLeft} days left</span></div></div><div className="roadmap-head-actions"><Button variant="secondary" onClick={()=>begin(null,active.id)} aria-label={`Add topic to ${active.name}`}><Plus size={15}/> Add topic</Button><Button variant="secondary" onClick={()=>{setShowSettings(v=>!v);setNameDraft(active.name||"");}} aria-expanded={showSettings} aria-label="Open or close roadmap settings"><Settings2 size={15}/> Roadmap settings {showSettings?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</Button></div></div><div className="roadmap-progress-row"><div className="progress-track" role="progressbar" aria-valuenow={Math.round(complete/Math.max(1,countable.length)*100)} aria-valuemin="0" aria-valuemax="100" aria-label={`${active.name} progress`}><div className="progress-fill" style={{width:`${Math.round(complete/Math.max(1,countable.length)*100)}%`}}/></div><span className="roadmap-progress-label">{complete}/{countable.length} · {Math.round(complete/Math.max(1,countable.length)*100)}%</span></div>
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
 <div className="skip-days"><MultiSelectMenu label="Weekly off (no new topics on these days)" options={WEEKLY_OFF_OPTIONS} selected={skipWeekdays} onToggle={toggleSkipDay} placeholder="No days off"/>
  <small className="field-hint">This applies to future imports and schedules only. Existing topic dates will not change.</small>
 </div>
 <div className="skip-days connect-tasks">
  <ConnectTasksDropdown options={taskOptions} selected={connectedList} onToggle={toggleConnected} label="Connect to task(s)" />
  <small className="field-hint">Today's topic shows inside each connected task. Connect one roadmap to 2–3 tasks and later slots show the next topics. For other work (English speaking, aptitude, Interior design), create a separate roadmap and connect it to that task.</small>
 </div>
 <div className="skip-days"><SingleSelectMenu label="How do you want to follow it?" options={followOptions()} value={active.followMode||"one"} onChange={v=>update(s=>persist(s,topics,{followMode:v,topicsPerDay:v==="two"?2:v==="slots"?Math.max(1,connectedList.length):v==="custom"?(active.topicsPerDay||2):1}))}/>
  <small className="field-hint">Current: {active.followMode==="two"?"2 topics per day":active.followMode==="slots"?`different slots (${connectedList.length} tasks)` :active.followMode==="custom"?`custom, ${active.topicsPerDay||1} topics per day`:"1 topic per day"}. This applies to new imports and schedules; existing dates will not change.</small>
 </div>
 <div className="roadmap-delete-row"><div><strong>Delete this roadmap</strong><small className="field-hint">Removes "{active.name}", its {topics.length} topic{topics.length===1?"":"s"} and their daily tasks. Other roadmaps stay safe.</small></div><Button variant="secondary" className="danger-text" onClick={()=>setDialog({type:"deleteRoadmap",confirmText:""})}><Trash2 size={15}/> Delete roadmap</Button></div>
 </div>}</section>
 {error&&<div className="error-box">{error}</div>}{form&&(()=>{const target=roadmaps.find(r=>r.id===(form.roadmapId||active.id))||active;const nextNum=normalTopicsOf(target.topics||[]).length+1;return <Modal title={editingId?`Edit topic — ${target.name}`:`Add topic to ${target.name}`} subtitle={editingId?"Topic completion is separate from Daily Tracker task completion.":`This topic will be added to the "${target.name}" roadmap.`} onClose={()=>{setForm(null);setEditingId(null);}}><form className="project-form" onSubmit={save}>{!editingId&&roadmaps.length>1&&<label>Add to which roadmap?<select value={form.roadmapId||active.id} onChange={e=>setForm({...form,roadmapId:e.target.value})} aria-label="Choose roadmap">{roadmaps.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}<label>Topic title *<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. React useEffect"/></label><label>Description / learning outcome<textarea value={form.description||""} onChange={e=>setForm({...form,description:e.target.value})}/></label>{editingId&&<label>Topic type<select value={form.impTopic?"imp":"normal"} onChange={e=>setForm({...form,impTopic:e.target.value==="imp"})} aria-label="Topic type"><option value="normal">Normal topic (has a number)</option><option value="imp">Imp topic (star badge, no number)</option></select><small className="field-hint">Imp topics show a star badge instead of a number and do not change other topic numbers.</small></label>}{!editingId&&repeat==="once"&&<><div className="form-two"><label>Topic number (optional)<input type="number" min="1" max={nextNum} value={form.topicNumber??""} onChange={e=>setForm({...form,topicNumber:e.target.value})} placeholder={String(nextNum)} aria-label="Topic number, optional"/></label><label>Topic type<select value={form.impTopic?"imp":"normal"} onChange={e=>setForm({...form,impTopic:e.target.value==="imp"})} aria-label="Topic type"><option value="normal">Normal topic (has a number)</option><option value="imp">Imp topic (star badge, no number)</option></select></label></div><small className="field-hint">{form.impTopic?`Imp topic: it will show a star badge instead of a number, and no other topic numbers will change. Give a number to place it before that topic, or leave blank to add it at the end.`:`Leave the number blank to add it at the end as number ${nextNum}. Or enter a number (for example 51) to insert it there — the topics after it will move one number later, and you will be asked to confirm first.`}</small></>}<WhenPicker variant="topic" mode={editingId?"once":repeat} onMode={setRepeat} date={formDate} onDate={d=>{setFormDate(d);setDateTouched(true);}} endDate={endDate} onEndDate={setEndDate} pattern={pattern} onPattern={setPattern} customDays={customDays} onCustomDays={setCustomDays} startDate={state.settings.startDate} duration={duration} allowEvery={!editingId}/>{!editingId&&repeat==="once"&&String(form.topicNumber??"").trim()!==""&&!form.impTopic&&<small className="field-hint">Inserting in the middle: the date will follow the topic order (weekly off days are skipped), so the date above is only used when adding at the end.</small>}<div className="form-actions"><Button variant="secondary" onClick={()=>{setForm(null);setEditingId(null);}}>Cancel</Button><Button type="submit">{editingId?"Save topic":"Add topic"}</Button></div></form></Modal>;})()}
 {insertWarn&&<Modal title="Topic numbers will change" subtitle={`Adding to "${insertWarn.target.name}"`} onClose={()=>setInsertWarn(null)} size="sm"><p><b>"{insertWarn.item.title}"</b> will become topic number <b>{insertWarn.pos}</b>. The <b>{insertWarn.affected}</b> topic{insertWarn.affected===1?"":"s"} after it will each move one number later (for example {insertWarn.pos} → {insertWarn.pos+1}) and one study slot later in date, skipping weekly off days.</p><p className="muted-text">If you do not want the other numbers to change, go back and choose <b>Imp topic</b> instead — it gets a star badge and no number.</p><div className="form-actions"><Button variant="secondary" onClick={()=>setInsertWarn(null)}>Cancel</Button><Button onClick={()=>doInsert(insertWarn.target,insertWarn.item,insertWarn.pos)}>OK, shift the topics</Button></div></Modal>}
 {preview&&<ImportPreview preview={preview} onCancel={()=>{setPreview(null);setPreviewNew(false);}} onImport={importRows} mode="roadmap" existingTitles={previewNew?[]:topics.map(t=>t.title)} taskOptions={taskOptions} initialConnected={previewNew?[]:connectedList} initialSkipWeekdays={skipWeekdays.length?skipWeekdays:[0]} asNew={previewNew}/> }
 {grouped.length?<section className="panel"><div className="panel-heading"><div><h2>Topics by day</h2><p>Tap a topic's number circle when you have learned it. Progress saves to this roadmap.</p></div></div>
 <div className="topic-tools"><label className="topic-search"><Search size={16} className="topic-search-icon"/><span className="sr-only">Search topics</span><input type="text" inputMode="search" value={topicSearch} onChange={e=>setTopicSearch(e.target.value)} placeholder="Search topics…" aria-label="Search topics"/>{topicSearch&&<button type="button" className="topic-search-clear" aria-label="Clear search" onClick={()=>setTopicSearch("")}><X size={15}/></button>}</label>
 <Button variant="secondary" onClick={()=>{setTopicSearch("");window.setTimeout(()=>document.getElementById(`roadmap-day-${grouped.find(g=>g.day>=todayDay)?.day||grouped[grouped.length-1]?.day}`)?.scrollIntoView({behavior:"smooth",block:"start"}),50);}}>Go to today</Button>
 {topicSearch&&<span className="muted-text">{grouped.flatMap(g=>g.topics).filter(t=>t.title.toLowerCase().includes(topicSearch.trim().toLowerCase())).length} topic{grouped.flatMap(g=>g.topics).filter(t=>t.title.toLowerCase().includes(topicSearch.trim().toLowerCase())).length===1?"":"s"} found</span>}</div>{grouped.map(group=>{const shown=topicSearch.trim()?group.topics.filter(t=>t.title.toLowerCase().includes(topicSearch.trim().toLowerCase())):group.topics;if(!shown.length)return null;return <div className={`roadmap-day-group${group.day===todayDay?" is-today":""}`} id={`roadmap-day-${group.day}`} key={group.day}><div className="summary-pair"><strong><CalendarDays size={14} style={{display:"inline",verticalAlign:"middle"}}/> {group.day?`${formatDate(dayDate(state.settings.startDate,group.day))} · Day ${group.day}`:"Not on a date yet"}{group.day===todayDay&&<span className="today-pill">Today</span>}</strong>{group.day?<button className="link-button" onClick={()=>{setSelectedDay(group.day);navigate?.("/daily");}}>Open tracker →</button>:<span className="group-actions"><button className="link-button" onClick={()=>setSpread(true)}>Give them days →</button></span>}</div><div className="roadmap-list">{shown.map(topic=><div className={`roadmap-item${topic.completed?" is-done":""}${group.day===todayDay?" is-today":""}`} key={topic.id}><div className="roadmap-topic-main"><button type="button" className={`topic-number topic-toggle${topic.impTopic?" is-imp":""}`} onClick={()=>toggleTopic(topic)} aria-pressed={!!topic.completed} aria-label={`Mark "${topic.title}" as ${topic.completed?"not completed":"completed"}`} title={topic.completed?"Completed — tap to undo":topic.repeatTopic?(topic.repeatLabel||"Repeating topic"):topic.impTopic?"Imp topic — tap to mark completed":"Tap to mark completed"}>{topic.completed?<CheckCircle2 size={15}/>:topic.repeatTopic?<Repeat size={14}/>:topic.impTopic?<Star size={14}/>:topicNumberOf(topics,topic)}</button><span><strong>{topic.title}</strong><small>{topic.repeatTopic?<span className="imp-badge repeat-badge"><Repeat size={11}/> {topic.repeatLabel||"Repeating topic"}</span>:topic.impTopic?<span className="imp-badge"><Star size={11}/> Imp topic</span>:null}{topic.description||topic.phase||"Personal topic"}</small></span></div><button className="icon-button" title="Edit topic" aria-label={`Edit topic ${topic.title}`} onClick={()=>begin(topic)}><Pencil size={15}/></button><button className="icon-button danger" title="Delete topic" aria-label={`Delete topic ${topic.title}`} onClick={()=>remove(topic)}><Trash2 size={15}/></button></div>)}</div></div>;})}</section>:<div className="empty-state panel"><div className="empty-icon"><BookOpen size={25}/></div><h3>Your roadmap starts here</h3><p>Create a roadmap and add topics, or upload a CSV/Excel file from New roadmap.</p><div className="empty-actions"><Button onClick={()=>begin()}><Plus size={15}/> Add first topic</Button></div></div>}
 {dialog&&(dialog.type==="duration"||dialog.type==="new")&&<Modal title={dialog.type==="duration"?"Change roadmap duration":"Create a new roadmap"} subtitle={dialog.type==="duration"?`Current duration is ${duration} days. Topics can be placed up to Day ${duration}.`:"Name it, connect it to a task, and choose how to follow it. Everything can be changed later."} onClose={()=>setDialog(null)} size="sm">
  <form className="project-form" onSubmit={e=>{e.preventDefault();dialog.type==="duration"?saveDuration():saveNewRoadmap();}}>
   {dialog.type!=="duration"&&<label>Roadmap name *<input required autoFocus value={dialog.name} onChange={e=>setDialog({...dialog,name:e.target.value,error:""})} placeholder="e.g. Learn React" aria-label="Roadmap name"/></label>}
   {dialog.type==="new"&&<div className="new-roadmap-file"><span className="when-label">Have a CSV / Excel file?</span>
    <label className="button secondary file-button"><Upload size={15}/> Upload file instead<input type="file" accept=".csv,.txt,.xlsx,.xls" aria-label="Choose a roadmap CSV or Excel file" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)readFile(f,true);}}/></label>
    <small className="field-hint">Topics will show in a preview first — remove any you do not want, then create.</small>
    <div className="new-roadmap-or"><span>or fill the details below</span></div></div>}
   {dialog.type!=="duration"&&taskOptions.length>0&&<div className="connect-tasks">
    <ConnectTasksDropdown options={taskOptions} selected={dialog.connected||[]} onToggle={name=>setDialog({...dialog,connected:(dialog.connected||[]).includes(name)?dialog.connected.filter(n=>n!==name):[...(dialog.connected||[]),name],error:""})} label="Connect to task(s)" />
    <small className="field-hint">At least one task is needed. Multiple tasks = more topics per day.</small></div>}
   {dialog.type!=="duration"&&<div className="connect-tasks"><MultiSelectMenu label="Weekly off (days with no topics)" options={WEEKLY_OFF_OPTIONS} selected={dialog.skip||[]} onToggle={wd=>setDialog({...dialog,skip:(dialog.skip||[]).includes(wd)?dialog.skip.filter(d=>d!==wd):[...(dialog.skip||[]),wd]})} placeholder="No days off"/>
    <small className="field-hint">Sunday is off by default — change it if you like.</small></div>}
   {dialog.type!=="duration"&&<div className="connect-tasks"><SingleSelectMenu label="How do you want to follow it?" options={followOptions()} value={dialog.follow||"one"} onChange={v=>setDialog({...dialog,follow:v})}/>
    {dialog.follow==="custom"&&<label>Topics per day?<input type="number" min="1" max="12" value={dialog.perDay||2} onChange={e=>setDialog({...dialog,perDay:e.target.value})} aria-label="Topics per day"/></label>}
    {dialog.follow==="slots"&&<small className="field-hint">The more tasks you select above, the more topics advance each day — the next topic in each slot.</small>}
   </div>}

   <label>Duration (days) *<input required autoFocus={dialog.type==="duration"} type="number" min="1" max="365" inputMode="numeric" value={dialog.days} onChange={e=>setDialog({...dialog,days:e.target.value,error:"",confirmShrink:false})} aria-label="Duration in days, 1 to 365"/><small className="field-hint">1 to 365 days. For example 60, 90, 107 or 120.</small></label>
   {dialog.error&&<div className="error-box" role="alert">{dialog.error}</div>}
   <div className="form-actions stack-mobile"><Button variant="secondary" onClick={()=>setDialog(null)}>Cancel</Button><Button type="submit">{dialog.confirmShrink?"Yes, reduce duration":dialog.type==="duration"?"Save duration":"Create roadmap"}</Button></div>
  </form></Modal>}
 {dialog?.type==="delete"&&<Modal title="Delete this topic?" subtitle={dialog.topic.title} onClose={()=>setDialog(null)} size="sm">
  <p>{dialog.topic.repeatTopic?`Only this day\u2019s copy (${dialog.topic.repeatLabel||"repeating topic"}) will be removed — the other days stay. The topic will be removed from the roadmap, along with its daily task if it has not started.`:"The topic will be removed from the roadmap, along with its daily task if it has not started."} Press <b>Undo</b> right after if that was a mistake.</p>
  <div className="form-actions stack-mobile"><Button variant="secondary" onClick={()=>setDialog(null)}>Cancel</Button><Button onClick={confirmRemove}><Trash2 size={15}/> Yes, delete</Button></div></Modal>}
 {dialog?.type==="deleteRoadmap"&&<Modal title="Delete this roadmap?" subtitle={active.name} onClose={()=>setDialog(null)} size="sm">
  <p>This will delete <b>"{active.name}"</b>, its <b>{topics.length}</b> topic{topics.length===1?"":"s"} and their daily tasks. Other roadmaps and your other data will not change. This cannot be undone.</p>
  <label>Type <b>delete</b> to confirm<input value={dialog.confirmText||""} onChange={e=>setDialog({...dialog,confirmText:e.target.value})} placeholder="delete" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Type delete to confirm roadmap deletion"/></label>
  <div className="form-actions stack-mobile"><Button variant="secondary" onClick={()=>setDialog(null)}>Cancel</Button><Button disabled={String(dialog.confirmText||"").trim().toLowerCase()!=="delete"} onClick={confirmDeleteRoadmap}><Trash2 size={15}/> Yes, delete roadmap</Button></div></Modal>}
 {spread&&<SpreadTopicsDialog topics={topics} duration={duration} startDate={state.settings.startDate} skipWeekdays={skipWeekdays} onCancel={()=>setSpread(false)} onApply={applySpread}/>}
</>;
}
