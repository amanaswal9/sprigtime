// The Working on panel of the timer screen, plus the task progress bar that
// the Tasks list uses too.
import { ListTodo } from "lucide-react";
import { Link } from "react-router";
import { useTasksStore } from "@/stores/tasksStore";
import { useTimerStore } from "@/stores/timerStore";

// Choose which task the current focus session counts toward.
export function TaskPicker() {
  const tasks = useTasksStore((s) => s.tasks);
  const taskId = useTimerStore((s) => s.state?.taskId ?? null);
  const setTask = useTimerStore((s) => s.setTask);

  const open = tasks.filter((t) => t.status === "open");
  const active = tasks.find((t) => t.id === taskId) ?? null;
  // Keep the active task selectable even if it has since been completed.
  const options = active && active.status !== "open" ? [active, ...open] : open;

  return (
    <section aria-labelledby="task-heading" className="panel rounded-[var(--radius-panel)] border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <label id="task-heading" htmlFor="active-task" className="heading flex items-center gap-2 text-sm font-semibold">
          <ListTodo className="size-4 text-muted" aria-hidden />
          Working on
        </label>
        <Link to="/tasks" className="text-sm text-muted underline-offset-2 hover:underline">
          Manage tasks
        </Link>
      </div>

      {tasks.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          No tasks yet. <Link to="/tasks" className="underline underline-offset-2">Add a task</Link> to track focus time against it.
        </p>
      ) : (
        <>
          <select
            id="active-task"
            value={taskId ?? ""}
            onChange={(e) => void setTask(e.target.value || null)}
            className="mt-3 min-h-11 w-full rounded-[var(--radius-control)] border border-line bg-bg px-3 text-sm"
          >
            <option value="">No task</option>
            {options.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
                {t.status === "completed" ? " (completed)" : ""}
              </option>
            ))}
          </select>
          {active && <TaskProgress done={active.completedSessions} estimate={active.estimatedSessions} />}
        </>
      )}
    </section>
  );
}

// Progress toward a task's estimate. With no estimate it just counts Pomodoros.
// Going over the estimate turns the bar to the warning colour.
export function TaskProgress({ done, estimate }: { done: number; estimate: number }) {
  if (estimate <= 0) {
    return <p className="mt-2 text-sm text-muted tabular">{done} Pomodoro{done === 1 ? "" : "s"} so far</p>;
  }
  const pct = Math.min(100, Math.round((done / estimate) * 100));
  return (
    <div className="mt-3 flex items-center gap-3">
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-label="Task progress"
        aria-valuemin={0}
        aria-valuemax={estimate}
        aria-valuenow={Math.min(done, estimate)}
      >
        <div className={`h-full rounded-full ${done > estimate ? "bg-warning" : "bg-focus"}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="tabular text-sm text-muted">
        {done} of {estimate}
      </span>
    </div>
  );
}
