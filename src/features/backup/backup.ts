// JSON backup: export, validation and import.
//
// Import never touches existing data until the whole file has been parsed and
// every record validated. The write then happens in a single transaction, so a
// failure leaves the database exactly as it was.
import { configFromSettings, initialState } from "@/features/timer/engine";
import { db } from "@/services/database/db";
import { normaliseSettings } from "@/services/database/repositories";
import { DEFAULT_SETTINGS, type SessionRecord, type Settings, type Task, type TimerState } from "@/types";
import { dayKey } from "@/utils/date";
import { newId } from "@/utils/id";

export const BACKUP_FORMAT = "sprigtime-backup";
// Backups made before the app was called Sprigtime. Same layout, older name.
const OLD_BACKUP_FORMAT = "pomodoro-backup";
export const BACKUP_VERSION = 1;
const MAX_RECORDS = 1_000_000;

// Limits for imported files. A real backup is far below all of them; anything
// bigger is a damaged or hand-made file and could freeze the app. The text
// limits match the task form.
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const MAX_ID = 100;
const MAX_TITLE = 120;
const MAX_DESCRIPTION = 2000;
const MAX_ESTIMATE = 99;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: number;
  data: {
    tasks: Task[];
    sessions: SessionRecord[];
    settings: Settings;
  };
}

export interface BackupSummary {
  tasks: number;
  sessions: number;
  exportedAt: number;
  hasSettings: boolean;
}

export type ValidationResult =
  | { ok: true; backup: Backup; summary: BackupSummary }
  | { ok: false; errors: string[] };

export type ImportMode = "replace" | "merge";

export async function createBackup(now = Date.now()): Promise<Backup> {
  const d = db();
  const [tasks, sessions, row] = await Promise.all([d.tasks.toArray(), d.sessions.toArray(), d.settings.get("app")]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    data: { tasks, sessions, settings: normaliseSettings(row?.value) },
  };
}

export function backupFilename(now = Date.now()): string {
  return `sprigtime-backup-${dayKey(now)}.json`;
}

// ------------------------------------------------------------ validation

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isText = (v: unknown, max: number): v is string => isStr(v) && v.length <= max;
const isCount = (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number => isNum(v) && Number.isInteger(v) && v >= 0 && v <= max;
const oneOf = <T extends string>(v: unknown, values: readonly T[]): v is T => typeof v === "string" && (values as readonly string[]).includes(v);

function taskErrors(t: unknown, i: number): string | null {
  if (!t || typeof t !== "object") return `Task ${i + 1} is not an object.`;
  const x = t as Record<string, unknown>;
  const bad: string[] = [];
  if (!isText(x.id, MAX_ID) || !x.id) bad.push("id");
  if (!isText(x.title, MAX_TITLE)) bad.push("title");
  if (!isText(x.description, MAX_DESCRIPTION)) bad.push("description");
  if (!oneOf(x.priority, ["low", "medium", "high"])) bad.push("priority");
  if (!oneOf(x.status, ["open", "completed"])) bad.push("status");
  if (!isCount(x.estimatedSessions, MAX_ESTIMATE)) bad.push("estimatedSessions");
  if (!isCount(x.completedSessions)) bad.push("completedSessions");
  if (!isNum(x.createdAt)) bad.push("createdAt");
  if (!isNum(x.updatedAt)) bad.push("updatedAt");
  if (!(x.completedAt === null || isNum(x.completedAt))) bad.push("completedAt");
  return bad.length ? `Task ${i + 1} has invalid ${bad.join(", ")}.` : null;
}

function sessionErrors(s: unknown, i: number): string | null {
  if (!s || typeof s !== "object") return `Session ${i + 1} is not an object.`;
  const x = s as Record<string, unknown>;
  const bad: string[] = [];
  if (!isText(x.id, MAX_ID) || !x.id) bad.push("id");
  if (!oneOf(x.type, ["focus", "shortBreak", "longBreak"])) bad.push("type");
  if (!isNum(x.startedAt)) bad.push("startedAt");
  if (!isNum(x.endedAt) || (isNum(x.startedAt) && x.endedAt < x.startedAt)) bad.push("endedAt");
  if (!isNum(x.plannedMs) || x.plannedMs < 0) bad.push("plannedMs");
  if (!isNum(x.actualMs) || x.actualMs < 0) bad.push("actualMs");
  if (!oneOf(x.outcome, ["completed", "interrupted", "skipped"])) bad.push("outcome");
  if (!(x.taskId === null || isText(x.taskId, MAX_ID))) bad.push("taskId");
  return bad.length ? `Session ${i + 1} has invalid ${bad.join(", ")}.` : null;
}

// Copies of a validated record with only the fields the app knows about.
const pickTask = (t: Task): Task => ({
  id: t.id,
  title: t.title,
  description: t.description,
  priority: t.priority,
  status: t.status,
  estimatedSessions: t.estimatedSessions,
  completedSessions: t.completedSessions,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  completedAt: t.completedAt,
});
const pickSession = (s: SessionRecord): SessionRecord => ({
  id: s.id,
  type: s.type,
  startedAt: s.startedAt,
  endedAt: s.endedAt,
  plannedMs: s.plannedMs,
  actualMs: s.actualMs,
  outcome: s.outcome,
  taskId: s.taskId,
});

// Parse and fully validate a backup file's text. Nothing is written.
export function validateBackup(text: string): ValidationResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, errors: ["The file is too large to be a backup from this app."] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["The file is not valid JSON. Choose a backup exported from this app."] };
  }
  if (!raw || typeof raw !== "object") return { ok: false, errors: ["The file does not contain a backup."] };
  const r = raw as Record<string, unknown>;
  if (r.format !== BACKUP_FORMAT && r.format !== OLD_BACKUP_FORMAT) return { ok: false, errors: ["This is not a Sprigtime backup file."] };
  if (!isNum(r.version) || r.version > BACKUP_VERSION) {
    return { ok: false, errors: ["This backup was made by a newer version of the app. Update the app, then import it."] };
  }
  const data = r.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== "object") return { ok: false, errors: ["The backup has no data section."] };
  const tasks = data.tasks;
  const sessions = data.sessions;
  if (!Array.isArray(tasks) || !Array.isArray(sessions)) return { ok: false, errors: ["The backup is missing its task or session list."] };
  if (tasks.length + sessions.length > MAX_RECORDS) return { ok: false, errors: ["The backup is too large to import."] };

  const errors: string[] = [];
  tasks.forEach((t, i) => {
    const e = taskErrors(t, i);
    if (e) errors.push(e);
  });
  sessions.forEach((s, i) => {
    const e = sessionErrors(s, i);
    if (e) errors.push(e);
  });
  // Ids are compared only once every record is known to be a proper object.
  if (errors.length === 0) {
    const dupTask = new Set<string>();
    for (const t of tasks as Task[]) {
      if (dupTask.has(t.id)) errors.push(`Task id "${t.id}" appears twice.`);
      dupTask.add(t.id);
    }
    const dupSession = new Set<string>();
    for (const s of sessions as SessionRecord[]) {
      if (dupSession.has(s.id)) errors.push(`Session id "${s.id}" appears twice.`);
      dupSession.add(s.id);
    }
  }
  if (errors.length) {
    const shown = errors.slice(0, 5);
    if (errors.length > 5) shown.push(`And ${errors.length - 5} more problems.`);
    return { ok: false, errors: shown };
  }

  const hasSettings = !!data.settings && typeof data.settings === "object";
  const backup: Backup = {
    format: BACKUP_FORMAT,
    version: r.version,
    exportedAt: isNum(r.exportedAt) ? r.exportedAt : 0,
    data: {
      // Only the known fields are kept, so nothing unexpected from the file is stored.
      tasks: (tasks as Task[]).map(pickTask),
      sessions: (sessions as SessionRecord[]).map(pickSession),
      settings: hasSettings ? normaliseSettings(data.settings as Partial<Settings>) : DEFAULT_SETTINGS,
    },
  };
  return {
    ok: true,
    backup,
    summary: { tasks: tasks.length, sessions: sessions.length, exportedAt: backup.exportedAt, hasSettings },
  };
}

// ------------------------------------------------------------ import / reset

export interface ImportResult {
  tasksAdded: number;
  sessionsAdded: number;
  settingsReplaced: boolean;
}

// Apply a validated backup.
// - replace: existing tasks, sessions and settings are replaced by the backup's.
// - merge: only records whose id is not already present are added; existing
//   records and settings are left untouched.
// The running timer is kept; if its task no longer exists it is detached.
export async function importBackup(backup: Backup, mode: ImportMode): Promise<ImportResult> {
  const d = db();
  const { tasks, sessions, settings } = backup.data;
  return d.transaction("rw", [d.tasks, d.sessions, d.settings, d.timerState], async () => {
    let tasksAdded = 0;
    let sessionsAdded = 0;
    if (mode === "replace") {
      await Promise.all([d.tasks.clear(), d.sessions.clear()]);
      await d.tasks.bulkAdd(tasks);
      await d.sessions.bulkAdd(sessions);
      await d.settings.put({ key: "app", value: settings });
      tasksAdded = tasks.length;
      sessionsAdded = sessions.length;
    } else {
      const haveTasks = new Set(await d.tasks.toCollection().primaryKeys());
      const haveSessions = new Set(await d.sessions.toCollection().primaryKeys());
      const newTasks = tasks.filter((t) => !haveTasks.has(t.id));
      const newSessions = sessions.filter((s) => !haveSessions.has(s.id));
      await d.tasks.bulkAdd(newTasks);
      await d.sessions.bulkAdd(newSessions);
      tasksAdded = newTasks.length;
      sessionsAdded = newSessions.length;
    }
    const timer = await d.timerState.get("current");
    if (timer?.taskId && !(await d.tasks.get(timer.taskId))) await d.timerState.put({ ...timer, taskId: null });
    return { tasksAdded, sessionsAdded, settingsReplaced: mode === "replace" };
  });
}

// Erase everything and start fresh with default settings.
export async function resetAllData(): Promise<TimerState> {
  const d = db();
  const fresh = initialState(configFromSettings(DEFAULT_SETTINGS), newId);
  await d.transaction("rw", [d.tasks, d.sessions, d.settings, d.timerState], async () => {
    await Promise.all([d.tasks.clear(), d.sessions.clear(), d.settings.clear(), d.timerState.clear()]);
    await d.timerState.put(fresh);
  });
  return fresh;
}
