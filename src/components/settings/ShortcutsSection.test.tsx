// Tests for the shortcut editor in Settings: recording keys, taking a key from
// another action, modifiers, and clearing or resetting.
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/app/App";
import { DEFAULT_BINDINGS } from "@/features/shortcuts/keybindings";
import { settingsRepo } from "@/services/database/repositories";
import { useSettingsStore } from "@/stores/settingsStore";
import { resetTimerStoreForTests, useTimerStore } from "@/stores/timerStore";
import { freshDb } from "@/test/db";
import { installFakePlatform } from "@/test/fakePlatform";
import { DEFAULT_SETTINGS } from "@/types";

// The app opens straight on the Settings screen with the default shortcuts.
beforeEach(async () => {
  await freshDb();
  installFakePlatform();
  resetTimerStoreForTests();
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS, keyBindings: { ...DEFAULT_BINDINGS } }, loaded: true });
  await useTimerStore.getState().init();
  location.hash = "#/settings";
});

const bindings = () => useSettingsStore.getState().settings.keyBindings;

describe("custom keyboard shortcuts", () => {
  it("records a new key, saves it, and the new key works", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Change shortcut for Start, pause or resume" }));
    expect(screen.getByText("Press keys")).toBeInTheDocument();

    await user.keyboard("p");
    await waitFor(() => expect(bindings().toggle).toBe("P"));
    expect((await settingsRepo.get()).keyBindings.toggle).toBe("P");

    // The old key no longer starts the timer; the new one does.
    // Blur the focused button first, or Space would just press it.
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => {
      await user.keyboard(" ");
    });
    expect(useTimerStore.getState().state?.status).toBe("idle");
    await act(async () => {
      await user.keyboard("p");
    });
    await waitFor(() => expect(useTimerStore.getState().state?.status).toBe("running"));
  });

  it("takes a key from another action and says so", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Change shortcut for Skip to the next session" }));
    await user.keyboard("r");
    await waitFor(() => expect(bindings().skip).toBe("R"));
    expect(bindings().reset).toBe("");
    expect(screen.getByRole("status")).toHaveTextContent('R was used for "Reset the current session"');
  });

  it("records combinations with modifiers", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Change shortcut for Go to Statistics" }));
    // The test browser isn't a Mac, so Control is the main key and is saved as Mod.
    await user.keyboard("{Control>}{Shift>}s{/Shift}{/Control}");
    await waitFor(() => expect(bindings().goStats).toBe("Mod+Shift+S"));
  });

  it("Escape cancels, Clear removes, and Reset restores the defaults", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Change shortcut for Switch to focus" }));
    await user.keyboard("{Escape}");
    expect(bindings().focus).toBe("F");

    await user.click(screen.getByRole("button", { name: "Clear shortcut for Switch to focus" }));
    await waitFor(() => expect(bindings().focus).toBe(""));
    expect(screen.getAllByText("Not set").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Reset to defaults" }));
    await waitFor(() => expect(bindings()).toEqual(DEFAULT_BINDINGS));
  });
});
