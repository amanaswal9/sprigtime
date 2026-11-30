// Small shared display pieces: a status badge and a plain card panel.
import type { ReactNode } from "react";

type Tone = "neutral" | "focus" | "break" | "success" | "warning" | "danger";

// Outline and text colour for each tone, from the theme's colour tokens.
const TONES: Record<Tone, string> = {
  neutral: "border-line text-muted",
  focus: "border-focus/40 text-focus",
  break: "border-break/40 text-break",
  success: "border-success/40 text-success",
  warning: "border-warning/40 text-warning",
  danger: "border-danger/40 text-danger",
};

// A small outlined pill for things like a session result or a task priority.
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

// A bordered panel for grouping content, such as the cards on the Statistics screen.
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`panel rounded-[var(--radius-panel)] border border-line bg-surface p-4 ${className}`}>{children}</section>;
}
