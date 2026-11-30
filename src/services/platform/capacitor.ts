import { App } from "@capacitor/app";
import { SystemBars, SystemBarsStyle, type PluginListenerHandle } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { LocalNotifications } from "@capacitor/local-notifications";
import type { AppLifecycleHandlers, NotificationPermission, PlatformService } from "./types";
import { createWakeLock } from "./web";

async function canUseExactAlarms(): Promise<boolean> {
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === "granted";
  } catch {
    return false;
  }
}

const CHANNEL_SOUND = "timer-alerts";
const CHANNEL_SILENT = "timer-alerts-silent";

// Android adapter (Capacitor 8).
//
// Android may suspend the WebView as soon as the app leaves the screen, so the
// session-end notification is handed to Android's AlarmManager when a session
// starts (Local Notifications plugin), as an exact allow-while-idle alarm so it
// fires on time even in Doze. USE_EXACT_ALARM (Android 13+) is granted at install;
// if exact alarms are ever unavailable it falls back to inexact (can be late).
// Recorded session times never depend on this (they come from timestamps).
export function createCapacitorPlatform(): PlatformService {
  const setKeepAwake = createWakeLock();
  let channelsReady: Promise<void> | null = null;

  // Channel settings are fixed once created (Android rule), so sound on/off uses two channels.
  const ensureChannels = () =>
    (channelsReady ??= (async () => {
      try {
        await LocalNotifications.createChannel({
          id: CHANNEL_SOUND,
          name: "Timer alerts",
          description: "Session finished",
          importance: 4,
          visibility: 1,
          vibration: true,
        });
        await LocalNotifications.createChannel({
          id: CHANNEL_SILENT,
          name: "Timer alerts (silent)",
          description: "Session finished, without sound",
          importance: 2,
          visibility: 1,
          vibration: false,
        });
      } catch (err) {
        console.warn("Could not create notification channels", err);
      }
    })());

  const mapPerm = (p: string): NotificationPermission =>
    p === "granted" ? "granted" : p === "denied" ? "denied" : "prompt";

  return {
    kind: "android",

    async getNotificationPermission() {
      try {
        return mapPerm((await LocalNotifications.checkPermissions()).display);
      } catch {
        return "unsupported";
      }
    },

    async requestNotificationPermission() {
      try {
        return mapPerm((await LocalNotifications.requestPermissions()).display);
      } catch {
        return "denied";
      }
    },

    async scheduleNotification(n) {
      await ensureChannels();
      await LocalNotifications.cancel({ notifications: [{ id: n.id }] }).catch(() => {});
      if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
      if (n.at <= Date.now() + 500) return; // already due; the app is open and handles it
      // Exact when Android allows it (normally always: USE_EXACT_ALARM is granted at install).
      // If the user revoked it, fall back to inexact instead of letting the plugin open
      // the "Alarms & reminders" settings screen on every Start.
      const exact = await canUseExactAlarms();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: n.id,
            title: n.title,
            body: n.body,
            channelId: n.sound ? CHANNEL_SOUND : CHANNEL_SILENT,
            smallIcon: "ic_stat_sprigtime",
            autoCancel: true,
            isExactNotification: exact,
            isExactMandatory: false,
            schedule: { at: new Date(n.at), allowWhileIdle: true },
          },
        ],
      });
    },

    async cancelNotification(id) {
      await LocalNotifications.cancel({ notifications: [{ id }] });
    },

    onLifecycle(handlers: AppLifecycleHandlers) {
      const handles: Promise<PluginListenerHandle>[] = [
        App.addListener("appStateChange", ({ isActive }) => (isActive ? handlers.onResume?.() : handlers.onPause?.())),
        App.addListener("resume", () => handlers.onResume?.()),
        // Tapping the notification opens the app; reconcile straight away.
        LocalNotifications.addListener("localNotificationActionPerformed", () => handlers.onResume?.()),
        // Delivered while the app is in the foreground.
        LocalNotifications.addListener("localNotificationReceived", () => handlers.onTimerDue?.()),
      ];
      return () => {
        for (const h of handles) void h.then((x) => x.remove()).catch(() => {});
      };
    },

    setKeepAwake,

    async applyTheme(dark) {
      try {
        // Dark theme -> light status bar icons, and vice versa.
        await SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
      } catch {
        /* not critical */
      }
    },

    async saveTextFile(filename, contents) {
      // Android 10 and older need storage permission for the shared Documents folder.
      try {
        const perm = await Filesystem.checkPermissions();
        if (perm.publicStorage !== "granted") await Filesystem.requestPermissions();
      } catch {
        /* Android 11+: not needed */
      }
      const path = `Sprigtime/${filename}`;
      await Filesystem.writeFile({ path, data: contents, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
      return { location: `Documents/${path}` };
    },
  };
}
