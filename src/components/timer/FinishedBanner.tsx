// The banner on the timer screen after a session finishes.
import { CheckCircle2, X } from "lucide-react";
import { useEffect } from "react";
import { useTimerStore } from "@/stores/timerStore";
import { SESSION_LABEL } from "@/types";
import { formatDuration } from "@/utils/date";

// How long the banner stays up on its own.
const SHOW_MS = 12_000;

// Short celebration after a session completes, with what comes next.
export function FinishedBanner() {
  const info = useTimerStore((s) => s.lastFinished);
  const dismiss = useTimerStore((s) => s.dismissFinished);

  // Hide it SHOW_MS after the finish was noticed. If that time has already
  // passed (say the screen was opened later), hide it straight away.
  useEffect(() => {
    if (!info) return;
    const left = SHOW_MS - (Date.now() - info.noticedAt);
    if (left <= 0) {
      dismiss();
      return;
    }
    const id = setTimeout(dismiss, left);
    return () => clearTimeout(id);
  }, [info, dismiss]);

  if (!info) return null;
  const wasFocus = info.session.type === "focus";
  const title = wasFocus ? `Pomodoro complete (${formatDuration(info.session.actualMs)})` : "Break finished";
  const next = info.autoStarted
    ? `${SESSION_LABEL[info.next]} started.`
    : `Up next: ${SESSION_LABEL[info.next].toLowerCase()}. Press Start when you're ready.`;

  // role="status" so screen readers read it out without moving focus.
  return (
    <div
      role="status"
      className="celebrate flex items-start gap-3 panel rounded-[var(--radius-panel)] border border-success/40 bg-surface p-4"
    >
      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted">{next}</p>
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="rounded-md p-1 text-muted hover:text-fg">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
