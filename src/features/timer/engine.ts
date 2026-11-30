// Pomodoro timer engine. Plain functions with no React, no I/O and no clock reads.
//
// Every operation takes the current state and an explicit `now` (epoch ms) and
// returns the next state plus a list of side effects for the caller to run
// (persist a session record, schedule or cancel a notification, celebrate).
//
// Time is never counted down: while running, remaining time is always
// `endsAt - now`. That makes the timer correct after minimising, device sleep,
// Android suspending the WebView, or the app being closed and reopened.
import type { SessionRecord, SessionType, Settings, TimerState } from "@/types";
import { MINUTE } from "@/utils/date";

export interface EngineConfig {
  durations: Record<SessionType, number>;
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  autoTransition: boolean;
}

export type Effect =
  | { kind: "record"; session: SessionRecord }
  | { kind: "schedule"; sessionId: string; type: SessionType; at: number }
  | { kind: "cancel"; sessionId: string }
  | { kind: "finished"; session: SessionRecord; next: SessionType; autoStarted: boolean };

export interface Transition {
  state: TimerState;
  effects: Effect[];
}

export type IdFactory = () => string;

// If a session is discovered finished more than this long after it ended, the next one is not auto-started.
export const AUTO_START_GRACE_MS = 60_000;
// Clock moving back by more than this while running is treated as a clock change.
export const CLOCK_BACKWARD_TOLERANCE_MS = 5_000;

export function configFromSettings(s: Settings): EngineConfig {
  return {
    durations: {
      focus: s.focusMinutes * MINUTE,
      shortBreak: s.shortBreakMinutes * MINUTE,
      longBreak: s.longBreakMinutes * MINUTE,
    },
    longBreakInterval: Math.max(1, Math.round(s.longBreakInterval)),
    autoStartBreaks: s.autoStartBreaks,
    autoStartFocus: s.autoStartFocus,
    autoTransition: s.autoTransition,
  };
}

// A fresh, not-yet-started session of `type`.
export function prepare(
  type: SessionType,
  config: EngineConfig,
  carry: Pick<TimerState, "focusCountInCycle" | "taskId">,
  ids: IdFactory,
): TimerState {
  const plannedMs = config.durations[type];
  return {
    key: "current",
    sessionId: ids(),
    type,
    status: "idle",
    plannedMs,
    remainingMs: plannedMs,
    startedAt: null,
    segmentStartedAt: null,
    endsAt: null,
    focusCountInCycle: carry.focusCountInCycle,
    taskId: carry.taskId,
  };
}

export function initialState(config: EngineConfig, ids: IdFactory): TimerState {
  return prepare("focus", config, { focusCountInCycle: 0, taskId: null }, ids);
}

// Remaining ms at `now`. Never negative.
export function remainingAt(state: TimerState, now: number): number {
  if (state.status === "running" && state.endsAt !== null) return Math.max(0, state.endsAt - now);
  return Math.max(0, state.remainingMs);
}

// Ms actually spent running so far (pauses excluded).
export function elapsedAt(state: TimerState, now: number): number {
  return Math.max(0, state.plannedMs - remainingAt(state, now));
}

// 0..1 progress through the session.
export function progressAt(state: TimerState, now: number): number {
  return state.plannedMs > 0 ? Math.min(1, elapsedAt(state, now) / state.plannedMs) : 0;
}

// Which session follows `type`, given the focus count after that session.
export function nextType(type: SessionType, focusCountAfter: number, config: EngineConfig): SessionType {
  if (type !== "focus") return "focus";
  return focusCountAfter > 0 && focusCountAfter % config.longBreakInterval === 0 ? "longBreak" : "shortBreak";
}

function record(state: TimerState, now: number, outcome: SessionRecord["outcome"]): SessionRecord {
  const endedAt = outcome === "completed" && state.endsAt !== null ? state.endsAt : now;
  return {
    id: state.sessionId,
    type: state.type,
    startedAt: state.startedAt ?? now,
    endedAt,
    plannedMs: state.plannedMs,
    actualMs: outcome === "completed" ? state.plannedMs : elapsedAt(state, now),
    outcome,
    taskId: state.taskId,
  };
}

const unchanged = (state: TimerState): Transition => ({ state, effects: [] });

// Start or resume.
export function start(state: TimerState, now: number): Transition {
  if (state.status === "running" || state.remainingMs <= 0) return unchanged(state);
  const endsAt = now + state.remainingMs;
  const next: TimerState = {
    ...state,
    status: "running",
    startedAt: state.startedAt ?? now,
    segmentStartedAt: now,
    endsAt,
  };
  return { state: next, effects: [{ kind: "schedule", sessionId: state.sessionId, type: state.type, at: endsAt }] };
}

export function pause(state: TimerState, config: EngineConfig, now: number, ids: IdFactory): Transition {
  if (state.status !== "running") return unchanged(state);
  // Paused exactly as (or after) it ended: it actually finished.
  if (state.endsAt !== null && now >= state.endsAt) return reconcile(state, config, now, ids);
  const next: TimerState = {
    ...state,
    status: "paused",
    remainingMs: remainingAt(state, now),
    segmentStartedAt: null,
    endsAt: null,
  };
  return { state: next, effects: [{ kind: "cancel", sessionId: state.sessionId }] };
}

// Abandon the current session and restart the same type from full length.
// A session that had been started is recorded as interrupted.
export function reset(state: TimerState, config: EngineConfig, now: number, ids: IdFactory): Transition {
  if (state.status === "running" && state.endsAt !== null && now >= state.endsAt) {
    return reconcile(state, config, now, ids);
  }
  const effects: Effect[] = [];
  if (state.status === "running") effects.push({ kind: "cancel", sessionId: state.sessionId });
  if (state.startedAt !== null) effects.push({ kind: "record", session: record(state, now, "interrupted") });
  const next = prepare(state.type, config, state, ids);
  return { state: next, effects };
}

// Move straight to the next session. A started session is recorded as skipped.
// Skipped focus sessions do not count toward the long break.
export function skip(state: TimerState, config: EngineConfig, now: number, ids: IdFactory): Transition {
  if (state.status === "running" && state.endsAt !== null && now >= state.endsAt) {
    return reconcile(state, config, now, ids);
  }
  const effects: Effect[] = [];
  if (state.status === "running") effects.push({ kind: "cancel", sessionId: state.sessionId });
  if (state.startedAt !== null) effects.push({ kind: "record", session: record(state, now, "skipped") });
  // A skipped focus earns nothing, so it is followed by a short break; any skipped break leads to focus.
  // Skipping the long break still closes the cycle.
  const type: SessionType = state.type === "focus" ? "shortBreak" : "focus";
  const focusCountInCycle = state.type === "longBreak" ? 0 : state.focusCountInCycle;
  const next = prepare(type, config, { focusCountInCycle, taskId: state.taskId }, ids);
  return { state: next, effects };
}

// Change the session type by hand. A started session is recorded as interrupted.
export function switchType(
  state: TimerState,
  type: SessionType,
  config: EngineConfig,
  now: number,
  ids: IdFactory,
): Transition {
  if (state.type === type && state.startedAt === null) return unchanged(state);
  if (state.status === "running" && state.endsAt !== null && now >= state.endsAt) {
    return reconcile(state, config, now, ids);
  }
  const effects: Effect[] = [];
  if (state.status === "running") effects.push({ kind: "cancel", sessionId: state.sessionId });
  if (state.startedAt !== null) effects.push({ kind: "record", session: record(state, now, "interrupted") });
  // Leaving the long break (however it ends) closes the cycle, as skipping it does.
  const focusCountInCycle = state.type === "longBreak" ? 0 : state.focusCountInCycle;
  return { state: prepare(type, config, { focusCountInCycle, taskId: state.taskId }, ids), effects };
}

// Attach the session to a task (or none). Applies to the session in progress.
export function setTask(state: TimerState, taskId: string | null): Transition {
  if (state.taskId === taskId) return unchanged(state);
  return { state: { ...state, taskId }, effects: [] };
}

// Settings changed: an unstarted session picks up the new duration.
export function applyConfig(state: TimerState, config: EngineConfig): Transition {
  if (state.startedAt !== null) return unchanged(state);
  const plannedMs = config.durations[state.type];
  if (plannedMs === state.plannedMs) return unchanged(state);
  return { state: { ...state, plannedMs, remainingMs: plannedMs }, effects: [] };
}

// Bring the state up to date with the clock. Call on every UI tick, on app
// resume, and on launch. A session whose end time has passed is completed
// exactly once and dated at its real end, however late we notice it.
export function reconcile(state: TimerState, config: EngineConfig, now: number, ids: IdFactory): Transition {
  if (state.status !== "running" || state.endsAt === null) return unchanged(state);

  // System clock moved backwards while running: we can no longer trust endsAt.
  // Pause with the time that was left when this stretch started, instead of running for hours.
  if (state.segmentStartedAt !== null && now < state.segmentStartedAt - CLOCK_BACKWARD_TOLERANCE_MS) {
    const remainingMs = Math.max(0, state.endsAt - state.segmentStartedAt);
    return {
      state: { ...state, status: "paused", remainingMs, segmentStartedAt: null, endsAt: null },
      effects: [{ kind: "cancel", sessionId: state.sessionId }],
    };
  }

  if (now < state.endsAt) return unchanged(state);

  // ---- The session has finished. ----
  const done = record(state, now, "completed");
  const focusCountAfter = state.type === "focus" ? state.focusCountInCycle + 1 : state.focusCountInCycle;

  let type: SessionType = state.type;
  let focusCountInCycle = focusCountAfter;
  if (config.autoTransition) type = nextType(state.type, focusCountAfter, config);
  if (state.type === "longBreak") focusCountInCycle = 0;

  let next = prepare(type, config, { focusCountInCycle, taskId: state.taskId }, ids);
  // Cancel this session's OS alarm: if the app noticed the end itself, an inexact
  // Android alarm could otherwise still fire minutes into the next session.
  const effects: Effect[] = [
    { kind: "cancel", sessionId: state.sessionId },
    { kind: "record", session: done },
  ];

  const late = now - state.endsAt;
  const wantsAutoStart =
    config.autoTransition && (type === "focus" ? config.autoStartFocus : config.autoStartBreaks);
  // Only chain into the next session if we noticed the end promptly; if the app was
  // closed or suspended for a while, the user wasn't there, so don't start without them.
  const autoStarted = wantsAutoStart && late <= AUTO_START_GRACE_MS;
  if (autoStarted) {
    const started = start(next, now);
    next = started.state;
    effects.push(...started.effects);
  }
  effects.unshift({ kind: "finished", session: done, next: type, autoStarted });
  return { state: next, effects };
}

// True when a state loaded from storage is structurally usable.
export function isValidTimerState(s: unknown): s is TimerState {
  if (!s || typeof s !== "object") return false;
  const t = s as Record<string, unknown>;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const numOrNull = (v: unknown) => v === null || num(v);
  return (
    t.key === "current" &&
    typeof t.sessionId === "string" &&
    (t.type === "focus" || t.type === "shortBreak" || t.type === "longBreak") &&
    (t.status === "idle" || t.status === "running" || t.status === "paused") &&
    num(t.plannedMs) &&
    num(t.remainingMs) &&
    numOrNull(t.startedAt) &&
    numOrNull(t.segmentStartedAt) &&
    numOrNull(t.endsAt) &&
    num(t.focusCountInCycle) &&
    (t.taskId === null || typeof t.taskId === "string") &&
    (t.status !== "running" || num(t.endsAt))
  );
}
