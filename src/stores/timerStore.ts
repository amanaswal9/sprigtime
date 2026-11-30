import { create } from "zustand";
import {
  applyConfig,
  configFromSettings,
  initialState,
  isValidTimerState,
  pause,
  reconcile,
  reset,
  setTask,
  skip,
  start,
  switchType,
  type EngineConfig,
  type Effect,
  type Transition,
} from "@/features/timer/engine";
import { playCompletion, unlockAudio } from "@/services/audio/audio";
import { timerRepo } from "@/services/database/repositories";
import { cancelSessionEnd, ensureNotificationPermission, scheduleSessionEnd } from "@/services/notifications/notifications";
import { platform } from "@/services/platform";
import type { SessionRecord, SessionType, TimerState } from "@/types";
import { newId } from "@/utils/id";
import { useSettingsStore } from "./settingsStore";

export interface FinishedInfo {
  session: SessionRecord;
  next: SessionType;
  autoStarted: boolean;
  // Epoch ms when the app noticed the end (for the celebration banner).
  noticedAt: number;
}

interface TimerStore {
  state: TimerState | null;
  // Bumps whenever a session record is stored, so history/stats/tasks can refresh.
  sessionsVersion: number;
  lastFinished: FinishedInfo | null;
  error: string | null;

  init(): Promise<void>;
  start(): Promise<void>;
  pause(): Promise<void>;
  toggle(): Promise<void>;
  // Re-issue the running session's OS notification with the current settings.
  rescheduleNotification(): Promise<void>;
  reset(): Promise<void>;
  skip(): Promise<void>;
  switchType(type: SessionType): Promise<void>;
  setTask(taskId: string | null): Promise<void>;
  reconcile(): Promise<void>;
  applySettings(): Promise<void>;
  // Re-read the timer from storage after an import or a data reset.
  reloadFromStorage(): Promise<void>;
  dismissFinished(): void;
}

type Step = (s: TimerState, cfg: EngineConfig, now: number) => Transition;

// Every change goes through one queue, so a UI tick and a resume event can never interleave.
let queue: Promise<void> = Promise.resolve();
let lifecycleUnsub: (() => void) | null = null;

const cfg = () => configFromSettings(useSettingsStore.getState().settings);

export const useTimerStore = create<TimerStore>((set, get) => {
  async function exec(step: Step) {
    const prev = get().state;
    if (!prev) return;
    const tr = step(prev, cfg(), Date.now());
    if (tr.state === prev && tr.effects.length === 0) return;

    const records = tr.effects.flatMap((e) => (e.kind === "record" ? [e.session] : []));
    const ok = await timerRepo.commit(prev, tr.state, records);
    if (!ok) {
      // Someone else already advanced the timer; adopt what is stored and make
      // sure the abandoned session's alarm can't fire later.
      const stored = await timerRepo.get();
      if (!isValidTimerState(stored)) return;
      if (stored.sessionId !== prev.sessionId) await cancelSessionEnd(prev.sessionId);
      set({ state: stored });
      await syncNative(stored);
      return;
    }
    set({ state: tr.state, error: null });
    await runEffects(tr.effects, tr.state);
  }

  async function runEffects(effects: Effect[], state: TimerState) {
    const settings = useSettingsStore.getState().settings;
    let recorded = false;
    for (const e of effects) {
      switch (e.kind) {
        case "schedule":
          await scheduleSessionEnd(e.sessionId, e.type, e.at, settings);
          break;
        case "cancel":
          await cancelSessionEnd(e.sessionId);
          break;
        case "record":
          recorded = true;
          break;
        case "finished":
          if (settings.soundEnabled) playCompletion(settings.completionSound, settings.volume);
          set({ lastFinished: { session: e.session, next: e.next, autoStarted: e.autoStarted, noticedAt: Date.now() } });
          break;
      }
    }
    if (recorded) set((s) => ({ sessionsVersion: s.sessionsVersion + 1 }));
    void platform().setKeepAwake(state.status === "running" && settings.keepScreenAwake);
  }

  // (Re)schedule the running session's alarm and set keep-awake. Same id, so never a duplicate.
  async function syncNative(state: TimerState) {
    const settings = useSettingsStore.getState().settings;
    if (state.status === "running" && state.endsAt !== null) {
      await scheduleSessionEnd(state.sessionId, state.type, state.endsAt, settings);
    }
    void platform().setKeepAwake(state.status === "running" && settings.keepScreenAwake);
  }

  function enqueue(step: Step): Promise<void> {
    const run = queue.then(() => exec(step));
    queue = run.catch((err: unknown) => {
      console.error(err);
      set({ error: err instanceof Error ? err.message : String(err) });
    });
    return queue;
  }

  const ids = () => newId();

  return {
    state: null,
    sessionsVersion: 0,
    lastFinished: null,
    error: null,

    async init() {
      const stored = await timerRepo.get();
      let state: TimerState;
      if (isValidTimerState(stored)) {
        state = stored;
      } else {
        state = initialState(cfg(), ids);
        await timerRepo.save(state);
      }
      set({ state });

      // Recovery: a session that ended while the app was closed is recorded now, once.
      await enqueue((s, c, now) => reconcile(s, c, now, ids));

      // Still running after recovery: make sure the OS notification exists
      // (it may have been lost to a reboot or an app update). Same id, so no duplicate.
      const cur = get().state;
      if (cur) await syncNative(cur);

      lifecycleUnsub?.();
      lifecycleUnsub = platform().onLifecycle({
        onResume: () => void get().reconcile(),
        onTimerDue: () => void get().reconcile(),
      });
    },

    async start() {
      await unlockAudio();
      const granted = ensureNotificationPermission(useSettingsStore.getState().settings);
      await enqueue((s, _c, now) => start(s, now));
      // The first start's notification was skipped while the permission prompt was open.
      if (await granted) await get().rescheduleNotification();
    },
    pause: () => enqueue((s, c, now) => pause(s, c, now, ids)),
    async toggle() {
      await unlockAudio();
      const granted = ensureNotificationPermission(useSettingsStore.getState().settings);
      // Decide inside the queue, so a fast double click pauses then resumes (not pause twice).
      await enqueue((s, c, now) => (s.status === "running" ? pause(s, c, now, ids) : start(s, now)));
      if (await granted) await get().rescheduleNotification();
    },
    async rescheduleNotification() {
      await queue;
      const s = get().state;
      if (s) await syncNative(s);
    },
    reset: () => enqueue((s, c, now) => reset(s, c, now, ids)),
    skip: () => enqueue((s, c, now) => skip(s, c, now, ids)),
    switchType: (type) => enqueue((s, c, now) => switchType(s, type, c, now, ids)),
    setTask: (taskId) => enqueue((s) => setTask(s, taskId)),
    reconcile: () => enqueue((s, c, now) => reconcile(s, c, now, ids)),
    applySettings: () => enqueue((s, c) => applyConfig(s, c)),

    async reloadFromStorage() {
      await queue;
      const before = get().state;
      const stored = await timerRepo.get();
      const next = isValidTimerState(stored) ? stored : initialState(cfg(), ids);
      if (!isValidTimerState(stored)) await timerRepo.save(next);
      if (before && before.sessionId !== next.sessionId) await cancelSessionEnd(before.sessionId);
      set((s) => ({ state: next, lastFinished: null, sessionsVersion: s.sessionsVersion + 1 }));
      if (next.status === "running" && next.endsAt !== null) {
        await scheduleSessionEnd(next.sessionId, next.type, next.endsAt, useSettingsStore.getState().settings);
      }
      void platform().setKeepAwake(next.status === "running" && useSettingsStore.getState().settings.keepScreenAwake);
      await get().applySettings();
    },

    dismissFinished: () => set({ lastFinished: null }),
  };
});

// Tests only: forget module-level state between tests.
export function resetTimerStoreForTests() {
  queue = Promise.resolve();
  lifecycleUnsub?.();
  lifecycleUnsub = null;
  useTimerStore.setState({ state: null, sessionsVersion: 0, lastFinished: null, error: null });
}
