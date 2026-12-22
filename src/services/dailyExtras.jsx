// Daily reminder, streak/calendar maths and weekly auto-backup (fix18).
// Pure helpers are exported so they can be unit-tested without a browser.
import { useEffect, useRef } from "react";
import { showReminder, notificationsSupported, isAndroidTrackerWebView } from "./reminders";
import { addDays, dayDate, localDateString, roadmapDayForDate } from "../utils/dates";

const DAY_NAMES = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
export function weeklyOffDays(state) {
  const found = new Set();
  const collect = value => {
    if (!Array.isArray(value)) return;
    for (const item of value) {
      if (typeof item === "number" && item >= 0 && item <= 6) found.add(item);
      else if (typeof item === "string") {
        const key = item.trim().toLowerCase();
        if (key in DAY_NAMES) found.add(DAY_NAMES[key]);
        else if (/^[0-6]$/.test(key)) found.add(Number(key));
      }
    }
  };
  collect(state?.settings?.weeklyOff); collect(state?.settings?.weeklyOffDays); collect(state?.settings?.offDays);
  for (const roadmap of state?.roadmaps || []) { collect(roadmap?.weeklyOff); collect(roadmap?.weeklyOffDays); collect(roadmap?.offDays); }
  return found.size ? [...found] : [0]; // Sunday off by default, as in the user's plan
}
export const isWeeklyOff = (state, dateString) => weeklyOffDays(state).includes(new Date(`${dateString}T00:00:00`).getDay());

export function dayStatus(state, dateString, todayString = localDateString()) {
  const startDate = state?.settings?.startDate;
  if (!startDate) return { status: "empty", done: 0, total: 0 };
  const day = roadmapDayForDate(startDate, new Date(`${dateString}T00:00:00`));
  const tasks = state.days?.[day]?.tasks || [];
  const done = tasks.filter(t => t.status === "completed").length;
  const off = isWeeklyOff(state, dateString);
  let status;
  if (done > 0) status = "done";
  else if (dateString > todayString) status = off ? "off" : "future";
  else if (dateString === todayString) status = off ? "off" : "today";
  else if (off) status = "off";
  else status = tasks.length ? "missed" : "empty";
  return { status, done, total: tasks.length, day };
}

export function computeStreak(state, todayString = localDateString()) {
  const startDate = state?.settings?.startDate;
  if (!startDate || todayString < startDate) return { current: 0, longest: 0 };
  let current = 0, longest = 0, run = 0;
  for (let date = startDate; date <= todayString; date = addDays(date, 1)) {
    const { status } = dayStatus(state, date, todayString);
    if (status === "done") { run += 1; longest = Math.max(longest, run); }
    else if (status === "off" || status === "empty") { /* weekly off / unscheduled days never break a streak */ }
    else if (date === todayString) { /* today is not over yet */ }
    else run = 0;
    if (date === todayString) current = run;
  }
  return { current, longest };
}

export function monthCalendar(state, year, month, todayString = localDateString()) {
  const first = new Date(year, month, 1);
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push(null);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const dateString = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ dateString, dayOfMonth: d, isToday: dateString === todayString, ...dayStatus(state, dateString, todayString) });
  }
  return cells;
}

export function todayTopicTitle(state, todayString = localDateString()) {
  const startDate = state?.settings?.startDate;
  const day = startDate ? roadmapDayForDate(startDate, new Date(`${todayString}T00:00:00`)) : null;
  const pools = [...(state?.roadmaps || []).map(r => r.topics || []), state?.roadmap || []];
  for (const topics of pools) {
    const hit = topics.find(t => t && (t.date === todayString || (day != null && Number(t.day) === day)));
    if (hit?.title) return hit.title;
  }
  return "";
}

export function dailyReminderContent(state, now = new Date()) {
  const todayString = localDateString(now);
  const day = roadmapDayForDate(state.settings.startDate, now);
  const tasks = state.days?.[day]?.tasks || [];
  const left = tasks.filter(t => t.status !== "completed" && t.status !== "skipped").length;
  const topic = todayTopicTitle(state, todayString);
  if (isWeeklyOff(state, todayString)) {
    return { title: "Weekly off today", body: "Rest day. No study tasks scheduled — enjoy your break." };
  }
  return {
    title: topic ? `Today's topic: ${topic}` : "Today's study reminder",
    body: left ? `${left} task${left === 1 ? "" : "s"} left today. One step at a time.` : "All tasks are done for today. Great work!",
  };
}

// ---- Weekly auto-backup, kept in this browser only (separate from cloud data) ----
export const AUTO_BACKUP_KEY = "job-ready-auto-backup";
export const AUTO_BACKUP_META_KEY = "job-ready-auto-backup-meta";
export function readAutoBackupMeta() {
  try { return JSON.parse(localStorage.getItem(AUTO_BACKUP_META_KEY) || "null"); } catch { return null; }
}
export function autoBackupDue(now = Date.now()) {
  const meta = readAutoBackupMeta();
  return !meta?.at || now - meta.at >= 7 * 86400000;
}
export function saveAutoBackup(state, now = Date.now()) {
  try {
    const text = JSON.stringify(state);
    if (text.length > 4500000) { // browser storage limit; never bloat or break the main data
      localStorage.setItem(AUTO_BACKUP_META_KEY, JSON.stringify({ at: now, ok: false, reason: "too-large", size: text.length }));
      return { ok: false, reason: "too-large" };
    }
    localStorage.setItem(AUTO_BACKUP_KEY, text);
    localStorage.setItem(AUTO_BACKUP_META_KEY, JSON.stringify({ at: now, ok: true, size: text.length }));
    return { ok: true, at: now };
  } catch {
    try { localStorage.setItem(AUTO_BACKUP_META_KEY, JSON.stringify({ at: now, ok: false, reason: "storage-full" })); } catch { /* ignore */ }
    return { ok: false, reason: "storage-full" };
  }
}
export function readAutoBackup() {
  try { return localStorage.getItem(AUTO_BACKUP_KEY); } catch { return null; }
}

const FIRED_KEY = "job-ready-daily-reminder-fired";
export function useDailyExtras(state, active) {
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    if (!active) return undefined;
    const check = async () => {
      const s = stateRef.current;
      if (!s?.settings?.startDate) return;
      // Weekly auto-backup (browser only; manual export stays as it was).
      if (autoBackupDue()) saveAutoBackup(s);
      // Daily reminder at the user's chosen time.
      if (!s.settings.dailyReminderEnabled) return;
      if (isAndroidTrackerWebView() || !notificationsSupported() || Notification.permission !== "granted") return;
      const now = new Date();
      const [hh, mm] = String(s.settings.dailyReminderTime || "09:00").split(":").map(Number);
      if (now.getHours() * 60 + now.getMinutes() < (hh || 0) * 60 + (mm || 0)) return;
      const todayString = localDateString(now);
      const off = isWeeklyOff(s, todayString);
      if (off && (s.settings.dailyReminderOffDays || "skip") === "skip") return;
      const firedKey = `${todayString}|${s.settings.dailyReminderTime || "09:00"}`;
      try { if (localStorage.getItem(FIRED_KEY) === firedKey) return; } catch { /* ignore */ }
      const content = dailyReminderContent(s, now);
      const result = await showReminder(content.title, { body: content.body, tag: "jr-daily-reminder", data: { url: "/daily" } });
      if (result.ok) { try { localStorage.setItem(FIRED_KEY, firedKey); } catch { /* ignore */ } }
    };
    check();
    const id = window.setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", check); };
  }, [active]);
}
