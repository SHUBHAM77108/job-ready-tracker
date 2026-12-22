import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Flame, Trophy } from "lucide-react";
import { computeStreak, monthCalendar } from "../services/dailyExtras.jsx";
import { localDateString } from "../utils/dates";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export default function StreakCalendar({ state, setSelectedDay, navigate }) {
  const today = localDateString();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() }; });
  const streak = useMemo(() => computeStreak(state, today), [state, today]);
  const cells = useMemo(() => monthCalendar(state, cursor.year, cursor.month, today), [state, cursor, today]);
  const move = delta => setCursor(c => { const d = new Date(c.year, c.month + delta, 1); return { year: d.getFullYear(), month: d.getMonth() }; });
  const openDay = cell => {
    if (!cell?.day) return;
    const duration = Number(state.settings.durationDays) || 60;
    if (cell.day < 1 || cell.day > duration) return;
    setSelectedDay(cell.day); navigate("/daily");
  };
  return <section className="panel streak-panel streak-compact">
    <div className="streak-compact-head">
      <h2>Study streak</h2>
      <div className="streak-stats">
        <div className="streak-stat"><Flame size={18} /><strong>{streak.current}</strong><span>day{streak.current === 1 ? "" : "s"} in a row</span></div>
        <div className="streak-stat"><Trophy size={18} /><strong>{streak.longest}</strong><span>longest streak</span></div>
      </div>
      <button type="button" className="streak-toggle" aria-expanded={open}
        aria-label={open ? "Hide calendar" : "Show calendar"} onClick={() => setOpen(o => !o)}>
        <span>{open ? "Hide calendar" : "Show calendar"}</span>
        <ChevronDown size={18} className={open ? "streak-arrow is-open" : "streak-arrow"} />
      </button>
    </div>
    {open && <div className="streak-cal-wrap">
      <p className="streak-note">Weekly off days never break your streak.</p>
      <div className="streak-cal-head">
        <button type="button" className="icon-button" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
        <strong>{MONTHS[cursor.month]} {cursor.year}</strong>
        <button type="button" className="icon-button" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={16} /></button>
      </div>
      <div className="streak-cal" role="grid" aria-label={`${MONTHS[cursor.month]} ${cursor.year} study calendar`}>
        {["Su","Mo","Tu","We","Th","Fr","Sa"].map(d => <span key={d} className="streak-dow">{d}</span>)}
        {cells.map((cell, i) => cell
          ? <button type="button" key={cell.dateString} onClick={() => openDay(cell)}
              className={`streak-day st-${cell.status}${cell.isToday ? " is-today" : ""}`}
              title={`${cell.dateString} · ${cell.status === "done" ? `${cell.done}/${cell.total} tasks done` : cell.status}`}
              aria-label={`${cell.dateString}, ${cell.status}`}>{cell.dayOfMonth}</button>
          : <span key={`blank-${i}`} className="streak-day is-blank" />)}
      </div>
      <div className="streak-legend">
        <span><i className="lg-done" /> Done</span><span><i className="lg-missed" /> Missed</span>
        <span><i className="lg-off" /> Weekly off</span><span><i className="lg-today" /> Today</span>
      </div>
    </div>}
  </section>;
}
