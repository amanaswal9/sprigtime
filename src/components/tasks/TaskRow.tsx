// One task in the Tasks list, with its progress and actions.
import { Check, Pencil, Target, Trash2 } from "lucide-react";
import type { CSSProperties } from "react";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { TaskProgress } from "@/components/timer/TaskPicker";
import { PRIORITY_LABEL, type Priority, type Task } from "@/types";

// Badge colour for each priority.
const PRIORITY_TONE: Record<Priority, "danger" | "warning" | "neutral"> = { high: "danger", medium: "warning", low: "neutral" };

interface Props {
  task: Task;
  // Position in the list, used to stagger the entrance animation.
  index?: number;
  active: boolean;
  onToggle: () => void;
  onFocus: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

// A finished task is struck through. The active one gets an accent border and
// no Focus button, since it's already on the timer.
export function TaskRow({ task, index = 0, active, onToggle, onFocus, onEdit, onDelete }: Props) {
  const done = task.status === "completed";
  return (
    <li
      style={{ "--i": index } as CSSProperties}
      className={`item-enter flex gap-3 panel rounded-[var(--radius-panel)] border bg-surface p-4 ${active ? "border-accent" : "border-line"}`}
    >
      {/* A round tick button that screen readers announce as a checkbox. */}
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} as completed`}
        onClick={onToggle}
        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
          done ? "border-success bg-success text-on-accent" : "border-line hover:border-fg"
        }`}
      >
        {done && <Check className="size-4" aria-hidden />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className={`font-medium break-words ${done ? "text-muted line-through" : ""}`}>{task.title}</h3>
          <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
          {active && <Badge tone="focus">Active</Badge>}
        </div>
        {task.description && <p className="mt-1 whitespace-pre-line break-words text-sm text-muted">{task.description}</p>}
        <TaskProgress done={task.completedSessions} estimate={task.estimatedSessions} />

        <div className="mt-3 flex flex-wrap gap-2">
          {!done && !active && (
            <Button variant="secondary" onClick={onFocus} className="!min-h-9 !px-3">
              <Target className="size-4" aria-hidden />
              Focus on this
            </Button>
          )}
          <Button variant="ghost" onClick={onEdit} className="!min-h-9 !px-3">
            <Pencil className="size-4" aria-hidden />
            Edit
          </Button>
          <Button variant="ghost" onClick={onDelete} className="!min-h-9 !px-3 hover:!text-danger">
            <Trash2 className="size-4" aria-hidden />
            Delete
          </Button>
        </div>
      </div>
    </li>
  );
}
