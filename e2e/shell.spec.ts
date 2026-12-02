import { expect, test, type Page } from "@playwright/test";

const visibleNav = (page: Page) => page.getByRole("navigation", { name: "Main" }).filter({ visible: true });

test("opens on the timer and navigates between sections", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("timer")).toHaveText("25:00");
  await expect(visibleNav(page)).toHaveCount(1);

  await visibleNav(page).getByRole("link", { name: "Statistics" }).click();
  await expect(page.getByRole("heading", { name: "Statistics" })).toBeVisible();
  await expect(page).toHaveURL(/#\/stats$/);
  await expect(page.getByText("No sessions recorded yet")).toBeVisible();

  await visibleNav(page).getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Timer" })).toBeVisible();
});

test("a focus session completes, is recorded once, and appears in history and statistics", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-30T09:00:00") });
  await page.goto("/");
  await page.getByRole("button", { name: /Start/ }).click();
  await expect(page.getByRole("button", { name: /Pause/ })).toBeVisible();

  await page.clock.fastForward("10:00");
  // The test clock also runs in real time, so allow a few seconds either side of 15:00.
  await expect(page.getByRole("timer")).toHaveText(/^(15:00|14:[45]\d)$/);

  await page.clock.fastForward("15:01");
  await expect(page.getByText(/Pomodoro complete/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Short break" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("timer")).toHaveText("05:00");

  await visibleNav(page).getByRole("link", { name: "History" }).click();
  await expect(page.locator("main li").filter({ hasText: "Completed" })).toHaveCount(1);

  await visibleNav(page).getByRole("link", { name: "Statistics" }).click();
  await page.getByRole("radio", { name: "Today" }).click();
  await expect(page.getByText("25 min").first()).toBeVisible();
});

test("a running session survives a reload and keeps its end time", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-30T09:00:00") });
  await page.goto("/");
  await page.getByRole("button", { name: /Start/ }).click();
  await page.clock.fastForward("05:00");

  await page.reload();
  await expect(page.getByRole("button", { name: /Pause/ })).toBeVisible();
  // The test clock keeps running in real time after the reload, so allow a few
  // seconds; what matters is that it carried on from 20:00 instead of restarting at 25:00.
  await expect(page.getByRole("timer")).toHaveText(/^(20:00|19:[45]\d)$/);
});

test("a session that ended while the app was closed is recorded on reopen", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-30T09:00:00") });
  await page.goto("/");
  await page.getByRole("button", { name: /Start/ }).click();
  await expect(page.getByRole("button", { name: /Pause/ })).toBeVisible();

  // "Close" the app by leaving it, let an hour pass, then come back.
  await page.goto("about:blank");
  await page.clock.fastForward("01:00:00");
  await page.goto("/");

  await expect(page.getByRole("radio", { name: "Short break" })).toHaveAttribute("aria-checked", "true");
  await visibleNav(page).getByRole("link", { name: "History" }).click();
  await expect(page.locator("main li").filter({ hasText: "Completed" })).toHaveCount(1);
  // Recorded at its real end (09:25), not when the app was reopened (10:00). Time format is locale-dependent.
  await expect(page.getByText(/09:00.*09:25/)).toBeVisible();
});

test("tasks can be created and chosen on the timer", async ({ page }) => {
  await page.goto("/#/tasks");
  await page.getByRole("button", { name: /New task/ }).click();
  await page.getByLabel("Title").fill("Plan the week");
  await page.getByLabel("Estimated Pomodoros").fill("3");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("heading", { name: "Plan the week" })).toBeVisible();

  await page.getByRole("button", { name: /Focus on this/ }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole("combobox", { name: "Working on" })).toHaveValue(/.+/);
  await expect(page.getByText("0 of 3")).toBeVisible();
});

test("settings persist across a reload", async ({ page }) => {
  await page.goto("/#/settings");
  const focus = page.getByLabel("Focus", { exact: true });
  await focus.fill("40");
  await focus.press("Enter");
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.getByLabel("Focus", { exact: true })).toHaveValue("40");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/#/");
  await expect(page.getByRole("timer")).toHaveText("40:00");
});
