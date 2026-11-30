// Tests for working out which system the app is running on.
import { detectPlatform, isDesktop } from "./detect";

// A fake window as Tauri sets it up, with a chosen user agent.
const tauri = (userAgent: string) => ({ __TAURI_INTERNALS__: {}, navigator: { userAgent } });

describe("detectPlatform", () => {
  it("returns web in a plain browser", () => {
    expect(detectPlatform({})).toBe("web");
  });

  it("tells the three desktop systems apart under Tauri", () => {
    expect(detectPlatform(tauri("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/158.0"))).toBe("windows");
    expect(detectPlatform(tauri("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15"))).toBe("macos");
    expect(detectPlatform(tauri("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15"))).toBe("linux");
    expect(isDesktop("linux")).toBe(true);
    expect(isDesktop("android")).toBe(false);
  });

  it("detects Capacitor on Android", () => {
    const Capacitor = { isNativePlatform: () => true, getPlatform: () => "android" };
    expect(detectPlatform({ Capacitor })).toBe("android");
  });

  it("treats Capacitor's web fallback as web", () => {
    const Capacitor = { isNativePlatform: () => false, getPlatform: () => "web" };
    expect(detectPlatform({ Capacitor })).toBe("web");
  });
});
