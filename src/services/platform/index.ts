import { detectPlatform, isDesktop } from "./detect";
import type { PlatformService } from "./types";
import { createWebPlatform } from "./web";

export type * from "./types";
export { PLATFORM_NAME, detectPlatform, isDesktop } from "./detect";

let instance: PlatformService | null = null;

// Resolve the adapter for the current runtime. Native adapters are loaded with
// dynamic import, so the Capacitor and Tauri packages are only fetched in the
// build that uses them.
export async function initPlatform(): Promise<PlatformService> {
  if (instance) return instance;
  const kind = detectPlatform();
  if (kind === "android") {
    instance = (await import("./capacitor")).createCapacitorPlatform();
  } else if (isDesktop(kind)) {
    instance = (await import("./tauri")).createTauriPlatform(kind);
  } else {
    instance = createWebPlatform();
  }
  return instance;
}

// Synchronous access once `initPlatform()` has resolved (it runs before the app renders).
export function platform(): PlatformService {
  if (!instance) throw new Error("Platform not initialised: call initPlatform() before rendering.");
  return instance;
}

// Test hook: install a fake adapter.
export function setPlatformForTests(p: PlatformService | null) {
  instance = p;
}
