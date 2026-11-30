// Tests for the settings store: saving, applying theme and motion to the page,
// and cleaning up bad or old values.
import { settingsRepo } from "@/services/database/repositories";
import { freshDb } from "@/test/db";
import { installFakePlatform } from "@/test/fakePlatform";
import { DEFAULT_SETTINGS } from "@/types";
import { sanitiseSettings, useSettingsStore } from "./settingsStore";

beforeEach(async () => {
  await freshDb();
  installFakePlatform();
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: false });
});

describe("settings store", () => {
  it("persists updates so they survive a restart", async () => {
    await useSettingsStore.getState().update({ focusMinutes: 50, autoStartBreaks: true, theme: "dark" });
    // Simulate a restart: fresh store state, load from the database.
    useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: false });
    await useSettingsStore.getState().load();
    expect(useSettingsStore.getState().settings).toMatchObject({ focusMinutes: 50, autoStartBreaks: true, theme: "dark" });
  });

  it("applies the theme to the document", async () => {
    await useSettingsStore.getState().update({ theme: "dark" });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("amoled")).toBe(false);

    await useSettingsStore.getState().update({ theme: "amoled" });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("amoled")).toBe(true);

    // Retro is a style that combines with any colour mode.
    await useSettingsStore.getState().update({ themeStyle: "retro" });
    expect(document.documentElement.classList.contains("retro")).toBe(true);
    expect(document.documentElement.classList.contains("amoled")).toBe(true);

    await useSettingsStore.getState().update({ themeStyle: "normal", theme: "light" });
    expect(document.documentElement.classList.contains("retro")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.classList.contains("amoled")).toBe(false);
    expect(localStorage.getItem("sprigtime.theme")).toBe("light");
  });

  it("applies the animation preference", async () => {
    await useSettingsStore.getState().update({ motion: "reduced" });
    expect(document.documentElement.classList.contains("reduce-motion")).toBe(true);
    await useSettingsStore.getState().update({ motion: "full" });
    expect(document.documentElement.classList.contains("reduce-motion")).toBe(false);
  });

  it("turns the old 'retro' colour mode into the Retro style in light mode", () => {
    const s = sanitiseSettings({ ...DEFAULT_SETTINGS, theme: "retro" as never });
    expect(s).toMatchObject({ themeStyle: "retro", theme: "light" });
  });

  it("clamps out-of-range values", async () => {
    expect(sanitiseSettings({ ...DEFAULT_SETTINGS, focusMinutes: 0, longBreakInterval: 99, volume: 3, dailyGoalMinutes: -5 })).toMatchObject({
      focusMinutes: 1,
      longBreakInterval: 12,
      volume: 1,
      dailyGoalMinutes: 0,
    });
    await useSettingsStore.getState().update({ shortBreakMinutes: 1000 });
    expect((await settingsRepo.get()).shortBreakMinutes).toBe(60);
  });
});
