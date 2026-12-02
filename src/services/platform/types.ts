// The one boundary between the shared React app and the operating system.
//
// UI code and stores only ever talk to `PlatformService`. Each runtime
// (plain browser / tests, Capacitor on Android, Tauri on the desktop)
// provides its own adapter. Adding a native capability means adding a method here
// and implementing it in every adapter.

// "windows", "macos" and "linux" are the desktop builds (Tauri).
export type PlatformKind = "web" | "android" | "windows" | "macos" | "linux";

export type NotificationPermission = "granted" | "denied" | "prompt" | "unsupported";

export interface ScheduledNotification {
  // Stable numeric id so a reschedule replaces rather than duplicates.
  id: number;
  title: string;
  body: string;
  // Epoch milliseconds when the OS should show it.
  at: number;
  // Play the OS / channel sound with it.
  sound: boolean;
}

export interface AppLifecycleHandlers {
  // App came back to the foreground (Android resume, window restored/shown).
  onResume?: () => void;
  // App went to the background (Android pause, window minimised/hidden).
  onPause?: () => void;
  // A scheduled session end was reached according to a native timer, even if
  // the web view's own timers are throttled (desktop, minimised window).
  onTimerDue?: () => void;
}

export interface SaveFileResult {
  // Human-readable place the file went, e.g. a folder path or "Downloads".
  location: string;
}

export interface PlatformService {
  readonly kind: PlatformKind;

  // Current notification permission, without prompting.
  getNotificationPermission(): Promise<NotificationPermission>;
  // Ask the user for permission. Resolves to the resulting state.
  requestNotificationPermission(): Promise<NotificationPermission>;
  // Hand a notification to the OS for delivery at `at`, so it fires even if
  // the JavaScript runtime is suspended. Replaces any pending one with the same id.
  // Silently does nothing without permission.
  scheduleNotification(n: ScheduledNotification): Promise<void>;
  // Cancel a pending scheduled notification (pause, reset, skip).
  cancelNotification(id: number): Promise<void>;

  // Subscribe to foreground/background changes. Returns an unsubscribe function.
  onLifecycle(handlers: AppLifecycleHandlers): () => void;

  // Keep the screen on while a timer runs, where supported. Never throws.
  setKeepAwake(on: boolean): Promise<void>;

  // Match native chrome (Android status/navigation bar icons) to the app theme. Never throws.
  applyTheme(dark: boolean): Promise<void>;

  // Save a text file somewhere the user can find it (backups).
  saveTextFile(filename: string, contents: string): Promise<SaveFileResult>;
}
