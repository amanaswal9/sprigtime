import { useSettingsStore } from "@/stores/settingsStore";
import { useTimerStore } from "@/stores/timerStore";

// Progress toward the long break: one dot per focus session in the cycle.
export function CycleDots() {
  const count = useTimerStore((s) => s.state?.focusCountInCycle ?? 0);
  const interval = useSettingsStore((s) => s.settings.longBreakInterval);
  const filled = Math.min(count, interval);
  const left = Math.max(0, interval - count);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex gap-2" aria-hidden>
        {Array.from({ length: interval }, (_, i) => (
          <span key={i} className={`size-3 rounded-full border-2 border-focus ${i < filled ? "bg-focus" : ""}`} />
        ))}
      </div>
      <p className="text-sm text-muted">
        {left === 0 ? "Long break is next" : `${left} focus session${left === 1 ? "" : "s"} until a long break`}
      </p>
    </div>
  );
}
