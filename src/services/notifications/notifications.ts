import { platform } from "@/services/platform";
import type { SessionType, Settings } from "@/types";
import { numericId } from "@/utils/id";

export function notificationText(type: SessionType): { title: string; body: string } {
  return type === "focus"
    ? { title: "Focus session complete", body: "Nice work. Time for a break." }
    : { title: "Break is over", body: "Ready for the next focus session?" };
}

export function wantsNotification(type: SessionType, s: Settings): boolean {
  if (!s.notificationsEnabled) return false;
  return type === "focus" ? s.notifyFocusEnd : s.notifyBreakEnd;
}

// Hand the session-end notification to the OS. Uses an id derived from the
// session id, so scheduling the same session again replaces it (no duplicates).
export async function scheduleSessionEnd(sessionId: string, type: SessionType, at: number, settings: Settings) {
  const id = numericId(sessionId);
  try {
    if (!wantsNotification(type, settings)) {
      await platform().cancelNotification(id);
      return;
    }
    const { title, body } = notificationText(type);
    await platform().scheduleNotification({ id, title, body, at, sound: settings.notificationSound });
  } catch (err) {
    // Notifications are a convenience: the timer must keep working without them.
    console.warn("Could not schedule notification", err);
  }
}

export async function cancelSessionEnd(sessionId: string) {
  try {
    await platform().cancelNotification(numericId(sessionId));
  } catch (err) {
    console.warn("Could not cancel notification", err);
  }
}

// Ask once, the first time the user starts a timer with notifications on.
// Resolves true when permission was just granted by this prompt, so the caller
// can schedule the notification that was skipped while the prompt was open.
export async function ensureNotificationPermission(settings: Settings): Promise<boolean> {
  if (!settings.notificationsEnabled) return false;
  try {
    const p = await platform().getNotificationPermission();
    if (p !== "prompt") return false;
    return (await platform().requestNotificationPermission()) === "granted";
  } catch {
    return false; // permission UI unavailable
  }
}
