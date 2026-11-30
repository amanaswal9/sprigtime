import { comboLabel, isMacKeyboard, type ShortcutAction } from "./keybindings";
import { platform } from "@/services/platform";
import { useSettingsStore } from "@/stores/settingsStore";

// Which naming to use for modifier keys on this device.
export function keyNaming(): "macos" | "windows" | "other" {
  const kind = platform().kind;
  if (kind === "macos") return "macos";
  if (kind === "windows") return "windows";
  // In a plain browser, guess from the user agent so the labels still look right.
  if (kind === "web" && isMacKeyboard()) return "macos";
  if (kind === "web" && typeof navigator !== "undefined" && /Windows/.test(navigator.userAgent)) return "windows";
  return "other";
}

// Tooltip text that includes the current key for an action, e.g. "Reset (R)".
// Without a key set it's just the label.
export function useShortcutHint(action: ShortcutAction, label: string): string {
  const combo = useSettingsStore((s) => s.settings.keyBindings[action]);
  return combo ? `${label} (${comboLabel(combo, keyNaming())})` : label;
}
