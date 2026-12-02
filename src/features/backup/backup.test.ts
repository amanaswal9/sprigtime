// Tests for backups: exporting, checking a file before import, merge and
// replace imports, and resetting all data.
import { sessionsRepo, settingsRepo, tasksRepo, timerRepo } from "@/services/database/repositories";
import { freshDb } from "@/test/db";
import { DEFAULT_SETTINGS, type SessionRecord } from "@/types";
import { MINUTE } from "@/utils/date";
import { configFromSettings, initialState } from "@/features/timer/engine";
import { MAX_BACKUP_BYTES, backupFilename, createBackup, importBackup, resetAllData, validateBackup } from "./backup";

const T0 = new Date(2026, 10, 30, 9, 0).getTime();

function session(id: string, over: Partial<SessionRecord> = {}): SessionRecord {
  return { id, type: "focus", startedAt: T0, endedAt: T0 + 25 * MINUTE, plannedMs: 25 * MINUTE, actualMs: 25 * MINUTE, outcome: "completed", taskId: null, ...over };
}

beforeEach(async () => {
  await freshDb();
});

// A task, two sessions and non-default settings to back up.
async function seed() {
  const task = await tasksRepo.create({ title: "Report", estimatedSessions: 3 }, T0);
  // Sessions go straight into the database so they keep their fixed ids.
  const d = await import("@/services/database/db").then((m) => m.db());
  await d.sessions.bulkAdd([session("s1", { taskId: task.id }), session("s2", { type: "shortBreak" })]);
  await settingsRepo.save({ ...DEFAULT_SETTINGS, focusMinutes: 40 });
  return task;
}

describe("backup export", () => {
  it("exports every task, session and the settings", async () => {
    await seed();
    const b = await createBackup(T0);
    expect(b.format).toBe("sprigtime-backup");
    expect(b.data.tasks).toHaveLength(1);
    expect(b.data.sessions).toHaveLength(2);
    expect(b.data.settings.focusMinutes).toBe(40);
    expect(backupFilename(T0)).toBe("sprigtime-backup-2026-11-30.json");
  });

  it("round-trips through JSON and validation", async () => {
    await seed();
    const result = validateBackup(JSON.stringify(await createBackup(T0)));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.summary).toMatchObject({ tasks: 1, sessions: 2, hasSettings: true });
  });
});

describe("backup validation", () => {
  it("rejects files that are not backups, without throwing", () => {
    expect(validateBackup("not json")).toMatchObject({ ok: false });
    expect(validateBackup(JSON.stringify({ hello: 1 }))).toMatchObject({ ok: false, errors: ["This is not a Sprigtime backup file."] });
    expect(validateBackup(JSON.stringify({ format: "sprigtime-backup", version: 99, data: {} }))).toMatchObject({ ok: false });
  });

  it("still accepts backups saved under the app's old name", async () => {
    await seed();
    const b = await createBackup(T0);
    const old = JSON.stringify({ ...b, format: "pomodoro-backup" });
    expect(validateBackup(old)).toMatchObject({ ok: true });
  });

  it("reports invalid records precisely", async () => {
    await seed();
    const b = await createBackup(T0);
    (b.data.sessions[0] as unknown as Record<string, unknown>).outcome = "finished";
    (b.data.tasks[0] as unknown as Record<string, unknown>).title = 7;
    const r = validateBackup(JSON.stringify(b));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/Task 1 has invalid title.*Session 1 has invalid outcome/);
  });

  it("rejects duplicate ids", async () => {
    await seed();
    const b = await createBackup(T0);
    b.data.sessions.push({ ...b.data.sessions[0]! });
    expect(validateBackup(JSON.stringify(b)).ok).toBe(false);
  });
});

// Files someone might craft to break the app or sneak data in through an import.
describe("hostile backup files", () => {
  // A real backup as plain JSON, made once per test, then altered by each case.
  let base = "";
  beforeEach(async () => {
    await seed();
    base = JSON.stringify(await createBackup(T0));
  });
  async function backupWith(change: (b: Record<string, any>) => void) {
    const b = JSON.parse(base);
    change(b);
    return JSON.stringify(b);
  }

  it("rejects a file far bigger than any real backup", () => {
    expect(validateBackup(" ".repeat(MAX_BACKUP_BYTES + 1))).toMatchObject({ ok: false });
  });

  it("rejects text longer than the task form allows", async () => {
    expect(validateBackup(await backupWith((b) => (b.data.tasks[0].title = "x".repeat(121))))).toMatchObject({ ok: false });
    expect(validateBackup(await backupWith((b) => (b.data.tasks[0].description = "x".repeat(2001))))).toMatchObject({ ok: false });
    expect(validateBackup(await backupWith((b) => (b.data.sessions[0].id = "x".repeat(101))))).toMatchObject({ ok: false });
  });

  it("rejects impossible counts", async () => {
    expect(validateBackup(await backupWith((b) => (b.data.tasks[0].estimatedSessions = 1e9)))).toMatchObject({ ok: false });
    expect(validateBackup(await backupWith((b) => (b.data.tasks[0].completedSessions = 2.5)))).toMatchObject({ ok: false });
  });

  it("reports empty entries in a list instead of failing on them", async () => {
    const result = validateBackup(await backupWith((b) => b.data.tasks.push(null)));
    expect(result).toEqual({ ok: false, errors: ["Task 2 is not an object."] });
    expect(validateBackup(await backupWith((b) => b.data.sessions.unshift(null)))).toMatchObject({ ok: false });
  });

  it("keeps only the fields the app knows about", async () => {
    const text = await backupWith((b) => {
      b.data.tasks[0].payload = "<img src=x onerror=alert(1)>";
      b.data.sessions[0].extra = { nested: true };
    });
    const result = validateBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.data.tasks[0]).not.toHaveProperty("payload");
    expect(result.backup.data.sessions[0]).not.toHaveProperty("extra");
  });

  it("does not let a __proto__ key change other objects", async () => {
    const text = base.replace('"settings":{', '"settings":{"__proto__":{"polluted":true},');
    expect(text).toContain("__proto__");
    expect(validateBackup(text).ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("backup import", () => {
  it("leaves existing data untouched when the file is invalid", async () => {
    await seed();
    const r = validateBackup("{ broken");
    expect(r.ok).toBe(false);
    expect(await sessionsRepo.count()).toBe(2);
  });

  it("replace mode swaps in the backup's data and settings", async () => {
    await seed();
    const backup = await createBackup(T0);
    await resetAllData();
    await tasksRepo.create({ title: "Will be replaced" });

    const res = await importBackup(backup, "replace");
    expect(res).toEqual({ tasksAdded: 1, sessionsAdded: 2, settingsReplaced: true });
    expect((await tasksRepo.list()).map((t) => t.title)).toEqual(["Report"]);
    expect((await settingsRepo.get()).focusMinutes).toBe(40);
  });

  it("merge mode only adds records that are not there yet and keeps settings", async () => {
    await seed();
    const backup = await createBackup(T0);
    backup.data.sessions.push(session("s3"));
    backup.data.settings = { ...DEFAULT_SETTINGS, focusMinutes: 10 };

    const res = await importBackup(backup, "merge");
    expect(res).toEqual({ tasksAdded: 0, sessionsAdded: 1, settingsReplaced: false });
    expect(await sessionsRepo.count()).toBe(3);
    expect((await settingsRepo.get()).focusMinutes).toBe(40);
  });

  it("detaches the timer from a task that no longer exists after a replace", async () => {
    const task = await seed();
    await timerRepo.save({ ...initialState(configFromSettings(DEFAULT_SETTINGS), () => "x"), taskId: task.id });
    const backup = await createBackup(T0);
    backup.data.tasks = [];
    backup.data.sessions = [];
    await importBackup(backup, "replace");
    expect((await timerRepo.get())?.taskId).toBeNull();
  });

  it("reset erases everything and restores default settings", async () => {
    await seed();
    await resetAllData();
    expect(await sessionsRepo.count()).toBe(0);
    expect(await tasksRepo.list()).toHaveLength(0);
    expect(await settingsRepo.get()).toEqual(DEFAULT_SETTINGS);
    expect((await timerRepo.get())?.status).toBe("idle");
  });
});
