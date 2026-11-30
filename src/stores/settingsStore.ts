// Settings store. Holds the current settings, keeps them in range, applies
// theme and motion to the page, and saves every change.
import { create } from "zustand";
import { normaliseBindings } from "@/features/shortcuts/keybindings";
import { normaliseSettings, settingsRepo } from "@/services/database/repositories";
import { applyMotion, applyTheme } from "@/services/theme";
import { COMPLETION_SOUNDS, DEFAULT_SETTINGS, MOTION_PREFERENCES, THEME_PREFERENCES, THEME_STYLES, type Settings } from "@/types";

// Small helpers for clamping. `int` also rounds, and falls back when the value isn't a number.
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const int = (n: number, lo: number, hi: number, fallback: number) => (Number.isFinite(n) ? clamp(Math.round(n), lo, hi) : fallback);

// Keep every value inside a sane range whatever the UI or an import sends.
export function sanitiseSettings(s: Settings): Settings {
  const d = DEFAULT_SETTINGS;
  // A pre-release build stored Retro as a colour mode. It's a style now, in light mode.
  const legacyRetro = (s.theme as string) === "retro";
  return {
    ...s,
    focusMinutes: int(s.focusMinutes, 1, 180, d.focusMinutes),
    shortBreakMinutes: int(s.shortBreakMinutes, 1, 60, d.shortBreakMinutes),
    longBreakMinutes: int(s.longBreakMinutes, 1, 120, d.longBreakMinutes),
    longBreakInterval: int(s.longBreakInterval, 1, 12, d.longBreakInterval),
    volume: Number.isFinite(s.volume) ? clamp(s.volume, 0, 1) : d.volume,
    dailyGoalMinutes: int(s.dailyGoalMinutes, 0, 1440, d.dailyGoalMinutes),
    themeStyle: legacyRetro ? "retro" : THEME_STYLES.includes(s.themeStyle) ? s.themeStyle : d.themeStyle,
    theme: legacyRetro ? "light" : THEME_PREFERENCES.includes(s.theme) ? s.theme : d.theme,
    motion: MOTION_PREFERENCES.includes(s.motion) ? s.motion : d.motion,
    completionSound: COMPLETION_SOUNDS.includes(s.completionSound) ? s.completionSound : d.completionSound,
    keyBindings: normaliseBindings(s.keyBindings),
  };
}

interface SettingsStore {
  settings: Settings;
  loaded: boolean;
  load(): Promise<void>;
  update(patch: Partial<Settings>): Promise<void>;
  replace(next: Settings): Promise<void>;
}

// Starts with the defaults; load() swaps in the saved settings at startup.
export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,

  async load() {
    const settings = sanitiseSettings(await settingsRepo.get());
    set({ settings, loaded: true });
    applyTheme(settings.theme, settings.themeStyle);
    applyMotion(settings.motion);
  },

  // Merge a partial change, show it at once, then save.
  async update(patch) {
    const next = sanitiseSettings({ ...get().settings, ...patch });
    set({ settings: next });
    // Only touch the page's classes when the look actually changed.
    if (patch.theme !== undefined || patch.themeStyle !== undefined) applyTheme(next.theme, next.themeStyle);
    if (patch.motion !== undefined) applyMotion(next.motion);
    await settingsRepo.save(next);
  },

  // Used after an import: the whole object comes from outside, so it is
  // normalised and sanitised before use.
  async replace(next) {
    const s = sanitiseSettings(normaliseSettings(next));
    set({ settings: s });
    applyTheme(s.theme, s.themeStyle);
    applyMotion(s.motion);
    await settingsRepo.save(s);
  },
}));
