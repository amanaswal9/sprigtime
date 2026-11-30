// Tasks store. A thin layer over the tasks repository that reloads the list
// after every change, so it always matches the database.
import { create } from "zustand";
import { tasksRepo, type TaskInput } from "@/services/database/repositories";
import type { Task } from "@/types";
import { useTimerStore } from "./timerStore";

interface TasksStore {
  tasks: Task[];
  loaded: boolean;
  error: string | null;
  load(): Promise<void>;
  create(input: TaskInput): Promise<Task>;
  update(id: string, patch: Partial<TaskInput>): Promise<void>;
  setCompleted(id: string, completed: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}

export const useTasksStore = create<TasksStore>((set, get) => ({
  tasks: [],
  loaded: false,
  error: null,

  async load() {
    // A failed load is kept as an error for the Tasks screen to show, not thrown.
    try {
      set({ tasks: await tasksRepo.list(), loaded: true, error: null });
    } catch (err) {
      set({ loaded: true, error: err instanceof Error ? err.message : String(err) });
    }
  },

  async create(input) {
    const task = await tasksRepo.create(input);
    await get().load();
    return task;
  },

  async update(id, patch) {
    await tasksRepo.update(id, patch);
    await get().load();
  },

  async setCompleted(id, completed) {
    await tasksRepo.setCompleted(id, completed);
    // A finished task should not keep collecting focus sessions.
    if (completed && useTimerStore.getState().state?.taskId === id) await useTimerStore.getState().setTask(null);
    await get().load();
  },

  async remove(id) {
    await tasksRepo.remove(id);
    // Detach a deleted task from the timer too, so no session is credited to it.
    if (useTimerStore.getState().state?.taskId === id) await useTimerStore.getState().setTask(null);
    await get().load();
  },
}));
