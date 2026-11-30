// Statistics worked out from the recorded sessions. Plain functions, no I/O.
//
// Definitions used everywhere:
// - A Pomodoro is a completed focus session. Interrupted and skipped ones never count.
// - Focus time is the summed actual time of completed focus sessions.
// - A session belongs to the local calendar day on which it started.
import type { SessionRecord, Task } from "@/types";
import { DAY, addDays, addMonths, dayKey, startOfDay, startOfMonth, startOfWeek } from "@/utils/date";

export type RangeKey = "today" | "7d" | "30d" | "all";

export const RANGE_LABEL: Record<RangeKey, string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "All time",
};

export interface DateRange {
  from: number; // inclusive local midnight
  to: number; // exclusive local midnight
}

export const isPomodoro = (s: SessionRecord) => s.type === "focus" && s.outcome === "completed";

// Range for a filter. "all" starts at the first recorded session (or today when there is none).
export function rangeFor(key: RangeKey, now: number, earliest: number | null): DateRange {
  const today = startOfDay(now);
  const to = addDays(today, 1);
  switch (key) {
    case "today":
      return { from: today, to };
    case "7d":
      return { from: addDays(today, -6), to };
    case "30d":
      return { from: addDays(today, -29), to };
    case "all":
      return { from: earliest !== null ? Math.min(startOfDay(earliest), today) : today, to };
  }
}

// The same-length range immediately before `r` (for trend comparison).
export function previousRange(r: DateRange): DateRange {
  const days = Math.round((r.to - r.from) / DAY);
  return { from: addDays(r.from, -days), to: r.from };
}

export function inRange(s: SessionRecord, r: DateRange) {
  return s.startedAt >= r.from && s.startedAt < r.to;
}

// Number of calendar days in the range that have already begun (future days don't dilute averages).
export function elapsedDays(r: DateRange, now: number): number {
  let n = 0;
  for (let d = r.from; d < r.to && d <= now; d = addDays(d, 1)) n++;
  return Math.max(1, n);
}

export interface Summary {
  focusMs: number;
  pomodoros: number;
  interrupted: number;
  skipped: number;
  breakMs: number;
  activeDays: number;
  avgDailyFocusMs: number;
  // Completed focus sessions / all started focus sessions, 0..1; null when none were started.
  completionRate: number | null;
}

export function summarise(sessions: SessionRecord[], r: DateRange, now: number): Summary {
  let focusMs = 0;
  let pomodoros = 0;
  let interrupted = 0;
  let skipped = 0;
  let breakMs = 0;
  let focusStarted = 0;
  const days = new Set<string>();
  for (const s of sessions) {
    if (!inRange(s, r)) continue;
    if (s.type === "focus") {
      focusStarted++;
      if (s.outcome === "completed") {
        pomodoros++;
        focusMs += s.actualMs;
        days.add(dayKey(s.startedAt));
      } else if (s.outcome === "interrupted") interrupted++;
      else skipped++;
    } else if (s.outcome === "completed") {
      breakMs += s.actualMs;
    }
  }
  return {
    focusMs,
    pomodoros,
    interrupted,
    skipped,
    breakMs,
    activeDays: days.size,
    avgDailyFocusMs: focusMs / elapsedDays(r, now),
    completionRate: focusStarted ? pomodoros / focusStarted : null,
  };
}

export interface Bucket {
  start: number;
  label: string;
  focusMinutes: number;
  pomodoros: number;
}

export type BucketUnit = "hour" | "day" | "week" | "month";

// Pick a readable bucket size for a range.
export function unitFor(r: DateRange): BucketUnit {
  const days = Math.round((r.to - r.from) / DAY);
  if (days <= 1) return "hour";
  if (days <= 62) return "day";
  if (days <= 7 * 40) return "week";
  return "month";
}

const hourLabel = (ts: number) => `${String(new Date(ts).getHours()).padStart(2, "0")}:00`;
const dayLabel = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const monthLabel = new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit" });

// Focus minutes and Pomodoros per bucket across the whole range (empty buckets included).
export function series(sessions: SessionRecord[], r: DateRange, unit: BucketUnit = unitFor(r)): Bucket[] {
  const starts: number[] = [];
  const step = (ts: number) =>
    unit === "hour" ? ts + 3_600_000 : unit === "day" ? addDays(ts, 1) : unit === "week" ? addDays(ts, 7) : addMonths(ts, 1);
  const first = unit === "week" ? startOfWeek(r.from) : unit === "month" ? startOfMonth(r.from) : r.from;
  for (let t = first; t < r.to; t = step(t)) starts.push(t);

  const buckets: Bucket[] = starts.map((start) => ({
    start,
    label: unit === "hour" ? hourLabel(start) : unit === "month" ? monthLabel.format(start) : dayLabel.format(start),
    focusMinutes: 0,
    pomodoros: 0,
  }));

  for (const s of sessions) {
    if (!isPomodoro(s) || !inRange(s, r)) continue;
    // Buckets are sorted; find the last bucket starting at or before the session.
    let lo = 0;
    let hi = buckets.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (buckets[mid]!.start <= s.startedAt) lo = mid;
      else hi = mid - 1;
    }
    const b = buckets[lo];
    if (!b) continue;
    b.focusMinutes += s.actualMs / 60_000;
    b.pomodoros += 1;
  }
  for (const b of buckets) b.focusMinutes = Math.round(b.focusMinutes * 10) / 10;
  return buckets;
}

export interface TaskStat {
  taskId: string | null;
  title: string;
  focusMs: number;
  pomodoros: number;
  // Task's estimate, when the task still exists.
  estimated: number | null;
}

// Focus time per task within the range, most first. Sessions without a task are grouped.
export function byTask(sessions: SessionRecord[], tasks: Task[], r: DateRange): TaskStat[] {
  const map = new Map<string, TaskStat>();
  const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const s of sessions) {
    if (!isPomodoro(s) || !inRange(s, r)) continue;
    const key = s.taskId ?? "";
    let st = map.get(key);
    if (!st) {
      const task = s.taskId ? byId.get(s.taskId) : undefined;
      st = {
        taskId: s.taskId,
        title: s.taskId ? (task?.title ?? "Deleted task") : "No task",
        focusMs: 0,
        pomodoros: 0,
        estimated: task ? task.estimatedSessions || null : null,
      };
      map.set(key, st);
    }
    st.focusMs += s.actualMs;
    st.pomodoros += 1;
  }
  return [...map.values()].sort((a, b) => b.focusMs - a.focusMs);
}

// Day streaks: consecutive local days with at least one Pomodoro.
// The current streak still counts if today has none yet but yesterday did.
export function streaks(sessions: SessionRecord[], now: number): { current: number; best: number } {
  const days = new Set<string>();
  for (const s of sessions) if (isPomodoro(s)) days.add(dayKey(s.startedAt));
  if (days.size === 0) return { current: 0, best: 0 };

  const sorted = [...days].sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(`${sorted[i - 1]}T00:00:00`).getTime();
    const cur = new Date(`${sorted[i]}T00:00:00`).getTime();
    run = dayKey(addDays(prev, 1)) === dayKey(cur) ? run + 1 : 1;
    best = Math.max(best, run);
  }

  const today = startOfDay(now);
  let cursor = days.has(dayKey(today)) ? today : addDays(today, -1);
  let current = 0;
  while (days.has(dayKey(cursor))) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, best };
}

export interface PeriodTotals {
  today: number;
  yesterday: number;
  thisWeek: number;
  lastWeek: number;
  thisMonth: number;
  lastMonth: number;
}

// Focus ms for calendar periods around `now` (weeks start Monday).
export function periodTotals(sessions: SessionRecord[], now: number): PeriodTotals {
  const today = startOfDay(now);
  const week = startOfWeek(now);
  const month = startOfMonth(now);
  const ranges: Record<keyof PeriodTotals, DateRange> = {
    today: { from: today, to: addDays(today, 1) },
    yesterday: { from: addDays(today, -1), to: today },
    thisWeek: { from: week, to: addDays(week, 7) },
    lastWeek: { from: addDays(week, -7), to: week },
    thisMonth: { from: month, to: addMonths(month, 1) },
    lastMonth: { from: addMonths(month, -1), to: month },
  };
  const out = { today: 0, yesterday: 0, thisWeek: 0, lastWeek: 0, thisMonth: 0, lastMonth: 0 };
  for (const s of sessions) {
    if (!isPomodoro(s)) continue;
    for (const k of Object.keys(ranges) as (keyof PeriodTotals)[]) {
      if (inRange(s, ranges[k])) out[k] += s.actualMs;
    }
  }
  return out;
}

// Percentage change, or null when there is no baseline.
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
