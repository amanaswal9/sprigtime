// Tasks screen: add, edit, complete and delete tasks, and pick one to focus on.
import { ListTodo, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "@/components/common/Button";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Segmented } from "@/components/common/Form";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/States";
import { PageHeader } from "@/components/layout/PageHeader";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { TaskRow } from "@/components/tasks/TaskRow";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTasksStore } from "@/stores/tasksStore";
import { useTimerStore } from "@/stores/timerStore";
import type { Task } from "@/types";

// Which tasks the list shows.
type Filter = "open" | "completed" | "all";

// The store keeps every task; the filter is applied here.
export default function TasksPage() {
  const { tasks, loaded, error, create, update, setCompleted, remove, load } = useTasksStore();
  // The task the timer is counting toward, highlighted in the list.
  const activeId = useTimerStore((s) => s.state?.taskId ?? null);
  const setActive = useTimerStore((s) => s.setTask);
  const navigate = useNavigate();
  const location = useLocation();
  // Shown in the button's tooltip so people can learn the shortcut.
  const newTaskKey = useSettingsStore((s) => s.settings.keyBindings.newTask);

  const [filter, setFilter] = useState<Filter>("open");
  // `editing` is null while a new task is being added.
  const [editing, setEditing] = useState<Task | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<Task | null>(null);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  // The "New task" keyboard shortcut navigates here with a fresh newTask value
  // in the location state; open the dialog each time it changes.
  const newTaskRequest = (location.state as { newTask?: number } | null)?.newTask;
  useEffect(() => {
    if (newTaskRequest) openNew();
  }, [newTaskRequest]);

  // Counts for the filter labels.
  const counts = useMemo(
    () => ({ open: tasks.filter((t) => t.status === "open").length, completed: tasks.filter((t) => t.status === "completed").length }),
    [tasks],
  );
  const visible = filter === "all" ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <>
      <PageHeader
        title="Tasks"
        actions={
          <Button onClick={openNew} title={newTaskKey ? `New task (${newTaskKey})` : "New task"}>
            <Plus className="size-4" aria-hidden />
            New task
          </Button>
        }
      />

      <div className="mb-4">
        <Segmented<Filter>
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "open", label: `Open (${counts.open})` },
            { value: "completed", label: `Completed (${counts.completed})` },
            { value: "all", label: "All" },
          ]}
        />
      </div>

      {!loaded ? (
        <LoadingState />
      ) : error ? (
        <ErrorState title="Tasks could not be loaded" detail={error} onRetry={() => void load()} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<ListTodo aria-hidden />}
          title={filter === "completed" ? "No completed tasks yet" : tasks.length === 0 ? "No tasks yet" : "Nothing open right now"}
          detail={
            filter === "completed"
              ? "Tasks you tick off will show up here."
              : "Add what you want to work on, estimate how many Pomodoros it needs, then pick it on the timer."
          }
          action={
            filter !== "completed" && (
              <Button onClick={openNew}>
                <Plus className="size-4" aria-hidden />
                Add a task
              </Button>
            )
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((t, i) => (
            <TaskRow
              key={t.id}
              index={i}
              task={t}
              active={t.id === activeId}
              onToggle={() => void setCompleted(t.id, t.status === "open")}
              onFocus={() => {
                void setActive(t.id);
                void navigate("/");
              }}
              onEdit={() => {
                setEditing(t);
                setDialogOpen(true);
              }}
              onDelete={() => setDeleting(t)}
            />
          ))}
        </ul>
      )}

      {/* One dialog for both adding and editing; `editing` decides which. */}
      <TaskDialog
        open={dialogOpen}
        task={editing}
        onClose={() => setDialogOpen(false)}
        onSave={async (input) => {
          if (editing) await update(editing.id, input);
          else await create(input);
        }}
      />

      {/* Deleting asks first, since it can't be undone. */}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this task?"
        confirmLabel="Delete task"
        destructive
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await remove(deleting.id);
        }}
      >
        <p>
          “{deleting?.title}” will be removed. Focus sessions already recorded for it stay in your history and statistics, listed
          as “Deleted task”.
        </p>
      </ConfirmDialog>
    </>
  );
}
