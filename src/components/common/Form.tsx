// Form controls that share one look: labelled fields, text and number inputs,
// a switch and a segmented choice.
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

// Shared classes for every text-like control. min-h-11 (44px) keeps them easy to tap.
const control =
  "w-full min-h-11 rounded-[var(--radius-control)] border border-line bg-bg px-3 text-sm text-fg placeholder:text-muted/70 disabled:opacity-50";

// A label above any control. htmlFor must match the control's id so the two are linked.
export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

// Thin wrappers that add the shared look and pass every other prop straight through.
export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="text" {...props} className={`${control} ${props.className ?? ""}`} />;
}

// inputMode brings up the number keypad on phones.
export function NumberInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="number" inputMode="numeric" {...props} className={`${control} tabular ${props.className ?? ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={`${control} py-2 ${props.className ?? ""}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${control} ${props.className ?? ""}`} />;
}

// Accessible on/off switch.
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className={`flex items-center justify-between gap-4 py-3 ${disabled ? "opacity-50" : ""}`}>
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      {/* role="switch" with aria-checked is read out as an on or off switch, and the label above points at it by id. */}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed ${checked ? "bg-accent" : "bg-surface-2 border border-line"}`}
      >
        <span
          className={`absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-surface shadow transition-[left] ${checked ? "left-6" : "left-1"}`}
          aria-hidden
        />
      </button>
    </div>
  );
}

// Single-choice pill group (filters, small option sets).
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-line bg-surface p-1">
      {/* Each option is a radio inside the radiogroup, so screen readers treat the set as one choice. */}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-9 rounded-[calc(var(--radius-control)-0.25rem)] px-3 text-sm font-medium transition-colors ${
            o.value === value ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
