// Statistics screen: totals, a chart, streaks and focus per task for the
// chosen period, compared with the period before it.
import { ChartColumn, Flame, Timer, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Card } from "@/components/common/Badge";
import { Segmented } from "@/components/common/Form";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/States";
import { PageHeader } from "@/components/layout/PageHeader";
import { FocusChart, type Metric } from "@/components/statistics/FocusChart";
import {
  byTask,
  percentChange,
  periodTotals,
  previousRange,
  rangeFor,
  RANGE_LABEL,
  series,
  streaks,
  summarise,
  unitFor,
  type RangeKey,
} from "@/features/statistics/stats";
import { useSessions, useToday } from "@/hooks/useSessions";
import { useTasksStore } from "@/stores/tasksStore";
import { formatDuration, formatHoursShort } from "@/utils/date";

// Every number is worked out in memory from the stored sessions, so switching period is instant.
export default function StatsPage() {
  const today = useToday();
  const [range, setRange] = useState<RangeKey>("7d");
  const [metric, setMetric] = useState<Metric>("focusMinutes");
  // All sessions: needed for streaks, period totals and "all time". Small for a personal app.
  const { sessions, loading, error } = useSessions({});
  const tasks = useTasksStore((s) => s.tasks);

  const data = useMemo(() => {
    const now = Date.now();
    // Sessions come newest first, so the last one is the oldest. "All time" starts there.
    const earliest = sessions.length ? sessions[sessions.length - 1]!.startedAt : null;
    const r = rangeFor(range, now, earliest);
    const sum = summarise(sessions, r, now);
    // "All time" has no earlier period to compare with.
    const prev = range === "all" ? null : summarise(sessions, previousRange(r), now);
    return {
      r,
      sum,
      prev,
      buckets: series(sessions, r),
      unit: unitFor(r),
      tasks: byTask(sessions, tasks, r),
      streak: streaks(sessions, now),
      periods: periodTotals(sessions, now),
    };
    // `today` makes this recompute after midnight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, tasks, range, today]);

  // Only show the spinner on the first load, not on later refreshes.
  if (loading && sessions.length === 0) return <><PageHeader title="Statistics" /><LoadingState /></>;
  if (error) return <><PageHeader title="Statistics" /><ErrorState title="Statistics could not be loaded" detail={error} /></>;

  const { sum, prev } = data;
  // The busiest task sets the full width of the bars below.
  const maxTask = Math.max(1, ...data.tasks.map((t) => t.focusMs));

  return (
    <>
      <PageHeader title="Statistics" />

      <div className="mb-5">
        <Segmented<RangeKey>
          label="Period"
          value={range}
          onChange={setRange}
          options={(Object.keys(RANGE_LABEL) as RangeKey[]).map((k) => ({ value: k, label: RANGE_LABEL[k] }))}
        />
      </div>

      {sessions.length === 0 ? (
        <EmptyState
          icon={<ChartColumn aria-hidden />}
          title="No sessions recorded yet"
          detail="Complete your first focus session and your focus time, streaks and trends will appear here."
        />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Focus time" value={formatHoursShort(sum.focusMs)} change={prev ? percentChange(sum.focusMs, prev.focusMs) : null} />
            <Stat label="Pomodoros" value={String(sum.pomodoros)} change={prev ? percentChange(sum.pomodoros, prev.pomodoros) : null} />
            <Stat label="Daily average" value={formatHoursShort(sum.avgDailyFocusMs)} note={`${sum.activeDays} active day${sum.activeDays === 1 ? "" : "s"}`} />
            <Stat
              label="Streak"
              value={`${data.streak.current} day${data.streak.current === 1 ? "" : "s"}`}
              note={`Best: ${data.streak.best}`}
              icon={<Flame className="size-4 text-focus" aria-hidden />}
            />
          </div>

          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">
                {metric === "focusMinutes" ? "Focus minutes" : "Pomodoros"} per {data.unit}
              </h2>
              <Segmented<Metric>
                label="Chart metric"
                value={metric}
                onChange={setMetric}
                options={[
                  { value: "focusMinutes", label: "Minutes" },
                  { value: "pomodoros", label: "Sessions" },
                ]}
              />
            </div>
            {/* The 7-day trend line only makes sense on daily charts with enough days. */}
            <FocusChart data={data.buckets} metric={metric} trend={data.unit === "day" && data.buckets.length >= 14} />
            <p className="mt-2 text-xs text-muted">
              {sum.completionRate === null
                ? "No focus sessions in this period."
                : `${Math.round(sum.completionRate * 100)}% of started focus sessions were completed (${sum.interrupted} interrupted, ${sum.skipped} skipped). ${formatDuration(sum.breakMs)} of breaks taken.`}
            </p>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <h2 className="mb-3 text-sm font-semibold">Summaries</h2>
              <dl className="flex flex-col gap-3 text-sm">
                <Compare label="Today" value={data.periods.today} vs={data.periods.yesterday} vsLabel="yesterday" />
                <Compare label="This week" value={data.periods.thisWeek} vs={data.periods.lastWeek} vsLabel="last week" />
                <Compare label="This month" value={data.periods.thisMonth} vs={data.periods.lastMonth} vsLabel="last month" />
              </dl>
            </Card>

            <Card>
              <h2 className="mb-3 text-sm font-semibold">Focus by task</h2>
              {data.tasks.length === 0 ? (
                <p className="text-sm text-muted">No completed focus sessions in this period.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {/* Top eight tasks; any more would just be thin bars. */}
                  {data.tasks.slice(0, 8).map((t) => (
                    <li key={t.taskId ?? "none"} className="text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={`min-w-0 truncate ${t.taskId ? "" : "text-muted"}`}>{t.title}</span>
                        <span className="tabular shrink-0 text-muted">
                          {formatDuration(t.focusMs)}, {t.pomodoros}
                          {t.estimated ? ` of ${t.estimated}` : ""} Pomodoro{t.pomodoros === 1 && !t.estimated ? "" : "s"}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full rounded-full bg-focus" style={{ width: `${(t.focusMs / maxTask) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

// One headline number, with either the change against the previous period or a short note.
// The note line is always there so every card has the same height.
function Stat({ label, value, change, note, icon }: { label: string; value: string; change?: number | null; note?: string; icon?: ReactNode }) {
  return (
    <Card>
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted">
        {icon ?? <Timer className="size-4" aria-hidden />}
        {label}
      </p>
      <p className="tabular mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      {change !== undefined && change !== null ? (
        <p className={`mt-1 flex items-center gap-1 text-xs ${change >= 0 ? "text-success" : "text-warning"}`}>
          {change >= 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
          {change >= 0 ? "+" : ""}
          {change}% vs previous period
        </p>
      ) : (
        <p className="mt-1 text-xs text-muted">{note ?? " "}</p>
      )}
    </Card>
  );
}

// One calendar period against the one before, as a plus or minus difference.
function Compare({ label, value, vs, vsLabel }: { label: string; value: number; vs: number; vsLabel: string }) {
  const diff = value - vs;
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt>{label}</dt>
      <dd className="tabular text-right">
        <span className="font-medium">{formatDuration(value)}</span>
        <span className="block text-xs text-muted">
          {vs === 0 && value === 0 ? `Nothing ${vsLabel} either` : `${diff >= 0 ? "+" : "−"}${formatDuration(Math.abs(diff))} vs ${vsLabel}`}
        </span>
      </dd>
    </div>
  );
}
