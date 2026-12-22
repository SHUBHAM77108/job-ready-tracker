import { CalendarDays, CalendarRange, Repeat } from "lucide-react";
import { dayDate, formatDate, roadmapDayForDate } from "../utils/dates";

// Roadmap day number for a calendar date (YYYY-MM-DD) — the data model stores days, the UI works in dates.
export const dayFromDate = (startDate, value) => (value ? roadmapDayForDate(startDate, new Date(`${value}T00:00:00`)) : NaN);

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Repeat patterns for a topic that runs on more than one day. `days` are
// JS weekday numbers (0 = Sunday). "custom" uses the days the user picks.
export const REPEAT_PATTERNS = [
  { value: "every", label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
  { value: "weekdays", label: "Weekdays (Mon–Fri)", days: [1, 2, 3, 4, 5] },
  { value: "weekends", label: "Weekends (Sat–Sun)", days: [0, 6] },
  { value: "sunday", label: "Every Sunday", days: [0] },
  { value: "saturday", label: "Every Saturday", days: [6] },
  { value: "custom", label: "Choose days…", days: null },
];

export const patternLabel = (pattern, customDays = []) => {
  if (pattern === "custom") {
    const days = [...new Set(customDays)].sort((a, b) => a - b);
    if (days.length === 1) return `Every ${WEEKDAY_FULL[days[0]]}`;
    return days.length ? `Every ${days.map(d => WEEKDAY_SHORT[d]).join(", ")}` : "Chosen days";
  }
  return REPEAT_PATTERNS.find(p => p.value === pattern)?.label || "Every day";
};

const weekdayOfDay = (startDate, day) => {
  const d = new Date(`${startDate}T00:00:00`);
  d.setDate(d.getDate() + (day - 1));
  return d.getDay();
};

// Roadmap day numbers a pattern lands on, between startDay and endDay (inclusive).
export function patternDays({ startDate, startDay, endDay, pattern = "every", customDays = [] }) {
  if (!startDate || !(startDay >= 1) || !(endDay >= startDay)) return [];
  const wanted = pattern === "custom"
    ? [...new Set(customDays.map(Number).filter(d => d >= 0 && d <= 6))]
    : (REPEAT_PATTERNS.find(p => p.value === pattern)?.days || [0, 1, 2, 3, 4, 5, 6]);
  if (!wanted.length) return [];
  const days = [];
  for (let day = startDay; day <= endDay; day++) {
    if (wanted.includes(weekdayOfDay(startDate, day))) days.push(day);
  }
  return days;
}

// Validation + numbers for the picker.
// mode "once" = one date, "range" = start..end on a repeat pattern,
// "every" = legacy Daily Tracker repeat (that date through the end of the plan).
export function whenInfo({ startDate, duration, mode, date, endDate, pattern = "every", customDays = [] }) {
  const day = dayFromDate(startDate, date);
  const planStart = dayDate(startDate, 1);
  const planEnd = dayDate(startDate, duration);
  if (mode === "range") {
    const endDay = dayFromDate(startDate, endDate);
    const inPlan = Number.isInteger(day) && Number.isInteger(endDay) && day >= 1 && endDay <= duration && endDay >= day;
    const days = inPlan ? patternDays({ startDate, startDay: day, endDay, pattern, customDays }) : [];
    return { day, endDay, days, valid: inPlan && days.length > 0, count: days.length, planStart, planEnd };
  }
  const valid = Number.isInteger(day) && day >= 1 && day <= duration;
  return { day, endDay: day, days: valid ? [day] : [], valid, count: valid ? (mode === "every" ? duration - day + 1 : 1) : 0, planStart, planEnd };
}

const longDate = value => new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// "When" control.
// - variant "topic" (Add topic): One day (just a date, no heading) or
//   Multiple days (start date, end date and a repeat pattern such as
//   Every Sunday — even when Sunday is a weekly off day for the roadmap).
// - default variant (Add task): pick a date, or repeat every day.
export default function WhenPicker({ mode, onMode, date, onDate, endDate, onEndDate, pattern = "every", onPattern, customDays = [], onCustomDays, startDate, duration, allowEvery = true, label = "When", variant }) {
  const info = whenInfo({ startDate, duration, mode, date, endDate, pattern, customDays });

  if (variant === "topic") {
    const range = mode === "range";
    const hint = !info.valid
      ? range && info.endDay < info.day
        ? "End date must be on or after the start date."
        : range && pattern === "custom" && !customDays.length
          ? "Choose at least one day of the week."
          : range
            ? `No ${patternLabel(pattern, customDays).replace(/^Every /, "")} falls between those dates — widen the dates or change the pattern.`
            : `Pick a date between ${formatDate(info.planStart)} and ${formatDate(info.planEnd)}.`
      : range
        ? `Added on ${info.count} day${info.count === 1 ? "" : "s"} (${patternLabel(pattern, customDays)}): ${formatDate(dayDate(startDate, info.days[0]))} to ${formatDate(dayDate(startDate, info.days[info.days.length - 1]))}. Other topic numbers and dates will not change.`
        : `${longDate(date)} (roadmap day ${info.day}).`;
    const toggleCustom = wd => onCustomDays?.(customDays.includes(wd) ? customDays.filter(d => d !== wd) : [...customDays, wd].sort((a, b) => a - b));
    return <div className="when-picker when-topic">
      {allowEvery && <div className="when-seg" role="radiogroup" aria-label="One day or multiple days">
        <button type="button" role="radio" aria-checked={!range} className={!range ? "on" : ""} onClick={() => onMode("once")}><CalendarDays size={14} /> One day</button>
        <button type="button" role="radio" aria-checked={range} className={range ? "on" : ""} onClick={() => onMode("range")}><CalendarRange size={14} /> Multiple days</button>
      </div>}
      {!range
        ? <label className="when-date">Date
            <input type="date" required min={info.planStart} max={info.planEnd} value={date || ""} onChange={e => onDate(e.target.value)} />
          </label>
        : <>
          <div className="form-two when-range">
            <label className="when-date">Start date
              <input type="date" required min={info.planStart} max={info.planEnd} value={date || ""} onChange={e => onDate(e.target.value)} />
            </label>
            <label className="when-date">End date
              <input type="date" required min={date || info.planStart} max={info.planEnd} value={endDate || ""} onChange={e => onEndDate?.(e.target.value)} />
            </label>
          </div>
          <label className="when-date">Repeat on
            <select value={pattern} onChange={e => onPattern?.(e.target.value)} aria-label="Repeat pattern">
              {REPEAT_PATTERNS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          {pattern === "custom" && <div className="when-days" role="group" aria-label="Choose days of the week">
            {[1, 2, 3, 4, 5, 6, 0].map(wd => <button key={wd} type="button" aria-pressed={customDays.includes(wd)} className={customDays.includes(wd) ? "on" : ""} onClick={() => toggleCustom(wd)}>{WEEKDAY_SHORT[wd]}</button>)}
          </div>}
        </>}
      <small className={`when-hint ${info.valid ? "" : "bad"}`}>{hint}</small>
    </div>;
  }

  const hint = !info.valid
    ? `Pick a date between ${formatDate(info.planStart)} and ${formatDate(info.planEnd)}.`
    : mode === "every"
      ? `Added to ${info.count} day${info.count === 1 ? "" : "s"}: ${formatDate(date)} to ${formatDate(info.planEnd)}, the last day of your ${duration}-day plan.`
      : `${longDate(date)} (roadmap day ${info.day}).`;
  return <div className="when-picker">
    <span className="when-label">{label}</span>
    {allowEvery && <div className="when-seg" role="radiogroup" aria-label={label}>
      <button type="button" role="radio" aria-checked={mode === "once"} className={mode === "once" ? "on" : ""} onClick={() => onMode("once")}><CalendarDays size={14} /> On a date</button>
      <button type="button" role="radio" aria-checked={mode === "every"} className={mode === "every" ? "on" : ""} onClick={() => onMode("every")}><Repeat size={14} /> Every day</button>
    </div>}
    <label className="when-date">{mode === "every" ? "Starting from" : "Date"}
      <input type="date" required min={info.planStart} max={info.planEnd} value={date || ""} onChange={e => onDate(e.target.value)} />
    </label>
    <small className={`when-hint ${info.valid ? "" : "bad"}`}>{hint}</small>
  </div>;
}
