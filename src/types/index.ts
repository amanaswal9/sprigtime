// Shared domain types. Everything persisted to IndexedDB is defined here.
import { DEFAULT_BINDINGS, type KeyBindings } from "@/features/shortcuts/keybindings";

export type SessionType = "focus" | "shortBreak" | "longBreak";
export const SESSION_TYPES: readonly SessionType[] = ["focus", "shortBreak", "longBreak"];

export type TimerStatus = "idle" | "running" | "paused";

// - completed: ran to its planned end.
// - interrupted: started, then reset or abandoned by switching mode.
// - skipped: started (or not) and then skipped to the next session.
// Only `completed` focus sessions count as Pomodoros.
export type SessionOutcome = "completed" | "interrupted" | "skipped";

export type Priority = "low" | "medium" | "high";
export type TaskStatus = "open" | "completed";

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  // Planned number of focus sessions; 0 means "no estimate".
  estimatedSessions: number;
  // Completed focus sessions recorded against this task.
  completedSessions: number;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface SessionRecord {
  // Equals the timer's sessionId, so one run can never be stored twice.
  id: string;
  type: SessionType;
  startedAt: number;
  endedAt: number;
  // Planned length in ms.
  plannedMs: number;
  // Time actually spent running (pauses excluded), in ms.
  actualMs: number;
  outcome: SessionOutcome;
  taskId: string | null;
}

export interface TimerState {
  key: "current";
  // New id for every session run; becomes the SessionRecord id.
  sessionId: string;
  type: SessionType;
  status: TimerStatus;
  // Planned length of this session in ms (fixed when the session is prepared).
  plannedMs: number;
  // Remaining ms. Authoritative while idle or paused; recomputed from endsAt while running.
  remainingMs: number;
  // First time this session was started (epoch ms); null until started.
  startedAt: number | null;
  // When the current running stretch began; used to detect the clock going backwards.
  segmentStartedAt: number | null;
  // Expected end (epoch ms) while running; null otherwise.
  endsAt: number | null;
  // Completed focus sessions since the last long break.
  focusCountInCycle: number;
  taskId: string | null;
}

// The look has two parts: a style (Normal, or Retro with pixel headings and
// text-box panels) and a colour mode. AMOLED is dark with a pure black background.
export type ThemeStyle = "normal" | "retro";
export const THEME_STYLES: readonly ThemeStyle[] = ["normal", "retro"];
export type ThemePreference = "system" | "light" | "dark" | "amoled";
export const THEME_PREFERENCES: readonly ThemePreference[] = ["system", "light", "dark", "amoled"];
// "reduced" keeps gentle fades but drops sliding and scaling. "system" follows
// the operating system's reduce-motion / animation-effects setting.
export type MotionPreference = "system" | "full" | "reduced";
export const MOTION_PREFERENCES: readonly MotionPreference[] = ["system", "full", "reduced"];
export type CompletionSound = "chime" | "bell" | "soft" | "digital" | "chiptune";
export const COMPLETION_SOUNDS: readonly CompletionSound[] = ["chime", "bell", "soft", "digital", "chiptune"];

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  // Long break after this many completed focus sessions.
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  // After a session ends, move to the next session type (otherwise stay on the same type).
  autoTransition: boolean;

  themeStyle: ThemeStyle;
  theme: ThemePreference;
  motion: MotionPreference;
  showProgressRing: boolean;
  showTimeInTitle: boolean;
  keepScreenAwake: boolean;

  notificationsEnabled: boolean;
  notifyFocusEnd: boolean;
  notifyBreakEnd: boolean;
  // Let the OS notification make a sound.
  notificationSound: boolean;

  // In-app sounds.
  soundEnabled: boolean;
  // 0..1
  volume: number;
  completionSound: CompletionSound;
  tickingSound: boolean;

  // Daily focus goal in minutes; 0 disables it.
  dailyGoalMinutes: number;

  // Keyboard shortcut for each action (see features/shortcuts/keybindings.ts).
  keyBindings: KeyBindings;
}

export const DEFAULT_SETTINGS: Settings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  autoTransition: true,

  themeStyle: "normal",
  theme: "system",
  motion: "system",
  showProgressRing: true,
  showTimeInTitle: true,
  keepScreenAwake: true,

  notificationsEnabled: true,
  notifyFocusEnd: true,
  notifyBreakEnd: true,
  notificationSound: true,

  soundEnabled: true,
  volume: 0.6,
  completionSound: "chime",
  tickingSound: false,

  dailyGoalMinutes: 100,

  keyBindings: DEFAULT_BINDINGS,
};

export const SESSION_LABEL: Record<SessionType, string> = {
  focus: "Focus",
  shortBreak: "Short break",
  longBreak: "Long break",
};

export const OUTCOME_LABEL: Record<SessionOutcome, string> = {
  completed: "Completed",
  interrupted: "Interrupted",
  skipped: "Skipped",
};

export const PRIORITY_LABEL: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" };
