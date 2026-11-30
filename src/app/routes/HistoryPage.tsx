// History screen: every recorded session, grouped by day, with filters for
// period, session type and result.
import { History } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Field, Select, TextInput } from "@/components/common/Form";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/States";
import { PageHeader } from "@/components/layout/PageHeader";
import { isPomodoro, rangeFor, RANGE_LABEL, type RangeKey } from "@/features/statistics/stats";
import { useSessions, useToday } from "@/hooks/useSessions";
import { useTasksStore } from "@/stores/tasksStore";
import { OUTCOME_LABEL, SESSION_LABEL, type SessionOutcome, type SessionRecord, type SessionType } from "@/types";
import { addDays, dayKey, formatDuration, formatLongDay, formatTime, parseDayKey } from "@/utils/date";

// "day" is a single day picked from the date input, on top of the usual periods.
type RangeChoice = RangeKey | "day";
// How many sessions to show before "Show more", so a long history stays quick to render.
const PAGE = 150;

// Badge colour for each result.
const OUTCOME_TONE: Record<SessionOutcome, "success" | "warning" | "neutral"> = {
  completed: "success",
  interrupted: "warning",
  skipped: "neutral",
};

// Past sessions, newest first. Changing a filter starts the list from the first page again.
export default function HistoryPage() {
  const today = useToday();
  const [range, setRange] = useState<RangeChoice>("7d");
  const [day, setDay] = useState(() => dayKey(Date.now()));
  const [type, setType] = useState<SessionType | "">("");
  const [outcome, setOutcome] = useState<SessionOutcome | "">("");
  const [limit, setLimit] = useState(PAGE);

  // Turn the period choice into a time range. "All" runs up to the end of today.
  const { from, to } = useMemo(() => {
    if (range === "day") {
      const start = parseDayKey(day);
      return { from: start, to: addDays(start, 1) };
    }
    return range === "all" ? { from: 0, to: addDays(today, 1) } : rangeFor(range, today, null);
  }, [range, day, today]);

  // The type filter goes to the database query. The result filter is applied below, in memory.
  const { sessions, loading, error } = useSessions({ from, to, type: type || undefined });
  const tasks = useTasksStore((s) => s.tasks);
  // Sessions only store a task id, so titles are looked up here. A missing one was deleted.
  const taskTitle = useMemo(() => new Map(tasks.map((t) => [t.id, t.title])), [tasks]);

  const filtered = useMemo(() => (outcome ? sessions.filter((s) => s.outcome === outcome) : sessions), [sessions, outcome]);
  // Only render the first `limit` sessions; the rest wait behind Show more.
  const shown = filtered.slice(0, limit);

  // Group by local day, newest first (sessions are already sorted newest first).
  const groups = useMemo(() => {
    const out: { key: string; start: number; items: SessionRecord[] }[] = [];
    for (const s of shown) {
      const key = dayKey(s.startedAt);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(s);
      else out.push({ key, start: parseDayKey(key), items: [s] });
    }
    return out;
  }, [shown]);

  return (
    <>
      <PageHeader title="History" />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Period" htmlFor="h-range">
          <Select id="h-range" value={range} onChange={(e) => { setRange(e.target.value as RangeChoice); setLimit(PAGE); }}>
            {(Object.keys(RANGE_LABEL) as RangeKey[]).map((k) => (
              <option key={k} value={k}>
                {RANGE_LABEL[k]}
              </option>
            ))}
            <option value="day">Pick a day</option>
          </Select>
        </Field>
        {range === "day" && (
          <Field label="Day" htmlFor="h-day">
            <TextInput id="h-day" type="date" value={day} max={dayKey(Date.now())} onChange={(e) => e.target.value && setDay(e.target.value)} />
          </Field>
        )}
        <Field label="Session type" htmlFor="h-type">
          <Select id="h-type" value={type} onChange={(e) => { setType(e.target.value as SessionType | ""); setLimit(PAGE); }}>
            <option value="">All types</option>
            {(Object.keys(SESSION_LABEL) as SessionType[]).map((t) => (
              <option key={t} value={t}>
                {SESSION_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Result" htmlFor="h-outcome">
          <Select id="h-outcome" value={outcome} onChange={(e) => { setOutcome(e.target.value as SessionOutcome | ""); setLimit(PAGE); }}>
            <option value="">All results</option>
            {(Object.keys(OUTCOME_LABEL) as SessionOutcome[]).map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABEL[o]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {/* Keep the old results on screen while a filter change reloads, rather than flashing the spinner. */}
      {loading && sessions.length === 0 ? (
        <LoadingState />
      ) : error ? (
        <ErrorState title="History could not be loaded" detail={error} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<History aria-hidden />}
          title="No sessions match"
          detail="Sessions appear here as soon as they finish, are reset or are skipped. Try a longer period or clear the filters."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map((g, i) => {
            // The day's total counts completed focus sessions only.
            const focusMs = g.items.filter(isPomodoro).reduce((sum, s) => sum + s.actualMs, 0);
            return (
              <section key={g.key} aria-labelledby={`day-${g.key}`} className="item-enter" style={{ "--i": i } as CSSProperties}>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id={`day-${g.key}`} className="text-sm font-semibold">
                    {formatLongDay(g.start)}
                  </h2>
                  <span className="tabular text-xs text-muted">{formatDuration(focusMs)} focus</span>
                </div>
                <ul className="divide-y divide-line overflow-hidden panel rounded-[var(--radius-panel)] border border-line bg-surface">
                  {g.items.map((s) => (
                    <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[7rem_1fr_auto]">
                      <span className="tabular text-sm text-muted">
                        {formatTime(s.startedAt)} to {formatTime(s.endedAt)}
                      </span>
                      <span className="min-w-0 sm:order-none order-last col-span-2 sm:col-span-1">
                        <span className="mr-2 text-sm font-medium">{SESSION_LABEL[s.type]}</span>
                        <span className="text-sm text-muted">
                          {formatDuration(s.actualMs)}
                          {s.outcome !== "completed" && ` of ${formatDuration(s.plannedMs)}`}
                        </span>
                        {s.taskId && (
                          <span className="block truncate text-xs text-muted">{taskTitle.get(s.taskId) ?? "Deleted task"}</span>
                        )}
                      </span>
                      <Badge tone={OUTCOME_TONE[s.outcome]}>{OUTCOME_LABEL[s.outcome]}</Badge>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {filtered.length > limit && (
            <Button variant="secondary" className="self-center" onClick={() => setLimit((l) => l + PAGE)}>
              Show more ({filtered.length - limit} left)
            </Button>
          )}
        </div>
      )}
    </>
  );
}
