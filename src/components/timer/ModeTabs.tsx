import { useTimerStore } from "@/stores/timerStore";
import { SESSION_LABEL, SESSION_TYPES } from "@/types";

// Manual session type switch. Disabled while running (pause first), so a
// running session is never abandoned by an accidental tap.
export function ModeTabs() {
  const type = useTimerStore((s) => s.state?.type);
  const running = useTimerStore((s) => s.state?.status === "running");
  const switchType = useTimerStore((s) => s.switchType);

  return (
    <div role="radiogroup" aria-label="Session type" className="mx-auto grid w-full max-w-md grid-cols-3 gap-1 rounded-full border border-line bg-surface p-1">
      {SESSION_TYPES.map((t) => {
        const active = t === type;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={running && !active}
            title={running && !active ? "Pause the timer to switch" : undefined}
            onClick={() => void switchType(t)}
            className={`min-h-10 rounded-full px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              active ? "bg-accent text-on-accent" : "text-muted hover:text-fg"
            }`}
          >
            {SESSION_LABEL[t]}
          </button>
        );
      })}
    </div>
  );
}
