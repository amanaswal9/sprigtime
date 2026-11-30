import { useEffect, useState } from "react";
import { sessionsRepo, type SessionQuery } from "@/services/database/repositories";
import { useTimerStore } from "@/stores/timerStore";
import type { SessionRecord } from "@/types";

export interface SessionsResult {
  sessions: SessionRecord[];
  loading: boolean;
  error: string | null;
}

// Sessions matching a query, re-read whenever a new session is recorded.
// Uses the startedAt / [type+startedAt] indexes, so only the range is read.
export function useSessions(query: SessionQuery): SessionsResult {
  const version = useTimerStore((s) => s.sessionsVersion);
  const [result, setResult] = useState<SessionsResult>({ sessions: [], loading: true, error: null });
  const { from, to, type } = query;

  useEffect(() => {
    let cancelled = false;
    setResult((r) => ({ ...r, loading: true }));
    sessionsRepo
      .list({ from, to, type })
      .then((sessions) => !cancelled && setResult({ sessions, loading: false, error: null }))
      .catch((err: unknown) => !cancelled && setResult({ sessions: [], loading: false, error: err instanceof Error ? err.message : String(err) }));
    return () => {
      cancelled = true;
    };
  }, [from, to, type, version]);

  return result;
}

// Midnight today, refreshed when the date changes while the app is open.
export function useToday(): number {
  const [today, setToday] = useState(() => new Date().setHours(0, 0, 0, 0));
  useEffect(() => {
    const id = setInterval(() => {
      const t = new Date().setHours(0, 0, 0, 0);
      setToday((prev) => (prev === t ? prev : t));
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  return today;
}
