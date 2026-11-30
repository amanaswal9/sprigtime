// Building blocks for the Settings screen: a titled section, a number setting
// and a general row for other controls.
import { useEffect, useId, useState, type ReactNode } from "react";

// A titled group of settings. The heading also labels the section for screen readers.
export function SettingsSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="panel rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-2">
      <div className="pb-1 pt-3">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

// Number setting that saves on blur or Enter, so typing "45" doesn't briefly
// save "4". Out-of-range values are clamped by the settings store.
export function NumberSetting({
  label,
  description,
  value,
  min,
  max,
  unit,
  onCommit,
}: {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onCommit: (v: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  // Follow changes from elsewhere, such as an import or a reset.
  useEffect(() => setDraft(String(value)), [value]);

  // Empty or invalid input goes back to the saved value. Anything else is rounded and kept in range.
  const commit = () => {
    const n = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(n)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(n)));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="tabular min-h-10 w-20 rounded-[var(--radius-control)] border border-line bg-bg px-2 text-right text-sm"
        />
        {unit && <span className="w-10 text-sm text-muted">{unit}</span>}
      </div>
    </div>
  );
}

// A label and optional description on the left, with any controls on the right.
export function Row({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
