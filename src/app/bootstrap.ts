import { openDatabase } from "@/services/database/db";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTasksStore } from "@/stores/tasksStore";
import { useTimerStore } from "@/stores/timerStore";
import type { Settings } from "@/types";

const DURATION_KEYS: (keyof Settings)[] = ["focusMinutes", "shortBreakMinutes", "longBreakMinutes", "longBreakInterval"];
const NOTIFY_KEYS: (keyof Settings)[] = ["notificationsEnabled", "notifyFocusEnd", "notifyBreakEnd", "notificationSound", "keepScreenAwake"];

let wired = false;

// Open storage and restore state before the first render:
// settings first, then the timer (recording any session that ended while the
// app was closed), then tasks.
export async function bootstrap() {
  await openDatabase();
  await useSettingsStore.getState().load();
  await useTimerStore.getState().init();
  await useTasksStore.getState().load();

  if (wired) return;
  wired = true;

  // New durations apply to a session that hasn't started yet.
  useSettingsStore.subscribe((s, prev) => {
    if (DURATION_KEYS.some((k) => s.settings[k] !== prev.settings[k])) void useTimerStore.getState().applySettings();
    // Notification choices apply to the alarm already scheduled for a running session.
    if (NOTIFY_KEYS.some((k) => s.settings[k] !== prev.settings[k])) void useTimerStore.getState().rescheduleNotification();
  });

  // A stored session can change a task's completed count.
  useTimerStore.subscribe((s, prev) => {
    if (s.sessionsVersion !== prev.sessionsVersion) void useTasksStore.getState().load();
  });
}
