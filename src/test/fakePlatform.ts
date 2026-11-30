// Test helper that swaps the real platform adapter for one made of spies.
import { vi } from "vitest";
import { setPlatformForTests, type AppLifecycleHandlers, type PlatformService } from "@/services/platform";

// A recording fake of the platform adapter for store and component tests.
export function installFakePlatform() {
  // Lifecycle handlers the app registers, kept so tests can fire them by hand.
  const handlers: AppLifecycleHandlers[] = [];
  const fake = {
    kind: "web" as const,
    getNotificationPermission: vi.fn<PlatformService["getNotificationPermission"]>(async () => "granted"),
    requestNotificationPermission: vi.fn<PlatformService["requestNotificationPermission"]>(async () => "granted"),
    scheduleNotification: vi.fn<PlatformService["scheduleNotification"]>(async () => {}),
    cancelNotification: vi.fn<PlatformService["cancelNotification"]>(async () => {}),
    onLifecycle: vi.fn<PlatformService["onLifecycle"]>((h: AppLifecycleHandlers) => {
      handlers.push(h);
      return () => {};
    }),
    setKeepAwake: vi.fn<PlatformService["setKeepAwake"]>(async () => {}),
    applyTheme: vi.fn<PlatformService["applyTheme"]>(async () => {}),
    saveTextFile: vi.fn<PlatformService["saveTextFile"]>(async () => ({ location: "test" })),
  } satisfies PlatformService;
  setPlatformForTests(fake);
  // resume() and due() stand in for the app coming back to the front and a native alarm firing.
  return {
    fake,
    resume: () => handlers.forEach((h) => h.onResume?.()),
    due: () => handlers.forEach((h) => h.onTimerDue?.()),
  };
}
