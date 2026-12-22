import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Bell, BellOff, BookMarked, Menu } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, firebaseEnabled } from "./firebase";
import { logout } from "./services/authService";
import { remindersActive } from "./services/reminders";
import SpecialNotes from "./components/SpecialNotes";
import { retargetTopicTasks, stateSizeKB } from "./services/scheduling";
import { useAuth } from "./hooks/useAuth";
import { useTracker } from "./hooks/useTrackerChunked";
import Sidebar from "./components/Sidebar";
import BottomNav from "./components/BottomNav";
import SplashScreen from "./components/SplashScreen";
import { useReminders } from "./hooks/useReminders";
import { useDailyExtras } from "./services/dailyExtras.jsx";
import ProfileMenu from "./components/ProfileMenu";
import Button from "./components/Button";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import DailyTracker from "./pages/DailyTracker";
import Roadmap from "./pages/Roadmap";
import Projects from "./pages/Projects";
import Applications from "./pages/Applications";
import Resources from "./pages/Resources";
import Settings from "./pages/Settings";
import Analytics from "./pages/Analytics";
import History from "./pages/History";
import WidgetPage from "./pages/WidgetPage";
import NativeSsoCallback from "./pages/NativeSsoCallback";
import { localDateString, roadmapDayForDate } from "./utils/dates";
import { loadLocalState } from "./services/storage";

const SPLASH_MIN_MS=900,SPLASH_FADE_MS=450;

export default function App() {
 const {user,setUser,loading:authLoading}=useAuth();
 const [demoUser,setDemoUser]=useState(null);
 const effectiveUser=user||demoUser;
 const {state,update,loading:stateLoading,syncError}=useTracker(effectiveUser);
 useReminders(state,!!effectiveUser&&!stateLoading);
 useDailyExtras(state,!!effectiveUser&&!stateLoading);
 // Splash lifecycle: visible from the first paint until auth state is known (and, when signed in, the tracker data has loaded).
 // SPLASH_MIN_MS only stops a sub-second flash; the real signal is `appReady`. It plays on start-up / full reload (and while
 // data loads after a sign-in), never on route changes.
 const appReady=!authLoading&&(!effectiveUser||!stateLoading);
 const [minShown,setMinShown]=useState(false);
 const [splashGone,setSplashGone]=useState(false);
 useEffect(()=>{const t=window.setTimeout(()=>setMinShown(true),SPLASH_MIN_MS);return()=>window.clearTimeout(t);},[]);
 const splashReady=appReady&&minShown;
 useEffect(()=>{if(!splashReady){setSplashGone(false);return undefined;}const t=window.setTimeout(()=>setSplashGone(true),SPLASH_FADE_MS);return()=>window.clearTimeout(t);},[splashReady]);
 const splashVisible=!splashReady||!splashGone;
 const withSplash=node=><>{node}{splashVisible&&<SplashScreen leaving={splashReady} label={authLoading?"Starting up…":"Loading your workspace…"}/>}</>;
 const [selectedDay,setSelectedDay]=useState(1);
 const [mobileOpen,setMobileOpen]=useState(false);
 const [notesOpen,setNotesOpen]=useState(false);
 const [todayKey,setTodayKey]=useState(()=>localDateString());
 useEffect(()=>{const tick=()=>{const k=localDateString();setTodayKey(prev=>prev===k?prev:k);};const id=window.setInterval(tick,30000);document.addEventListener("visibilitychange",tick);return()=>{window.clearInterval(id);document.removeEventListener("visibilitychange",tick);};},[]);
 const search=""; // the top search box was removed; pages that accept a search filter simply get an empty one
 const [toast,setToast]=useState(null);
 const [themeMode,setThemeMode]=useState(()=>{try{const saved=localStorage.getItem("job-ready-theme");return ["system","light","dark"].includes(saved)?saved:"system";}catch{return "system";}});
 const [systemDark,setSystemDark]=useState(()=>window.matchMedia?.("(prefers-color-scheme: dark)").matches||false);
 const [backupDismissed,setBackupDismissed]=useState(()=>{try{return Date.now()-Number(localStorage.getItem("job-ready-backup-reminder-dismissed")||0)<7*86400000;}catch{return false;}});
 const dark=themeMode==="system"?systemDark:themeMode==="dark";
 const setDark=value=>setThemeMode(value?"dark":"light");
 const location=useLocation(),navigate=useNavigate();
 useEffect(()=>{document.documentElement.dataset.theme=dark?"dark":"light";try{localStorage.setItem("job-ready-theme",themeMode);}catch{}document.querySelectorAll('meta[name="theme-color"]').forEach(meta=>{meta.content=dark?"#101916":"#0b7a5b";});},[dark,themeMode]);
 useEffect(()=>{const media=window.matchMedia("(prefers-color-scheme: dark)");const onChange=e=>setSystemDark(e.matches);media.addEventListener?.("change",onChange);return()=>media.removeEventListener?.("change",onChange);},[]);
 useEffect(()=>{const fn=()=>setDemoUser({uid:"local-demo",email:"local-demo@jobready.local",displayName:"Local demo",isDemo:true});window.addEventListener("job-ready-demo-login",fn);return()=>window.removeEventListener("job-ready-demo-login",fn);},[]);
 useEffect(()=>{const today=roadmapDayForDate(state.settings.startDate);setSelectedDay(Math.max(1,Math.min(Number(state.settings.durationDays)||60,today)));},[effectiveUser?.uid,state.settings.startDate,state.settings.durationDays,todayKey]);
 const flash=message=>{setToast({message,undo:state.undoItem||null});window.clearTimeout(flash.timer);flash.timer=window.setTimeout(()=>setToast(null),6500);};
 if(location.pathname==="/auth/native")return <NativeSsoCallback/>;
 const undo=()=>{const item=state.undoItem;if(!item)return;update(s=>{const next={...s,undoItem:null};if(item.type==="roadmap"){next.roadmap=[...s.roadmap,item.item];if(item.roadmapId)next.roadmaps=(s.roadmaps||[]).map(r=>r.id===item.roadmapId?{...r,topics:[...(r.topics||[]),item.item]}:r);if(item.tasks?.length){const days={...s.days};for(const entry of item.tasks){days[entry.day]={...(days[entry.day]||{}),tasks:[...(days[entry.day]?.tasks||[]),entry.item]};}next.days=days;}}if(item.type==="roadmapDays"){const back=t=>Object.prototype.hasOwnProperty.call(item.prev,t.id)?{...t,day:item.prev[t.id]}:t;next.roadmaps=(s.roadmaps||[]).map(r=>r.id===item.roadmapId?{...r,topics:(r.topics||[]).map(back)}:r);if(s.activeRoadmapId===item.roadmapId)next.roadmap=(s.roadmap||[]).map(back);next.days=retargetTopicTasks(s.days,item.prev);}if(item.type==="project")next.projects=[item.item,...s.projects];if(item.type==="application")next.applications=[item.item,...s.applications];if(item.type==="tasks"){const days={...s.days};for(const entry of item.items||[]){days[entry.day]={...(days[entry.day]||{}),tasks:[...(days[entry.day]?.tasks||[]),entry.item]};}next.days=days;}if(item.type==="task"){const day=item.day;next.days={...s.days,[day]:{...(s.days[day]||{}),tasks:[...(s.days[day]?.tasks||[]),item.item]}};}return next;});setToast(null);};
 const signOut=async()=>{if(firebaseEnabled&&auth)await logout();else setDemoUser(null);};
 const actualToday=roadmapDayForDate(state.settings.startDate);
 useEffect(()=>{if(!effectiveUser)return;const handler=()=>{const n=roadmapDayForDate(state.settings.startDate);setSelectedDay(Math.max(1,Math.min(Number(state.settings.durationDays)||60,n)));};window.addEventListener("job-ready-go-today",handler);return()=>window.removeEventListener("job-ready-go-today",handler);},[effectiveUser?.uid,state.settings.startDate,state.settings.durationDays]);
 if(authLoading)return withSplash(null);
 if(!effectiveUser)return withSplash(<AuthPage/>);
 if(stateLoading)return withSplash(null);
 if(location.pathname==="/widget")return withSplash(<WidgetPage state={state}/>);
 const titleMap={"/":"Overview","/daily":"Daily tracker","/roadmap":"Learning roadmap","/projects":"Projects","/applications":"Job applications","/resources":"Timetable & resources","/settings":"Settings","/analytics":"Analytics","/history":"Activity history"};
 const routeTitle=titleMap[location.pathname]||"Workspace";
 const bellOn=remindersActive(state.settings);
 const sizeKB=stateSizeKB(state);
 const lastExport=(()=>{try{return Number(localStorage.getItem("job-ready-last-export")||0);}catch{return 0;}})();
 const planStartMs=Date.parse(state.settings.startDate||"");const planAgeDays=Number.isFinite(planStartMs)?(Date.now()-planStartMs)/86400000:0;const backupDue=!backupDismissed&&planAgeDays>=7&&(!lastExport||Date.now()-lastExport>7*86400000);
 const dismissBackup=()=>{try{localStorage.setItem("job-ready-backup-reminder-dismissed",String(Date.now()));}catch{}setBackupDismissed(true);};
 return withSplash(<div className="app-shell">
 <Sidebar mobileOpen={mobileOpen} onNavigate={()=>setMobileOpen(false)} roadmapCount={state.roadmap.length} projectCount={state.projects.length}/>
 <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" onClick={()=>setMobileOpen(true)} aria-label="Open menu"><Menu size={20}/></button><div className="breadcrumbs">Workspace <span>›</span> <strong>{routeTitle}</strong></div></div><div className="topbar-actions"><button className="icon-button special-notes-button" title="Special notes" aria-label={`Special notes${(state.specialNotes||[]).length?`, ${(state.specialNotes||[]).length} saved`:""}`} onClick={()=>setNotesOpen(true)}><BookMarked size={18}/>{(state.specialNotes||[]).length>0&&<span className="sn-count">{(state.specialNotes||[]).length}</span>}</button><button className={`icon-button bell-button ${bellOn?"is-on":"is-off"}`} title={bellOn?"Reminders are on":"Reminders are off — open settings"} aria-label={bellOn?"Reminders are on. Open reminder settings":"Reminders are off. Open reminder settings"} onClick={()=>navigate("/settings")}>{bellOn?<Bell size={18}/>:<BellOff size={18}/>}</button><ProfileMenu user={effectiveUser} onLogout={signOut}/></div></header>
 {notesOpen&&<SpecialNotes state={state} update={update} flash={flash} onClose={()=>setNotesOpen(false)}/>}
 <div className="page-content">{syncError&&<div className="sync-warning" role="alert">{syncError}</div>}{sizeKB>92160&&<div className="sync-warning" role="alert">Your data is very large ({Math.round(sizeKB/1024)} MB). The cloud sync limit is 100 MB — beyond that, data will not save to the cloud. <button className="link-button" onClick={()=>navigate("/settings")}>Export a backup from Settings</button></div>}{backupDue&&sizeKB<=92160&&["/","/settings"].includes(location.pathname)&&<div className="notice-box backup-reminder">It has been over a week since your last backup export. <button className="link-button" onClick={()=>navigate("/settings")}>Settings → Export JSON backup</button><button className="link-button" onClick={dismissBackup} aria-label="Dismiss backup reminder">Not now</button></div>}{toast&&<div className="toast"><span>{toast.message}</span>{state.undoItem&&<button onClick={undo}>Undo</button>}<button aria-label="Dismiss" onClick={()=>setToast(null)}>×</button></div>}{state.undoItem&&!toast&&<div className="toast"><span>Item removed.</span><button onClick={undo}>Undo</button><button aria-label="Dismiss" onClick={()=>update(s=>({...s,undoItem:null}))}>×</button></div>}
 <Routes>
 <Route path="/" element={<Dashboard state={state} update={update} flash={flash} selectedDay={selectedDay} setSelectedDay={setSelectedDay} navigate={navigate}/>}/>
 <Route path="/daily" element={<DailyTracker state={state} update={update} selectedDay={selectedDay} setSelectedDay={setSelectedDay} flash={flash} search={search}/>}/>
 <Route path="/roadmap" element={<Roadmap state={state} update={update} selectedDay={selectedDay} setSelectedDay={setSelectedDay} flash={flash} search={search} navigate={navigate}/>}/>
 <Route path="/projects" element={<Projects state={state} update={update} flash={flash} search={search}/>}/>
 <Route path="/applications" element={<Applications state={state} update={update} flash={flash} search={search}/>}/>
 <Route path="/resources" element={<Resources state={state} update={update} selectedDay={selectedDay} flash={flash}/>}/>
 <Route path="/settings" element={<Settings state={state} update={update} user={effectiveUser} flash={flash} dark={dark} themeMode={themeMode} setThemeMode={setThemeMode}/>}/>
 <Route path="/analytics" element={<Analytics state={state} setSelectedDay={setSelectedDay} navigate={navigate}/>}/>
 <Route path="/history" element={<History state={state} setSelectedDay={setSelectedDay} navigate={navigate}/>}/>
 <Route path="*" element={<Navigate to="/" replace/>}/>
 </Routes>
 <footer className="footer">Made for steady progress <span>•</span> Your next opportunity starts today.</footer></div></main><BottomNav menuOpen={mobileOpen} onMore={()=>setMobileOpen(true)}/></div>);
}
