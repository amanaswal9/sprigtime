import type { PlatformKind } from "./types";

interface Env {
  __TAURI_INTERNALS__?: unknown;
  Capacitor?: { getPlatform?: () => string; isNativePlatform?: () => boolean };
  navigator?: { userAgent?: string };
}

// Work out which runtime we are in without importing any native package.
// - Tauri 2 injects `window.__TAURI_INTERNALS__`. Which desktop it is comes from
//   the web view's user agent (WebView2, WKWebView and WebKitGTK all say).
// - Capacitor injects `window.Capacitor` with `getPlatform()`.
export function detectPlatform(w: unknown = globalThis): PlatformKind {
  const env = w as Env;
  if (env.__TAURI_INTERNALS__) {
    const ua = env.navigator?.userAgent ?? "";
    if (/Macintosh|Mac OS X/.test(ua)) return "macos";
    if (/Windows/.test(ua)) return "windows";
    return "linux";
  }
  if (env.Capacitor?.isNativePlatform?.() && env.Capacitor.getPlatform?.() === "android") return "android";
  return "web";
}

export type DesktopKind = Extract<PlatformKind, "windows" | "macos" | "linux">;

// Desktop builds (Tauri) on any operating system.
export function isDesktop(kind: PlatformKind): kind is DesktopKind {
  return kind === "windows" || kind === "macos" || kind === "linux";
}

export const PLATFORM_NAME: Record<PlatformKind, string> = {
  web: "the browser",
  android: "Android",
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
};
