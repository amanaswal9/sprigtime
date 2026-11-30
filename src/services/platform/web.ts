import type {
  AppLifecycleHandlers,
  NotificationPermission,
  PlatformService,
  ScheduledNotification,
} from "./types";

// Screen Wake Lock, shared by the web and Android adapters (Android WebView supports it on recent versions).
export function createWakeLock() {
  let lock: { release(): Promise<void> } | null = null;
  let wanted = false;
  const nav = navigator as Navigator & {
    wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void>; addEventListener?: (t: string, f: () => void) => void }> };
  };
  const acquire = async () => {
    if (!wanted || lock || !nav.wakeLock || document.visibilityState !== "visible") return;
    try {
      const l = await nav.wakeLock.request("screen");
      lock = l;
      l.addEventListener?.("release", () => {
        if (lock === l) lock = null;
      });
    } catch {
      lock = null;
    }
  };
  // The browser drops the lock when the page is hidden; take it again on return.
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => void acquire());
  }
  return async (on: boolean) => {
    wanted = on;
    if (on) await acquire();
    else if (lock) {
      const l = lock;
      lock = null;
      try {
        await l.release();
      } catch {
        /* already released */
      }
    }
  };
}

// Download a text file through a temporary link (browsers and WebView2).
export function downloadTextFile(filename: string, contents: string) {
  const blob = new Blob([contents], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Browser adapter. Used by `npm run dev` in a normal browser and by tests.
//
// Browsers cannot schedule a notification for later, so this adapter keeps a
// setTimeout per notification. That is only reliable while the tab is open,
// which is acceptable for development; the native adapters hand scheduling to the OS.
export function createWebPlatform(): PlatformService {
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  const setKeepAwake = createWakeLock();

  const hasNotifications = () => typeof window !== "undefined" && "Notification" in window;
  const mapPermission = (p: string): NotificationPermission =>
    p === "granted" ? "granted" : p === "denied" ? "denied" : "prompt";

  return {
    kind: "web",

    async getNotificationPermission() {
      return hasNotifications() ? mapPermission(Notification.permission) : "unsupported";
    },

    async requestNotificationPermission() {
      if (!hasNotifications()) return "unsupported";
      try {
        return mapPermission(await Notification.requestPermission());
      } catch {
        return "denied";
      }
    },

    async scheduleNotification(n: ScheduledNotification) {
      const existing = timers.get(n.id);
      if (existing) clearTimeout(existing);
      timers.delete(n.id);
      if (!hasNotifications() || Notification.permission !== "granted") return;
      timers.set(
        n.id,
        setTimeout(() => {
          timers.delete(n.id);
          try {
            new Notification(n.title, { body: n.body, tag: `sprigtime-${n.id}`, silent: !n.sound });
          } catch {
            /* some browsers only allow notifications from a service worker */
          }
        }, Math.max(0, n.at - Date.now())),
      );
    },

    async cancelNotification(id: number) {
      const t = timers.get(id);
      if (t) clearTimeout(t);
      timers.delete(id);
    },

    onLifecycle(handlers: AppLifecycleHandlers) {
      const onVis = () => {
        if (document.visibilityState === "visible") handlers.onResume?.();
        else handlers.onPause?.();
      };
      document.addEventListener("visibilitychange", onVis);
      window.addEventListener("focus", onVis);
      return () => {
        document.removeEventListener("visibilitychange", onVis);
        window.removeEventListener("focus", onVis);
      };
    },

    setKeepAwake,

    async applyTheme() {
      /* nothing native to update in a browser */
    },

    async saveTextFile(filename, contents) {
      downloadTextFile(filename, contents);
      return { location: "your Downloads folder" };
    },
  };
}
