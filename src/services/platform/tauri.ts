import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isPermissionGranted, requestPermission } from "@tauri-apps/plugin-notification";
import type { DesktopKind } from "./detect";
import type { AppLifecycleHandlers, NotificationPermission, PlatformService } from "./types";
import { createWakeLock } from "./web";

// Desktop adapter (Tauri 2) for Windows, macOS and Linux. The web view is
// WebView2 on Windows, WKWebView on macOS and WebKitGTK on Linux.
//
// Notifications are scheduled by a native timer in Rust (src-tauri/src/lib.rs),
// because web views throttle JavaScript timers while the window is minimised.
// At the due time Rust shows the system notification and emits `timer-due`, so
// the app records the finished session right away. If the app is fully closed,
// nothing fires; the session is recorded on next launch by the timer's recovery step.
export function createTauriPlatform(kind: DesktopKind): PlatformService {
  const setKeepAwake = createWakeLock();

  const permission = async (): Promise<NotificationPermission> => {
    try {
      return (await isPermissionGranted()) ? "granted" : "prompt";
    } catch {
      return "unsupported";
    }
  };

  return {
    kind,

    getNotificationPermission: permission,

    async requestNotificationPermission() {
      try {
        const p = await requestPermission();
        return p === "granted" ? "granted" : p === "denied" ? "denied" : "prompt";
      } catch {
        return "unsupported";
      }
    },

    async scheduleNotification(n) {
      await invoke("schedule_notification", { id: n.id, title: n.title, body: n.body, at: n.at, sound: n.sound });
    },

    async cancelNotification(id) {
      await invoke("cancel_notification", { id });
    },

    onLifecycle(handlers: AppLifecycleHandlers) {
      const onVis = () => {
        if (document.visibilityState === "visible") handlers.onResume?.();
        else handlers.onPause?.();
      };
      document.addEventListener("visibilitychange", onVis);
      const unlisteners: Promise<() => void>[] = [
        listen("timer-due", () => handlers.onTimerDue?.()),
        getCurrentWindow().onFocusChanged(({ payload: focused }) => {
          if (focused) handlers.onResume?.();
        }),
      ];
      return () => {
        document.removeEventListener("visibilitychange", onVis);
        for (const u of unlisteners) void u.then((f) => f()).catch(() => {});
      };
    },

    setKeepAwake,

    async applyTheme(dark) {
      try {
        // Colours the Windows title bar to match.
        await getCurrentWindow().setTheme(dark ? "dark" : "light");
      } catch {
        /* older Windows builds: title bar keeps the system colour */
      }
    },

    async saveTextFile(filename, contents) {
      const path = await invoke<string>("save_text_file", { filename, contents });
      return { location: path };
    },
  };
}
