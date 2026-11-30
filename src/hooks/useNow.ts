import { useEffect, useState } from "react";

// Current time, refreshed every `intervalMs` while `active`. Only the component
// that calls this re-renders, which keeps the per-second redraw tiny.
// It's only used to redraw the remaining time, never to count it down.
export function useNow(active: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}
