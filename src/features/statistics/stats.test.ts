// Tests for the statistics maths: date ranges, summaries, chart buckets,
// per task totals, streaks and calendar periods.
import type { SessionRecord, Task } from "@/types";
import { MINUTE, addDays, startOfDay } from "@/utils/date";
import {
  byTask,
  elapsedDays,
  percentChange,
  periodTotals,
  previousRange,
  rangeFor,
  series,
  streaks,
  summarise,
  unitFor,
} from "./stats";

// Monday 30 Nov 2026, 15:00 local.
const NOW = new Date(2026, 10, 30, 15, 0).getTime();
// A timestamp a number of local days before NOW, at the given time.
const at = (daysAgo: number, hour: number, min = 0) => {
  const d = new Date(addDays(startOfDay(NOW), -daysAgo));
  d.setHours(hour, min, 0, 0);
  return d.getTime();
};

// Builds a session with a unique id. By default it's a completed 25 minute focus session.
let n = 0;
function s(over: Partial<SessionRecord> & { startedAt: number }): SessionRecord {
  return {
    id: `r${++n}`,
    type: "focus",
    endedAt: over.startedAt + 25 * MINUTE,
    plannedMs: 25 * MINUTE,
    actualMs: 25 * MINUTE,
    outcome: "completed",
    taskId: null,
    ...over,
  };
}

// A week and a bit of mixed sessions that the tests below count against.
const sessions: SessionRecord[] = [
  s({ startedAt: at(0, 9) }),
  s({ startedAt: at(0, 10), taskId: "t1" }),
  s({ startedAt: at(0, 11), outcome: "interrupted", actualMs: 10 * MINUTE }),
  s({ startedAt: at(0, 11, 30), type: "shortBreak", actualMs: 5 * MINUTE, plannedMs: 5 * MINUTE }),
  s({ startedAt: at(1, 23, 50), taskId: "t1" }), // late last night: counts for yesterday
  s({ startedAt: at(2, 8), outcome: "skipped", actualMs: 2 * MINUTE }),
  s({ startedAt: at(3, 8), taskId: "gone" }),
  s({ startedAt: at(10, 8) }),
];

const tasks: Task[] = [
  {
    id: "t1",
    title: "Write report",
    description: "",
    priority: "high",
    status: "open",
    estimatedSessions: 4,
    completedSessions: 2,
    createdAt: 0,
    updatedAt: 0,
    completedAt: null,
  },
];

describe("ranges", () => {
  it("builds local-day ranges for each filter", () => {
    const today = startOfDay(NOW);
    expect(rangeFor("today", NOW, null)).toEqual({ from: today, to: addDays(today, 1) });
    expect(rangeFor("7d", NOW, null).from).toBe(addDays(today, -6));
    expect(rangeFor("30d", NOW, null).from).toBe(addDays(today, -29));
    expect(rangeFor("all", NOW, at(10, 8)).from).toBe(addDays(today, -10));
    expect(rangeFor("all", NOW, null).from).toBe(today);
  });

  it("previous range has the same length and ends where the range starts", () => {
    const r = rangeFor("7d", NOW, null);
    const p = previousRange(r);
    expect(p.to).toBe(r.from);
    expect(p.from).toBe(addDays(r.from, -7));
  });

  it("counts only days that have begun", () => {
    expect(elapsedDays(rangeFor("7d", NOW, null), NOW)).toBe(7);
    expect(elapsedDays(rangeFor("today", NOW, null), NOW)).toBe(1);
  });
});

describe("summaries", () => {
  it("counts only completed focus sessions as Pomodoros and focus time", () => {
    const today = summarise(sessions, rangeFor("today", NOW, null), NOW);
    expect(today.pomodoros).toBe(2);
    expect(today.focusMs).toBe(50 * MINUTE);
    expect(today.interrupted).toBe(1);
    expect(today.breakMs).toBe(5 * MINUTE);
    expect(today.completionRate).toBeCloseTo(2 / 3);
  });

  it("averages daily focus over the days in the range", () => {
    const week = summarise(sessions, rangeFor("7d", NOW, null), NOW);
    // today 2, yesterday 1, 3 days ago 1 => 4 pomodoros, 100 min over 7 days
    expect(week.pomodoros).toBe(4);
    expect(week.skipped).toBe(1);
    expect(week.activeDays).toBe(3);
    expect(week.avgDailyFocusMs).toBeCloseTo((100 * MINUTE) / 7);
  });

  it("assigns a session to the local day it started on", () => {
    const yesterday = { from: addDays(startOfDay(NOW), -1), to: startOfDay(NOW) };
    expect(summarise(sessions, yesterday, NOW).pomodoros).toBe(1);
  });

  it("an empty range is all zeros, not NaN", () => {
    const r = rangeFor("today", NOW, null);
    expect(summarise([], r, NOW)).toMatchObject({ focusMs: 0, pomodoros: 0, avgDailyFocusMs: 0, completionRate: null });
  });
});

describe("series", () => {
  it("chooses bucket sizes by range length", () => {
    expect(unitFor(rangeFor("today", NOW, null))).toBe("hour");
    expect(unitFor(rangeFor("30d", NOW, null))).toBe("day");
    expect(unitFor({ from: addDays(NOW, -200), to: NOW })).toBe("week");
    expect(unitFor({ from: addDays(NOW, -800), to: NOW })).toBe("month");
  });

  it("produces one bucket per day including empty days", () => {
    const b = series(sessions, rangeFor("7d", NOW, null));
    expect(b).toHaveLength(7);
    expect(b.map((x) => x.pomodoros)).toEqual([0, 0, 0, 1, 0, 1, 2]);
    expect(b[6]!.focusMinutes).toBe(50);
  });

  it("produces hourly buckets for today", () => {
    const b = series(sessions, rangeFor("today", NOW, null));
    expect(b).toHaveLength(24);
    expect(b[9]!.pomodoros).toBe(1);
    expect(b[10]!.pomodoros).toBe(1);
    expect(b[11]!.pomodoros).toBe(0); // interrupted
  });
});

describe("per task", () => {
  it("groups focus time by task, naming deleted tasks and unassigned sessions", () => {
    const rows = byTask(sessions, tasks, rangeFor("7d", NOW, null));
    expect(rows[0]).toMatchObject({ taskId: "t1", title: "Write report", pomodoros: 2, estimated: 4 });
    expect(rows.map((r) => r.title).sort()).toEqual(["Deleted task", "No task", "Write report"]);
  });
});

describe("streaks and period totals", () => {
  it("computes current and best streaks", () => {
    // Days with pomodoros: today, yesterday, 3 days ago, 10 days ago
    expect(streaks(sessions, NOW)).toEqual({ current: 2, best: 2 });
  });

  it("keeps the streak alive until the end of today", () => {
    const onlyYesterday = [s({ startedAt: at(1, 9) }), s({ startedAt: at(2, 9) })];
    expect(streaks(onlyYesterday, NOW).current).toBe(2);
    expect(streaks([s({ startedAt: at(2, 9) })], NOW).current).toBe(0);
  });

  it("sums calendar periods with Monday-start weeks", () => {
    const p = periodTotals(sessions, NOW);
    expect(p.today).toBe(50 * MINUTE);
    expect(p.yesterday).toBe(25 * MINUTE);
    expect(p.thisWeek).toBe(50 * MINUTE); // NOW is a Monday
    expect(p.lastWeek).toBe(50 * MINUTE); // yesterday (Sun) + 3 days ago (Fri)
    expect(p.thisMonth).toBe(125 * MINUTE); // 5 Pomodoros in November
  });

  it("percent change handles a zero baseline", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(10, 0)).toBeNull();
  });
});
