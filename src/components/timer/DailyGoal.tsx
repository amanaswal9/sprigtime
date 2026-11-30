// The Today panel on the timer screen.
import { Target } from "lucide-react";
import { Link } from "react-router";
import { isPomodoro } from "@/features/statistics/stats";
import { useSessions, useToday } from "@/hooks/useSessions";
import { useSettingsStore } from "@/stores/settingsStore";
import { addDays, formatDuration } from "@/utils/date";

// Today's focus time against the daily goal.
export function DailyGoal() {
  const goalMin = useSettingsStore((s) => s.settings.dailyGoalMinutes);
  const today = useToday();
  const { sessions } = useSessions({ from: today, to: addDays(today, 1) });

  // Only completed focus sessions count toward the goal.
  const done = sessions.filter(isPomodoro);
  const focusMs = done.reduce((sum, s) => sum + s.actualMs, 0);
  // Capped at 100 so the bar never overflows. A goal of 0 means there is no goal.
  const pct = goalMin > 0 ? Math.min(100, Math.round((focusMs / (goalMin * 60_000)) * 100)) : 0;

  return (
    <section aria-labelledby="goal-heading" className="panel rounded-[var(--radius-panel)] border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="goal-heading" className="flex items-center gap-2 text-sm font-semibold">
          <Target className="size-4 text-muted" aria-hidden />
          Today
        </h2>
        <span className="tabular text-sm text-muted">
          {done.length} Pomodoro{done.length === 1 ? "" : "s"}, {formatDuration(focusMs)}
        </span>
      </div>
      {goalMin > 0 ? (
        <>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-label="Daily focus goal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div className="h-full rounded-full bg-focus transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {pct >= 100 ? `Daily goal of ${formatDuration(goalMin * 60_000)} reached.` : `${pct}% of your ${formatDuration(goalMin * 60_000)} goal`}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">
          No daily goal set. <Link className="underline underline-offset-2" to="/settings">Set one in Settings</Link>
        </p>
      )}
    </section>
  );
}
