// Tests for the database layer: settings, tasks, session queries and the
// atomic timer commit that stops a session being recorded twice.
import { configFromSettings, initialState, reconcile, start } from "@/features/timer/engine";
import { DEFAULT_SETTINGS, type SessionRecord } from "@/types";
import { MINUTE } from "@/utils/date";
import { freshDb } from "@/test/db";
import { normaliseSettings, sessionsRepo, settingsRepo, tasksRepo, timerRepo } from "./repositories";

const T0 = new Date(2026, 10, 30, 9, 0).getTime();
const cfg = configFromSettings(DEFAULT_SETTINGS);
// Predictable ids for timer sessions.
const idGen = () => {
  let n = 0;
  return () => `id-${++n}`;
};

function rec(over: Partial<SessionRecord>): SessionRecord {
  return {
    id: crypto.randomUUID(),
    type: "focus",
    startedAt: T0,
    endedAt: T0 + 25 * MINUTE,
    plannedMs: 25 * MINUTE,
    actualMs: 25 * MINUTE,
    outcome: "completed",
    taskId: null,
    ...over,
  };
}

beforeEach(async () => {
  await freshDb();
});

describe("settings repository", () => {
  it("returns defaults when nothing is saved", async () => {
    expect(await settingsRepo.get()).toEqual(DEFAULT_SETTINGS);
  });

  it("saves and reads back settings", async () => {
    await settingsRepo.save({ ...DEFAULT_SETTINGS, focusMinutes: 50, theme: "dark" });
    expect(await settingsRepo.get()).toMatchObject({ focusMinutes: 50, theme: "dark" });
  });

  it("fills missing keys and ignores wrong types and unknown keys", () => {
    const s = normaliseSettings({ focusMinutes: 30, volume: "loud" as unknown as number, bogus: 1 } as never);
    expect(s.focusMinutes).toBe(30);
    expect(s.volume).toBe(DEFAULT_SETTINGS.volume);
    expect(s).not.toHaveProperty("bogus");
  });
});

describe("tasks repository", () => {
  it("creates, edits, completes, reopens and deletes a task", async () => {
    const t = await tasksRepo.create({ title: "  Write report ", priority: "high", estimatedSessions: 3 }, T0);
    expect(t).toMatchObject({ title: "Write report", status: "open", estimatedSessions: 3, completedSessions: 0 });

    const edited = await tasksRepo.update(t.id, { description: "Q4 numbers", estimatedSessions: 5 }, T0 + 1);
    expect(edited).toMatchObject({ description: "Q4 numbers", estimatedSessions: 5, updatedAt: T0 + 1 });

    const done = await tasksRepo.setCompleted(t.id, true, T0 + 2);
    expect(done).toMatchObject({ status: "completed", completedAt: T0 + 2 });

    const reopened = await tasksRepo.setCompleted(t.id, false, T0 + 3);
    expect(reopened).toMatchObject({ status: "open", completedAt: null });

    await tasksRepo.remove(t.id);
    expect(await tasksRepo.get(t.id)).toBeUndefined();
  });

  it("rejects an empty title", async () => {
    await expect(tasksRepo.create({ title: "   " })).rejects.toThrow(/title/);
  });

  it("lists open tasks by priority before completed ones", async () => {
    const low = await tasksRepo.create({ title: "low", priority: "low" }, T0);
    const high = await tasksRepo.create({ title: "high", priority: "high" }, T0 + 1);
    const done = await tasksRepo.create({ title: "done", priority: "high" }, T0 + 2);
    await tasksRepo.setCompleted(done.id, true, T0 + 3);
    expect((await tasksRepo.list()).map((t) => t.id)).toEqual([high.id, low.id, done.id]);
  });

  it("deleting the active task detaches it from the timer", async () => {
    const t = await tasksRepo.create({ title: "x" }, T0);
    await timerRepo.save({ ...initialState(cfg, idGen()), taskId: t.id });
    await tasksRepo.remove(t.id);
    expect((await timerRepo.get())?.taskId).toBeNull();
  });
});

describe("sessions repository", () => {
  it("queries by date range and type, newest first", async () => {
    // freshDb hands back the database, so sessions can be added with fixed ids.
    const d = await freshDb();
    await d.sessions.bulkAdd([
      rec({ id: "a", startedAt: T0 }),
      rec({ id: "b", startedAt: T0 + 60 * MINUTE, type: "shortBreak" }),
      rec({ id: "c", startedAt: T0 + 120 * MINUTE }),
      rec({ id: "old", startedAt: T0 - 7 * 24 * 60 * MINUTE }),
    ]);
    expect((await sessionsRepo.list({ from: T0 })).map((s) => s.id)).toEqual(["c", "b", "a"]);
    expect((await sessionsRepo.list({ from: T0, type: "focus" })).map((s) => s.id)).toEqual(["c", "a"]);
    expect((await sessionsRepo.list({ from: T0, to: T0 + 60 * MINUTE })).map((s) => s.id)).toEqual(["a"]);
    expect(await sessionsRepo.earliestStart()).toBe(T0 - 7 * 24 * 60 * MINUTE);
  });
});

describe("timer repository: atomic commit", () => {
  it("stores the completed session, advances the timer and credits the task", async () => {
    const task = await tasksRepo.create({ title: "Deep work" }, T0);
    const id = idGen();
    const prev = { ...start({ ...initialState(cfg, id), taskId: task.id }, T0).state };
    await timerRepo.save(prev);

    const tr = reconcile(prev, cfg, T0 + 25 * MINUTE, id);
    const recs = tr.effects.flatMap((e) => (e.kind === "record" ? [e.session] : []));
    expect(await timerRepo.commit(prev, tr.state, recs)).toBe(true);

    expect(await sessionsRepo.count()).toBe(1);
    expect((await timerRepo.get())?.type).toBe("shortBreak");
    expect((await tasksRepo.get(task.id))?.completedSessions).toBe(1);
  });

  it("refuses a stale second completion of the same session (no duplicates)", async () => {
    const task = await tasksRepo.create({ title: "Deep work" }, T0);
    const id = idGen();
    const prev = start({ ...initialState(cfg, id), taskId: task.id }, T0).state;
    await timerRepo.save(prev);

    // Two paths (e.g. resume event and UI tick) both see the session as due.
    const a = reconcile(prev, cfg, T0 + 25 * MINUTE, id);
    const b = reconcile(prev, cfg, T0 + 25 * MINUTE + 100, id);
    const recsOf = (t: typeof a) => t.effects.flatMap((e) => (e.kind === "record" ? [e.session] : []));

    const [ra, rb] = await Promise.all([timerRepo.commit(prev, a.state, recsOf(a)), timerRepo.commit(prev, b.state, recsOf(b))]);
    expect([ra, rb].sort()).toEqual([false, true]);
    expect(await sessionsRepo.count()).toBe(1);
    expect((await tasksRepo.get(task.id))?.completedSessions).toBe(1);
  });

  it("never stores the same record id twice", async () => {
    const id = idGen();
    const prev = initialState(cfg, id);
    await timerRepo.save(prev);
    const r = rec({ id: "same" });
    await timerRepo.commit(prev, prev, [r]);
    await timerRepo.commit(prev, prev, [r]);
    expect(await sessionsRepo.count()).toBe(1);
  });
});
