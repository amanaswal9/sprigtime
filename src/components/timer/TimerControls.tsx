// The reset, start or pause, and skip buttons under the countdown.
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useShortcutHint } from "@/features/shortcuts/useShortcutHint";
import { useTimerStore } from "@/stores/timerStore";

// The three main timer buttons. Reset only works once the session has started.
export function TimerControls() {
  const status = useTimerStore((s) => s.state?.status);
  const started = useTimerStore((s) => s.state?.startedAt !== null);
  // Actions never change, so we read them once instead of subscribing.
  const { toggle, reset, skip } = useTimerStore.getState();

  const primaryLabel = status === "running" ? "Pause" : status === "paused" ? "Resume" : "Start";
  // Tooltips show whatever keys are set in Settings.
  const resetHint = useShortcutHint("reset", "Reset");
  const toggleHint = useShortcutHint("toggle", primaryLabel);
  const skipHint = useShortcutHint("skip", "Skip");

  return (
    <div className="flex items-center justify-center gap-3">
      <Button
        variant="secondary"
        onClick={() => void reset()}
        disabled={!started}
        aria-label="Reset session"
        title={resetHint}
        className="size-12 !px-0"
      >
        <RotateCcw className="size-5" aria-hidden />
      </Button>
      <Button size="lg" onClick={() => void toggle()} className="min-w-40" title={toggleHint}>
        {status === "running" ? <Pause className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
        {primaryLabel}
      </Button>
      <Button
        variant="secondary"
        onClick={() => void skip()}
        aria-label="Skip to next session"
        title={skipHint}
        className="size-12 !px-0"
      >
        <SkipForward className="size-5" aria-hidden />
      </Button>
    </div>
  );
}
