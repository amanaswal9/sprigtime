import Dexie, { type Table } from "dexie";
import type { SessionRecord, Settings, Task, TimerState } from "@/types";

export interface SettingsRow {
  key: "app";
  value: Settings;
}

// IndexedDB schema. To change it, add a new `this.version(n + 1)` block with the
// new `stores()` definition and an `upgrade()` that migrates existing rows.
// Never edit an existing version block: users' databases were created from it.
export class SprigtimeDB extends Dexie {
  tasks!: Table<Task, string>;
  sessions!: Table<SessionRecord, string>;
  settings!: Table<SettingsRow, string>;
  timerState!: Table<TimerState, string>;

  constructor(name = "sprigtime") {
    super(name);
    this.version(1).stores({
      tasks: "id, status, priority, createdAt, updatedAt",
      sessions: "id, startedAt, type, outcome, taskId, [type+startedAt]",
      settings: "key",
      timerState: "key",
    });
  }
}

let instance: SprigtimeDB | null = null;

export function db(): SprigtimeDB {
  if (!instance) instance = new SprigtimeDB();
  return instance;
}

// Tests: use a fresh, isolated database.
export function setDbForTests(next: SprigtimeDB | null) {
  instance = next;
}

// Open the database and ask the browser engine to keep it permanently
// (reduces the chance of eviction under storage pressure). Never throws for
// the persist request; throws if the database itself cannot open.
export async function openDatabase(): Promise<SprigtimeDB> {
  const d = db();
  await d.open();
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* not supported: storage is still local, just not marked persistent */
  }
  return d;
}
