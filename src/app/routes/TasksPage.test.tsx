// Tests for the Tasks screen: the empty state, the add and edit dialog,
// completing and deleting, and sending a task to the timer.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { tasksRepo } from "@/services/database/repositories";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTasksStore } from "@/stores/tasksStore";
import { resetTimerStoreForTests, useTimerStore } from "@/stores/timerStore";
import { freshDb } from "@/test/db";
import { installFakePlatform } from "@/test/fakePlatform";
import { DEFAULT_SETTINGS } from "@/types";
import TasksPage from "./TasksPage";

// Each test starts from an empty database with default settings and a ready
// timer, since the screen reads from all three stores.
beforeEach(async () => {
  await freshDb();
  installFakePlatform();
  resetTimerStoreForTests();
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true });
  await useTimerStore.getState().init();
  useTasksStore.setState({ tasks: [], loaded: false, error: null });
  await useTasksStore.getState().load();
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <TasksPage />
    </MemoryRouter>,
  );

describe("Tasks screen", () => {
  it("shows a helpful empty state", async () => {
    renderPage();
    expect(await screen.findByText("No tasks yet")).toBeInTheDocument();
  });

  it("creates a task through the dialog", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /New task/ }));
    await user.type(screen.getByLabelText("Title"), "Write chapter 3");
    await user.type(screen.getByLabelText("Description"), "Outline first");
    await user.selectOptions(screen.getByLabelText("Priority"), "high");
    await user.clear(screen.getByLabelText("Estimated Pomodoros"));
    await user.type(screen.getByLabelText("Estimated Pomodoros"), "4");
    await user.click(screen.getByRole("button", { name: "Add task" }));

    expect(await screen.findByRole("heading", { name: "Write chapter 3" })).toBeInTheDocument();
    const [t] = await tasksRepo.list();
    expect(t).toMatchObject({ title: "Write chapter 3", description: "Outline first", priority: "high", estimatedSessions: 4 });
  });

  it("validates the title", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /New task/ }));
    await user.click(screen.getByRole("button", { name: "Add task" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/title/);
    expect(await tasksRepo.list()).toHaveLength(0);
  });

  it("edits, completes, reopens and deletes a task", async () => {
    const user = userEvent.setup();
    await useTasksStore.getState().create({ title: "Draft", estimatedSessions: 2 });
    renderPage();

    await user.click(await screen.findByRole("button", { name: /Edit/ }));
    const title = screen.getByLabelText("Title");
    await user.clear(title);
    await user.type(title, "Final draft");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("heading", { name: "Final draft" })).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /Mark Final draft as completed/ }));
    expect(await screen.findByText("Nothing open right now")).toBeInTheDocument();

    // Switch to the Completed filter to find the task and reopen it.
    await user.click(screen.getByRole("radio", { name: /Completed/ }));
    await user.click(await screen.findByRole("checkbox", { name: /Reopen Final draft/ }));
    await user.click(screen.getByRole("radio", { name: /Open/ }));
    expect(await screen.findByRole("heading", { name: "Final draft" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Delete/ }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete task" }));
    expect(await screen.findByText("No tasks yet")).toBeInTheDocument();
    expect(await tasksRepo.list()).toHaveLength(0);
  });

  it("'Focus on this' makes the task active on the timer", async () => {
    const user = userEvent.setup();
    const t = await useTasksStore.getState().create({ title: "Inbox zero" });
    renderPage();
    await user.click(await screen.findByRole("button", { name: /Focus on this/ }));
    await vi.waitFor(() => expect(useTimerStore.getState().state?.taskId).toBe(t.id));
  });
});
