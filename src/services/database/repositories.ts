import {
  DEFAULT_SETTINGS,
  type Priority,
  type SessionRecord,
  type SessionType,
  type Settings,
  type Task,
  type TimerState,
} from "@/types";
import { newId } from "@/utils/id";
import { db } from "./db";

// ---------------------------------------------------------------- settings

// Fill missing keys from defaults (older saves, partial imports) and drop unknown ones.
export function normaliseSettings(raw: Partial<Settings> | undefined | null): Settings {
  const out = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== "object") return out;
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const v = raw[key];
    if (v !== undefined && typeof v === typeof DEFAULT_SETTINGS[key]) {
      (out as Record<string, unknown>)[key] = v;
    }
  }
  return out;
}

export const settingsRepo = {
  async get(): Promise<Settings> {
    const row = await db().settings.get("app");
    return normaliseSettings(row?.value);
  },
  async save(value: Settings): Promise<void> {
    await db().settings.put({ key: "app", value });
  },
};

// ---------------------------------------------------------------- tasks

export interface TaskInput {
  title: string;
  description?: string;
  priority?: Priority;
  estimatedSessions?: number;
}

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

// Open tasks first, then by priority, then newest first.
export function compareTasks(a: Task, b: Task): number {
  if (a.status !== b.status) return a.status === "open" ? -1 : 1;
  if (a.status === "completed") return (b.completedAt ?? 0) - (a.completedAt ?? 0);
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.createdAt - a.createdAt;
}

function cleanEstimate(n: number | undefined): number {
  return Number.isFinite(n) ? Math.max(0, Math.min(99, Math.round(n as number))) : 0;
}

export const tasksRepo = {
  async list(): Promise<Task[]> {
    const all = await db().tasks.toArray();
    return all.sort(compareTasks);
  },
  get(id: string) {
    return db().tasks.get(id);
  },
  async create(input: TaskInput, now = Date.now()): Promise<Task> {
    const title = input.title.trim();
    if (!title) throw new Error("A task needs a title.");
    const task: Task = {
      id: newId(),
      title,
      description: (input.description ?? "").trim(),
      priority: input.priority ?? "medium",
      status: "open",
      estimatedSessions: cleanEstimate(input.estimatedSessions),
      completedSessions: 0,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    await db().tasks.add(task);
    return task;
  },
  async update(id: string, patch: Partial<TaskInput>, now = Date.now()): Promise<Task> {
    return db().transaction("rw", db().tasks, async () => {
      const cur = await db().tasks.get(id);
      if (!cur) throw new Error("That task no longer exists.");
      const next: Task = {
        ...cur,
        title: patch.title !== undefined ? patch.title.trim() || cur.title : cur.title,
        description: patch.description !== undefined ? patch.description.trim() : cur.description,
        priority: patch.priority ?? cur.priority,
        estimatedSessions: patch.estimatedSessions !== undefined ? cleanEstimate(patch.estimatedSessions) : cur.estimatedSessions,
        updatedAt: now,
      };
      await db().tasks.put(next);
      return next;
    });
  },
  async setCompleted(id: string, completed: boolean, now = Date.now()): Promise<Task> {
    return db().transaction("rw", db().tasks, async () => {
      const cur = await db().tasks.get(id);
      if (!cur) throw new Error("That task no longer exists.");
      const next: Task = {
        ...cur,
        status: completed ? "completed" : "open",
        completedAt: completed ? now : null,
        updatedAt: now,
      };
      await db().tasks.put(next);
      return next;
    });
  },
  // Delete a task. Its past sessions are kept (statistics stay accurate) and
  // shown as "Deleted task"; the timer is detached from it if it was active.
  async remove(id: string): Promise<void> {
    await db().transaction("rw", db().tasks, db().timerState, async () => {
      await db().tasks.delete(id);
      const t = await db().timerState.get("current");
      if (t && t.taskId === id) await db().timerState.put({ ...t, taskId: null });
    });
  },
};

// ---------------------------------------------------------------- sessions

export interface SessionQuery {
  from?: number; // inclusive, epoch ms
  to?: number; // exclusive
  type?: SessionType;
}

export const sessionsRepo = {
  // Sessions whose start falls in [from, to), newest first. Uses the startedAt index.
  async list(q: SessionQuery = {}): Promise<SessionRecord[]> {
    const from = q.from ?? 0;
    const to = q.to ?? Number.MAX_SAFE_INTEGER;
    let rows: SessionRecord[];
    if (q.type) {
      rows = await db().sessions.where("[type+startedAt]").between([q.type, from], [q.type, to], true, false).toArray();
    } else {
      rows = await db().sessions.where("startedAt").between(from, to, true, false).toArray();
    }
    return rows.sort((a, b) => b.startedAt - a.startedAt);
  },
  async earliestStart(): Promise<number | null> {
    const first = await db().sessions.orderBy("startedAt").first();
    return first?.startedAt ?? null;
  },
  count() {
    return db().sessions.count();
  },
};

// ---------------------------------------------------------------- timer

export const timerRepo = {
  get(): Promise<TimerState | undefined> {
    return db().timerState.get("current");
  },
  async save(state: TimerState): Promise<void> {
    await db().timerState.put(state);
  },

  // Atomically move the timer from `prev` to `next` and store the session
  // records the transition produced.
  //
  // Duplicate protection, two layers:
  // 1. If the stored timer is no longer on `prev.sessionId`, another path
  //    (a racing tick, a second window) already advanced it: nothing is written.
  // 2. A record whose id already exists is never written twice, and a task's
  //    completed-session count is only incremented for a newly stored record.
  //
  // Returns false when the transition was stale and discarded.
  async commit(prev: TimerState, next: TimerState, records: SessionRecord[]): Promise<boolean> {
    const d = db();
    return d.transaction("rw", d.timerState, d.sessions, d.tasks, async () => {
      const stored = await d.timerState.get("current");
      if (stored && stored.sessionId !== prev.sessionId) return false;
      for (const rec of records) {
        if (await d.sessions.get(rec.id)) continue;
        await d.sessions.add(rec);
        if (rec.outcome === "completed" && rec.type === "focus" && rec.taskId) {
          const task = await d.tasks.get(rec.taskId);
          if (task) await d.tasks.put({ ...task, completedSessions: task.completedSessions + 1, updatedAt: rec.endedAt });
        }
      }
      await d.timerState.put(next);
      return true;
    });
  },
};
