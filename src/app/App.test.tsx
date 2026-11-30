// Tests for the app as a whole: the timer screen, its controls, keyboard
// shortcuts and the session type tabs.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sessionsRepo } from "@/services/database/repositories";
import { useSettingsStore } from "@/stores/settingsStore";
import { resetTimerStoreForTests, useTimerStore } from "@/stores/timerStore";
import { freshDb } from "@/test/db";
import { installFakePlatform } from "@/test/fakePlatform";
import { DEFAULT_SETTINGS } from "@/types";
import { App } from "./App";

// Fresh database, fake platform and a ready timer for each test. The app uses
// hash routing, so we point it back at the timer screen.
beforeEach(async () => {
  await freshDb();
  installFakePlatform();
  resetTimerStoreForTests();
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true });
  await useTimerStore.getState().init();
  location.hash = "#/";
});

describe("App", () => {
  it("renders the timer screen and both navigations", async () => {
    render(<App />);
    expect(await screen.findByRole("timer")).toHaveTextContent("25:00");
    expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(2);
  });

  it("starts, pauses and resets from the controls and the keyboard", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Start/ }));
    expect(await screen.findByRole("button", { name: /Pause/ })).toBeInTheDocument();
    expect(useTimerStore.getState().state?.status).toBe("running");

    await user.click(screen.getByRole("button", { name: /Pause/ }));
    expect(await screen.findByRole("button", { name: /Resume/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset session" }));
    expect(await screen.findByRole("button", { name: /Start/ })).toBeInTheDocument();
    expect(await sessionsRepo.count()).toBe(1); // interrupted session recorded

    // Space toggles when focus is not in a text field or on a button.
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => {
      await user.keyboard(" ");
    });
    expect(useTimerStore.getState().state?.status).toBe("running");
  });

  it("disables switching session type while running", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Start/ }));
    expect(await screen.findByRole("radio", { name: "Long break" })).toBeDisabled();
  });
});
