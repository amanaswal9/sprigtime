// The title row at the top of each screen.
import type { ReactNode } from "react";

// The page's h1, with optional buttons on the right (like New task).
// It wraps onto two lines on narrow screens.
export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
