// Tests for the timer engine: starting and pausing, completing and the Pomodoro
// cycle, recovery after the app was closed, and reset, skip and switch.
import { DEFAULT_SETTINGS, type TimerState } from "@/types";
import { MINUTE } from "@/utils/date";
import {
  AUTO_START_GRACE_MS,
  applyConfig,
  configFromSettings,
  initialState,
  isValidTimerState,
  pause,
  progressAt,
  reconcile,
  remainingAt,
  reset,
  setTask,
  skip,
  start,
  switchType,
  type EngineConfig,
  type Effect,
} from "./engine";

const T0 = new Date(2026, 10, 30, 9, 0, 0).getTime();
const base = configFromSettings(DEFAULT_SETTINGS);

// Predictable session ids: s1, s2 and so on.
function ids() {
  let n = 0;
  return () => `s${++n}`;
}

// Pull the effect kinds, or just the recorded sessions, out of a transition.
const kinds = (effects: Effect[]) => effects.map((e) => e.kind);
const records = (effects: Effect[]) => effects.flatMap((e) => (e.kind === "record" ? [e.session] : []));

// Run a focus session to completion and return the state after.
function completeFocus(state: TimerState, cfg: EngineConfig, at: number, id: () => string) {
  const s = start(state, at).state;
  return reconcile(s, cfg, at + cfg.durations.focus, id);
}

describe("timer engine: start / pause / resume", () => {
  it("starts with the full duration and schedules the end notification", () => {
    const id = ids();
    const s0 = initialState(base, id);
    expect(s0).toMatchObject({ type: "focus", status: "idle", remainingMs: 25 * MINUTE, startedAt: null });

    const { state, effects } = start(s0, T0);
    expect(state.status).toBe("running");
    expect(state.startedAt).toBe(T0);
    expect(state.endsAt).toBe(T0 + 25 * MINUTE);
    expect(effects).toEqual([{ kind: "schedule", sessionId: "s1", type: "focus", at: T0 + 25 * MINUTE }]);
  });

  it("derives remaining time from timestamps, not ticks", () => {
    const s = start(initialState(base, ids()), T0).state;
    expect(remainingAt(s, T0 + 10 * MINUTE + 500)).toBe(15 * MINUTE - 500);
    expect(progressAt(s, T0 + 12.5 * MINUTE)).toBeCloseTo(0.5);
    // Long after the end it clamps at zero.
    expect(remainingAt(s, T0 + 5 * 60 * MINUTE)).toBe(0);
  });

  it("starting twice is a no-op", () => {
    const s = start(initialState(base, ids()), T0).state;
    const again = start(s, T0 + MINUTE);
    expect(again.state).toBe(s);
    expect(again.effects).toEqual([]);
  });

  it("pauses with the exact remaining time and cancels the notification", () => {
    const id = ids();
    const s = start(initialState(base, id), T0).state;
    const { state, effects } = pause(s, base, T0 + 7 * MINUTE, id);
    expect(state.status).toBe("paused");
    expect(state.remainingMs).toBe(18 * MINUTE);
    expect(state.endsAt).toBeNull();
    expect(effects).toEqual([{ kind: "cancel", sessionId: "s1" }]);
  });

  it("resumes from the paused remaining time; pause time is not counted", () => {
    const id = ids();
    let s = start(initialState(base, id), T0).state;
    s = pause(s, base, T0 + 10 * MINUTE, id).state;
    // Paused for an hour.
    const resumed = start(s, T0 + 70 * MINUTE);
    expect(resumed.state.startedAt).toBe(T0); // first start is kept
    expect(resumed.state.endsAt).toBe(T0 + 70 * MINUTE + 15 * MINUTE);
    expect(resumed.effects[0]).toMatchObject({ kind: "schedule", at: T0 + 85 * MINUTE });
  });

  it("pausing after the end time completes the session instead", () => {
    const id = ids();
    const s = start(initialState(base, id), T0).state;
    const { state, effects } = pause(s, base, T0 + 26 * MINUTE, id);
    expect(records(effects)[0]?.outcome).toBe("completed");
    expect(state.type).toBe("shortBreak");
  });
});

describe("timer engine: completion and cycle", () => {
  it("completes exactly at endsAt and records the session once", () => {
    const id = ids();
    const s = start(initialState(base, id), T0).state;
    expect(reconcile(s, base, T0 + 25 * MINUTE - 1, id).effects).toEqual([]);

    const { state, effects } = reconcile(s, base, T0 + 25 * MINUTE, id);
    expect(kinds(effects)).toEqual(["finished", "cancel", "record"]);
    expect(records(effects)[0]).toEqual({
      id: "s1",
      type: "focus",
      startedAt: T0,
      endedAt: T0 + 25 * MINUTE,
      plannedMs: 25 * MINUTE,
      actualMs: 25 * MINUTE,
      outcome: "completed",
      taskId: null,
    });
    expect(state).toMatchObject({ type: "shortBreak", status: "idle", focusCountInCycle: 1, sessionId: "s2" });

    // Reconciling the new state again does nothing: no duplicate records.
    expect(reconcile(state, base, T0 + 26 * MINUTE, id).effects).toEqual([]);
  });

  it("gives a long break after the configured number of focus sessions", () => {
    const id = ids();
    let s = initialState(base, id);
    let t = T0;
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      s = completeFocus(s, base, t, id).state;
      seen.push(s.type);
      t += 30 * MINUTE;
      if (s.type !== "focus") {
        s = reconcile(start(s, t).state, base, t + base.durations[s.type], id).state; // finish the break
        t += 30 * MINUTE;
      }
    }
    expect(seen).toEqual(["shortBreak", "shortBreak", "shortBreak", "longBreak"]);
    expect(s.type).toBe("focus");
    expect(s.focusCountInCycle).toBe(0); // long break closed the cycle
  });

  it("respects a custom long-break interval", () => {
    const cfg = { ...base, longBreakInterval: 2 };
    const id = ids();
    let s = completeFocus(initialState(cfg, id), cfg, T0, id).state;
    expect(s.type).toBe("shortBreak");
    s = reconcile(start(s, T0 + 30 * MINUTE).state, cfg, T0 + 35 * MINUTE, id).state;
    s = completeFocus(s, cfg, T0 + 40 * MINUTE, id).state;
    expect(s.type).toBe("longBreak");
  });

  it("a completed break leads back to focus", () => {
    const id = ids();
    const s = completeFocus(initialState(base, id), base, T0, id).state;
    const after = reconcile(start(s, T0 + 30 * MINUTE).state, base, T0 + 35 * MINUTE, id);
    expect(after.state.type).toBe("focus");
    expect(records(after.effects)[0]).toMatchObject({ type: "shortBreak", outcome: "completed" });
  });

  it("auto-starts the break when enabled and the end was noticed promptly", () => {
    const cfg = { ...base, autoStartBreaks: true };
    const id = ids();
    const s = start(initialState(cfg, id), T0).state;
    const { state, effects } = reconcile(s, cfg, T0 + 25 * MINUTE + 200, id);
    expect(state).toMatchObject({ type: "shortBreak", status: "running", startedAt: T0 + 25 * MINUTE + 200 });
    expect(kinds(effects)).toEqual(["finished", "cancel", "record", "schedule"]);
    expect(effects[0]).toMatchObject({ kind: "finished", autoStarted: true, next: "shortBreak" });
  });

  it("does not auto-start focus unless that option is on", () => {
    const cfg = { ...base, autoStartBreaks: true, autoStartFocus: false };
    const id = ids();
    let s = completeFocus(initialState(cfg, id), cfg, T0, id).state; // break auto-started
    s = reconcile(s, cfg, s.endsAt!, id).state;
    expect(s).toMatchObject({ type: "focus", status: "idle" });
  });

  it("does not auto-start when the end is discovered late (app was closed)", () => {
    const cfg = { ...base, autoStartBreaks: true };
    const id = ids();
    const s = start(initialState(cfg, id), T0).state;
    const { state, effects } = reconcile(s, cfg, T0 + 25 * MINUTE + AUTO_START_GRACE_MS + 1, id);
    expect(state.status).toBe("idle");
    expect(effects[0]).toMatchObject({ kind: "finished", autoStarted: false });
  });

  it("stays on the same session type when automatic transition is off", () => {
    const cfg = { ...base, autoTransition: false };
    const id = ids();
    const s = completeFocus(initialState(cfg, id), cfg, T0, id).state;
    expect(s).toMatchObject({ type: "focus", status: "idle", focusCountInCycle: 1 });
  });
});

describe("timer engine: recovery after the app was closed", () => {
  it("records a session that ended while closed, dated at its real end", () => {
    const id = ids();
    const running = start(initialState(base, id), T0).state;
    // Persisted as JSON, app killed, reopened 3 hours later.
    const restored = JSON.parse(JSON.stringify(running)) as TimerState;
    const { state, effects } = reconcile(restored, base, T0 + 3 * 60 * MINUTE, id);
    const rec = records(effects)[0]!;
    expect(rec.endedAt).toBe(T0 + 25 * MINUTE);
    expect(rec.actualMs).toBe(25 * MINUTE);
    expect(state.type).toBe("shortBreak");
    expect(state.status).toBe("idle");
  });

  it("keeps running a session that has not ended yet", () => {
    const id = ids();
    const running = start(initialState(base, id), T0).state;
    const restored = JSON.parse(JSON.stringify(running)) as TimerState;
    const { state, effects } = reconcile(restored, base, T0 + 10 * MINUTE, id);
    expect(effects).toEqual([]);
    expect(remainingAt(state, T0 + 10 * MINUTE)).toBe(15 * MINUTE);
  });

  it("keeps a paused session paused with its remaining time", () => {
    const id = ids();
    let s = start(initialState(base, id), T0).state;
    s = pause(s, base, T0 + 5 * MINUTE, id).state;
    const { state, effects } = reconcile(s, base, T0 + 10 * 60 * MINUTE, id);
    expect(effects).toEqual([]);
    expect(state.remainingMs).toBe(20 * MINUTE);
  });

  it("pauses instead of misbehaving when the system clock jumps backwards", () => {
    const id = ids();
    const s = start(initialState(base, id), T0).state;
    const { state, effects } = reconcile(s, base, T0 - 60 * MINUTE, id);
    expect(state.status).toBe("paused");
    expect(state.remainingMs).toBe(25 * MINUTE);
    expect(kinds(effects)).toEqual(["cancel"]);
  });

  it("validates states read back from storage", () => {
    const s = initialState(base, ids());
    expect(isValidTimerState(s)).toBe(true);
    expect(isValidTimerState({ ...s, status: "running", endsAt: null })).toBe(false);
    expect(isValidTimerState({ ...s, type: "nap" })).toBe(false);
    expect(isValidTimerState(null)).toBe(false);
  });
});

describe("timer engine: reset, skip, switch", () => {
  it("reset of an unstarted session records nothing", () => {
    const id = ids();
    const { state, effects } = reset(initialState(base, id), base, T0, id);
    expect(effects).toEqual([]);
    expect(state.remainingMs).toBe(25 * MINUTE);
  });

  it("reset of a running session records it as interrupted with the real elapsed time", () => {
    const id = ids();
    const s = start(initialState(base, id), T0).state;
    const { state, effects } = reset(s, base, T0 + 8 * MINUTE, id);
    expect(kinds(effects)).toEqual(["cancel", "record"]);
    expect(records(effects)[0]).toMatchObject({ outcome: "interrupted", actualMs: 8 * MINUTE, endedAt: T0 + 8 * MINUTE });
    expect(state).toMatchObject({ type: "focus", status: "idle", remainingMs: 25 * MINUTE, focusCountInCycle: 0 });
    expect(state.sessionId).not.toBe(s.sessionId);
  });

  it("skip records a started focus as skipped and moves to a short break without counting it", () => {
    const id = ids();
    const s = start(initialState(base, id), T0).state;
    const { state, effects } = skip(s, base, T0 + 3 * MINUTE, id);
    expect(records(effects)[0]).toMatchObject({ outcome: "skipped", actualMs: 3 * MINUTE });
    expect(state).toMatchObject({ type: "shortBreak", status: "idle", focusCountInCycle: 0 });
  });

  it("skip of an unstarted session just moves on", () => {
    const id = ids();
    const { state, effects } = skip(initialState(base, id), base, T0, id);
    expect(effects).toEqual([]);
    expect(state.type).toBe("shortBreak");
  });

  it("skipping a long break closes the cycle", () => {
    const id = ids();
    const s = { ...initialState(base, id), type: "longBreak" as const, focusCountInCycle: 4 };
    expect(skip(s, base, T0, id).state).toMatchObject({ type: "focus", focusCountInCycle: 0 });
  });

  it("switching type records a started session as interrupted", () => {
    const id = ids();
    let s = start(initialState(base, id), T0).state;
    s = pause(s, base, T0 + 4 * MINUTE, id).state;
    const { state, effects } = switchType(s, "longBreak", base, T0 + 5 * MINUTE, id);
    expect(records(effects)[0]).toMatchObject({ outcome: "interrupted", actualMs: 4 * MINUTE });
    expect(state).toMatchObject({ type: "longBreak", remainingMs: 15 * MINUTE, status: "idle" });
  });

  it("leaving the long break by switching type also closes the cycle", () => {
    const id = ids();
    const s = { ...initialState(base, id), type: "longBreak" as const, focusCountInCycle: 4 };
    expect(switchType(s, "focus", base, T0, id).state.focusCountInCycle).toBe(0);
    expect(switchType({ ...s, type: "shortBreak" }, "focus", base, T0, id).state.focusCountInCycle).toBe(4);
  });

  it("switching to the same unstarted type is a no-op", () => {
    const id = ids();
    const s = initialState(base, id);
    expect(switchType(s, "focus", base, T0, id).state).toBe(s);
  });

  it("the attached task travels with the session record and the next session", () => {
    const id = ids();
    let s = setTask(initialState(base, id), "task-1").state;
    const out = completeFocus(s, base, T0, id);
    expect(records(out.effects)[0]?.taskId).toBe("task-1");
    s = out.state;
    expect(s.taskId).toBe("task-1");
  });

  it("new durations apply to an unstarted session only", () => {
    const id = ids();
    const cfg = configFromSettings({ ...DEFAULT_SETTINGS, focusMinutes: 50 });
    expect(applyConfig(initialState(base, id), cfg).state.remainingMs).toBe(50 * MINUTE);
    const running = start(initialState(base, id), T0).state;
    expect(applyConfig(running, cfg).state).toBe(running);
  });
});
