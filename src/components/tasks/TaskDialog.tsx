// The add and edit dialog for a task.
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/common/Button";
import { Dialog } from "@/components/common/Dialog";
import { Field, NumberInput, Select, TextArea, TextInput } from "@/components/common/Form";
import type { TaskInput } from "@/services/database/repositories";
import { PRIORITY_LABEL, type Priority, type Task } from "@/types";

interface Props {
  open: boolean;
  // Task to edit; null creates a new one.
  task: Task | null;
  onClose: () => void;
  onSave: (input: TaskInput) => Promise<void>;
}

// Fields are kept as plain strings while typing and checked on submit.
export function TaskDialog({ open, task, onClose, onSave }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [estimate, setEstimate] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Refill the form each time the dialog opens, from the task being edited or blank defaults.
  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
    setPriority(task?.priority ?? "medium");
    setEstimate(String(task?.estimatedSessions ?? 1));
    setError(null);
  }, [open, task]);

  // We check the fields ourselves (the form has noValidate) so errors show in our own words.
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Give the task a title.");
      return;
    }
    const est = Number(estimate);
    if (!Number.isFinite(est) || est < 0 || est > 99) {
      setError("Estimated Pomodoros must be a number from 0 to 99.");
      return;
    }
    setSaving(true);
    try {
      await onSave({ title, description, priority, estimatedSessions: est });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The task could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} title={task ? "Edit task" : "New task"} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
        <Field label="Title" htmlFor="task-title">
          <TextInput id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus required />
        </Field>
        <Field label="Description" htmlFor="task-desc" hint="Optional">
          <TextArea id="task-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority" htmlFor="task-priority">
            <Select id="task-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estimated Pomodoros" htmlFor="task-estimate" hint="0 = no estimate">
            <NumberInput id="task-estimate" min={0} max={99} value={estimate} onChange={(e) => setEstimate(e.target.value)} />
          </Field>
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {task ? "Save changes" : "Add task"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
