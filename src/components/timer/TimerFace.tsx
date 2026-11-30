// The big countdown, with a progress ring, a Retro block bar, or neither.
import { progressAt, remainingAt } from "@/features/timer/engine";
import { useNow } from "@/hooks/useNow";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTimerStore } from "@/stores/timerStore";
import { SESSION_LABEL } from "@/types";
import { formatClock } from "@/utils/date";

// Ring radius and circumference in SVG units (the viewBox is 100 by 100).
const R = 46;
const C = 2 * Math.PI * R;
const RETRO_BLOCKS = 20;

// The countdown. Re-renders four times a second while running; nothing else on the page does.
export function TimerFace() {
  const state = useTimerStore((s) => s.state);
  const showRing = useSettingsStore((s) => s.settings.showProgressRing);
  const retro = useSettingsStore((s) => s.settings.themeStyle === "retro");
  const now = useNow(state?.status === "running");
  if (!state) return null;

  const remaining = remainingAt(state, now);
  const progress = progressAt(state, now);
  const status = state.status === "running" ? "Running" : state.status === "paused" ? "Paused" : "Ready";

  // aria-live is off so screen readers don't read every tick; the label gives the time when asked.
  const time = (
    <div className="flex flex-col items-center gap-1">
      <span
        className="timer-digits tabular font-semibold leading-none tracking-tight text-[clamp(3.5rem,16vw,6rem)]"
        role="timer"
        aria-live="off"
        aria-label={`${formatClock(remaining)} remaining`}
      >
        {formatClock(remaining)}
      </span>
      <span className="timer-label flex gap-3 text-sm font-medium uppercase tracking-[0.14em] text-muted">
        <span>{SESSION_LABEL[state.type]}</span>
        <span className="opacity-70">{status}</span>
      </span>
    </div>
  );

  // Retro theme: the time sits in a dialogue box with a block progress bar,
  // like the health bars in old handheld games.
  if (retro) {
    const filled = Math.round(progress * RETRO_BLOCKS);
    return (
      <div className="panel retro-timer mx-auto flex w-full max-w-md flex-col items-center gap-5 bg-surface px-6 py-8">
        {time}
        {showRing && (
          <div className="flex w-full gap-1" aria-hidden>
            {Array.from({ length: RETRO_BLOCKS }, (_, i) => (
              <span key={i} className={`h-4 flex-1 transition-colors duration-300 ${i < filled ? "bg-accent" : "bg-surface-2"}`} />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!showRing) return <div className="flex min-h-56 items-center justify-center">{time}</div>;

  // The ring empties as time passes. The svg is rotated so it starts at the top.
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[20rem]">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--color-surface-2)" strokeWidth="4" />
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * progress}
          style={{ transition: state.status === "running" ? "stroke-dashoffset 0.25s linear" : "none" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{time}</div>
    </div>
  );
}
