// A warning on the timer screen when notifications are blocked.
import { BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { platform, type NotificationPermission } from "@/services/platform";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTimerStore } from "@/stores/timerStore";

// Explains, once permission is denied, that alerts won't appear (the timer still works).
export function NotificationNotice() {
  const enabled = useSettingsStore((s) => s.settings.notificationsEnabled);
  const status = useTimerStore((s) => s.state?.status);
  const [perm, setPerm] = useState<NotificationPermission | null>(null);

  // Check again whenever the timer changes status, since permission can be changed
  // in system settings while the app is open. `cancelled` ignores a late answer.
  useEffect(() => {
    let cancelled = false;
    platform()
      .getNotificationPermission()
      .then((p) => !cancelled && setPerm(p))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status]);

  if (!enabled || perm !== "denied") return null;
  return (
    <div className="flex items-start gap-3 panel rounded-[var(--radius-panel)] border border-warning/40 p-4 text-sm">
      <BellOff className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <p className="text-muted">
        Notifications are blocked, so you won't get an alert when a session ends. The timer still works. Allow notifications for
        this app in your system settings, or turn them off in <Link to="/settings" className="underline underline-offset-2">Settings</Link>.
      </p>
    </div>
  );
}
