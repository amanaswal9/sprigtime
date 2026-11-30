import { platform } from "@/services/platform";
import type { MotionPreference, ThemePreference, ThemeStyle } from "@/types";

// The chosen theme is also kept in localStorage so index.html can apply it
// before the first paint. Without that you'd see a flash of the light theme.
const THEME_KEY = "sprigtime.theme";
const STYLE_KEY = "sprigtime.style";

let media: MediaQueryList | null = null;
let currentTheme: ThemePreference = "system";
let currentStyle: ThemeStyle = "normal";

function systemIsDark(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
}

function paint() {
  const amoled = currentTheme === "amoled";
  const dark = amoled || currentTheme === "dark" || (currentTheme === "system" && systemIsDark());
  const root = document.documentElement;

  // Colours fade between themes instead of snapping. The class is removed
  // again shortly after, so normal hover effects stay instant.
  root.classList.add("theme-changing");
  window.setTimeout(() => root.classList.remove("theme-changing"), 400);

  root.classList.toggle("dark", dark);
  root.classList.toggle("amoled", amoled);
  root.classList.toggle("retro", currentStyle === "retro");
  // Native chrome (Android status bar icons, Windows title bar) should match.
  void platform().applyTheme(dark).catch(() => {});
}

// Motion: the .reduce-motion class swaps slides and pops for plain fades
// (see the motion rules in styles/index.css).
let motionMedia: MediaQueryList | null = null;
let currentMotion: MotionPreference = "system";

function paintMotion() {
  const osReduces = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reduce = currentMotion === "reduced" || (currentMotion === "system" && osReduces);
  document.documentElement.classList.toggle("reduce-motion", reduce);
}

export function applyMotion(pref: MotionPreference) {
  currentMotion = pref;
  if (!motionMedia && typeof matchMedia === "function") {
    motionMedia = matchMedia("(prefers-reduced-motion: reduce)");
    motionMedia.addEventListener("change", () => {
      if (currentMotion === "system") paintMotion();
    });
  }
  paintMotion();
}

export function applyTheme(theme: ThemePreference, style: ThemeStyle) {
  currentTheme = theme;
  currentStyle = style;
  try {
    localStorage.setItem(THEME_KEY, theme);
    localStorage.setItem(STYLE_KEY, style);
  } catch {
    // Storage blocked: the theme still applies until the app is closed.
  }

  // In "system" mode, follow the OS when it switches between light and dark.
  if (!media && typeof matchMedia === "function") {
    media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", () => {
      if (currentTheme === "system") paint();
    });
  }
  paint();
}
