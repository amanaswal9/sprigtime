// Tests for the timer store: saving state, scheduling and cancelling system
// notifications, recovery at launch, and overlapping calls.
import { configFromSettings, initialState, start } from "@/features/timer/engine";
import { sessionsRepo, tasksRepo, timerRepo } from "@/services/database/repositories";
import { freshDb } from "@/test/db";
import { installFakePlatform } from "@/test/fakePlatform";
import { DEFAULT_SETTINGS } from "@/types";
import { MINUTE } from "@/utils/date";
import { numericId } from "@/utils/id";
import { useSettingsStore } from "./settingsStore";
import { resetTimerStoreForTests, useTimerStore } from "./timerStore";

const T0 = new Date(2026, 10, 30, 9, 0).getTime();
let now = T0;

// Date.now is mocked, so a test moves time by setting `now`.
beforeEach(async () => {
  now = T0;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  await freshDb();
  resetTimerStoreForTests();
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true });
});

const timer = () => useTimerStore.getState();

describe("timer store", () => {
  it("creates and persists a fresh focus session on first launch", async () => {
    installFakePlatform();
    await timer().init();
    expect(timer().state).toMatchObject({ type: "focus", status: "idle" });
    expect((await timerRepo.get())?.sessionId).toBe(timer().state?.sessionId);
  });

  it("start persists the running state and schedules one OS notification", async () => {
    const { fake } = installFakePlatform();
    await timer().init();
    await timer().start();
    const s = timer().state!;
    expect(s.status).toBe("running");
    expect((await timerRepo.get())?.status).toBe("running");
    expect(fake.scheduleNotification).toHaveBeenCalledTimes(1);
    expect(fake.scheduleNotification).toHaveBeenCalledWith(
      expect.objectContaining({ id: numericId(s.sessionId), at: T0 + 25 * MINUTE, title: "Focus session complete" }),
    );
  });

  it("pause cancels the notification; resume schedules it again for the new end", async () => {
    const { fake } = installFakePlatform();
    await timer().init();
    await timer().start();
    now = T0 + 10 * MINUTE;
    await timer().pause();
    expect(fake.cancelNotification).toHaveBeenCalledTimes(1);
    now = T0 + 40 * MINUTE;
    await timer().start();
    expect(fake.scheduleNotification).toHaveBeenLastCalledWith(expect.objectContaining({ at: T0 + 55 * MINUTE }));
  });

  it("completes on reconcile, records once, and announces the finish", async () => {
    installFakePlatform();
    await timer().init();
    await timer().start();
    now = T0 + 25 * MINUTE + 100;
    // Three overlapping reconciles must still record the session only once.
    await Promise.all([timer().reconcile(), timer().reconcile(), timer().reconcile()]);
    expect(await sessionsRepo.count()).toBe(1);
    expect(timer().state?.type).toBe("shortBreak");
    expect(timer().lastFinished?.session.outcome).toBe("completed");
    expect(timer().sessionsVersion).toBe(1);
  });

  it("recovers a session that ended while the app was closed", async () => {
    installFakePlatform();
    const cfg = configFromSettings(DEFAULT_SETTINGS);
    const task = await tasksRepo.create({ title: "Report" }, T0);
    const running = start({ ...initialState(cfg, () => "closed-session"), taskId: task.id }, T0).state;
    await timerRepo.save(running);

    now = T0 + 5 * 60 * MINUTE; // reopened five hours later
    await timer().init();

    const [rec] = await sessionsRepo.list();
    expect(rec).toMatchObject({ id: "closed-session", outcome: "completed", endedAt: T0 + 25 * MINUTE });
    expect(timer().state).toMatchObject({ type: "shortBreak", status: "idle" });
    expect((await tasksRepo.get(task.id))?.completedSessions).toBe(1);

    // Launching again records nothing more.
    resetTimerStoreForTests();
    await timer().init();
    expect(await sessionsRepo.count()).toBe(1);
  });

  it("re-schedules the notification for a session still running at launch", async () => {
    const { fake } = installFakePlatform();
    const cfg = configFromSettings(DEFAULT_SETTINGS);
    const running = start(initialState(cfg, () => "still-running"), T0).state;
    await timerRepo.save(running);
    now = T0 + 5 * MINUTE;
    await timer().init();
    expect(timer().state?.status).toBe("running");
    expect(fake.scheduleNotification).toHaveBeenCalledWith(expect.objectContaining({ id: numericId("still-running"), at: T0 + 25 * MINUTE }));
  });

  it("app resume and native due events both reconcile", async () => {
    const platform = installFakePlatform();
    await timer().init();
    await timer().start();
    now = T0 + 26 * MINUTE;
    platform.resume();
    platform.due();
    await timer().reconcile(); // waits for the queue
    expect(await sessionsRepo.count()).toBe(1);
  });

  it("does not schedule a notification when they are turned off", async () => {
    const { fake } = installFakePlatform();
    useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS, notificationsEnabled: false } });
    await timer().init();
    await timer().start();
    expect(fake.scheduleNotification).not.toHaveBeenCalled();
  });

  it("schedules the first notification once permission is granted from the prompt", async () => {
    const { fake } = installFakePlatform();
    let perm: "prompt" | "granted" = "prompt";
    fake.getNotificationPermission.mockImplementation(async () => perm);
    // The user answers the prompt only after the timer has already started.
    fake.requestNotificationPermission.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 20));
      perm = "granted";
      return "granted";
    });
    // Like the real adapters: nothing is scheduled without permission.
    const scheduled: number[] = [];
    fake.scheduleNotification.mockImplementation(async (n) => {
      if (perm === "granted") scheduled.push(n.at);
    });
    await timer().init();
    await timer().start();
    expect(scheduled).toEqual([T0 + 25 * MINUTE]);
  });

  it("a fast double toggle pauses and then resumes", async () => {
    installFakePlatform();
    await timer().init();
    await timer().start();
    await Promise.all([timer().toggle(), timer().toggle()]);
    expect(timer().state?.status).toBe("running");
  });

  it("completing a session cancels its own OS alarm", async () => {
    const { fake } = installFakePlatform();
    await timer().init();
    await timer().start();
    const id = numericId(timer().state!.sessionId);
    now = T0 + 25 * MINUTE;
    await timer().reconcile();
    expect(fake.cancelNotification).toHaveBeenCalledWith(id);
  });

  it("turning notifications off mid-session cancels the pending alarm", async () => {
    const { fake } = installFakePlatform();
    await timer().init();
    await timer().start();
    useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS, notificationsEnabled: false } });
    await timer().rescheduleNotification();
    expect(fake.cancelNotification).toHaveBeenCalledWith(numericId(timer().state!.sessionId));
  });

  it("a stale commit cancels the abandoned session's alarm and adopts the stored state", async () => {
    const { fake } = installFakePlatform();
    await timer().init();
    await timer().start();
    const oldId = timer().state!.sessionId;
    // Something else (e.g. a data reset) replaced the stored timer.
    const fresh = initialState(configFromSettings(DEFAULT_SETTINGS), () => "fresh");
    await timerRepo.save(fresh);
    now = T0 + 25 * MINUTE;
    await timer().reconcile();
    expect(timer().state?.sessionId).toBe("fresh");
    expect(fake.cancelNotification).toHaveBeenCalledWith(numericId(oldId));
    expect(await sessionsRepo.count()).toBe(0);
  });

  it("reset records an interrupted session", async () => {
    installFakePlatform();
    await timer().init();
    await timer().start();
    now = T0 + 6 * MINUTE;
    await timer().reset();
    const [rec] = await sessionsRepo.list();
    expect(rec).toMatchObject({ outcome: "interrupted", actualMs: 6 * MINUTE });
    expect(timer().state).toMatchObject({ type: "focus", status: "idle", remainingMs: 25 * MINUTE });
  });
});
