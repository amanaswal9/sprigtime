import { useEffect, useRef } from "react";
import { remainingAt } from "@/features/timer/engine";
import { playTick } from "@/services/audio/audio";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTimerStore } from "@/stores/timerStore";
import { SESSION_LABEL } from "@/types";
import { formatClock } from "@/utils/date";

// Headless driver mounted once in the app shell (so it runs on every screen):
// - notices the end of a running session and asks the store to reconcile,
// - keeps the window/tab title showing the remaining time,
// - plays the optional ticking sound.
// It never changes the remaining time itself; that always comes from endsAt.
export function TimerTicker() {
  const state = useTimerStore((s) => s.state);
  const showTitle = useSettingsStore((s) => s.settings.showTimeInTitle);
  const ticking = useSettingsStore((s) => s.settings.tickingSound && s.settings.soundEnabled);
  const volume = useSettingsStore((s) => s.settings.volume);
  const lastSecond = useRef<number | null>(null);

  useEffect(() => {
    const baseTitle = "Sprigtime";
    if (!state) return;
    const update = () => {
      const now = Date.now();
      const remaining = remainingAt(state, now);
      if (state.status === "running" && state.endsAt !== null && now >= state.endsAt) {
        void useTimerStore.getState().reconcile();
        return;
      }
      if (state.status === "running" && ticking && state.type === "focus" && document.visibilityState === "visible") {
        const sec = Math.ceil(remaining / 1000);
        if (lastSecond.current !== null && sec !== lastSecond.current) playTick(volume);
        lastSecond.current = sec;
      }
      document.title =
        showTitle && state.status !== "idle"
          ? `${formatClock(remaining)} ${SESSION_LABEL[state.type]}${state.status === "paused" ? " (paused)" : ""}`
          : baseTitle;
    };
    update();
    if (state.status !== "running") return;
    const id = setInterval(update, 250);
    return () => {
      clearInterval(id);
      lastSecond.current = null;
    };
  }, [state, showTitle, ticking, volume]);

  return null;
}
