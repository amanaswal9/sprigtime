// Loading, empty and error placeholders used by every screen.
import type { ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "./Button";

// role="status" lets screen readers announce the loading message without interrupting.
export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

// Shown when a list has nothing in it yet, with an optional icon and action.
export function EmptyState({ icon, title, detail, action }: { icon?: ReactNode; title: string; detail?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 panel rounded-[var(--radius-panel)] border border-dashed border-line px-6 py-14 text-center">
      {icon && <div className="text-muted [&_svg]:size-8">{icon}</div>}
      <p className="font-medium">{title}</p>
      {detail && <p className="max-w-md text-sm text-muted">{detail}</p>}
      {action}
    </div>
  );
}

// Shown when loading fails. role="alert" announces it at once, and Try again
// appears when there's a way to retry.
export function ErrorState({ title, detail, onRetry }: { title: string; detail?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 panel rounded-[var(--radius-panel)] border border-danger/40 px-6 py-10 text-center">
      <AlertTriangle className="size-8 text-danger" aria-hidden />
      <p className="font-medium">{title}</p>
      {detail && <p className="max-w-md text-sm text-muted break-words">{detail}</p>}
      {onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
