import { useEffect, useState } from "react";

const NAMES = ["fg", "muted", "line", "surface", "focus", "break", "accent"] as const;
export type ThemeColors = Record<(typeof NAMES)[number], string>;

function read(): ThemeColors {
  const cs = getComputedStyle(document.documentElement);
  const out = {} as ThemeColors;
  for (const n of NAMES) out[n] = cs.getPropertyValue(`--color-${n}`).trim() || "#888";
  return out;
}

// Resolved token colours for SVG charts (chart libraries set colours as
// attributes, where CSS variables are not reliable). Updates on theme change.
export function useThemeColors(): ThemeColors {
  const [colors, setColors] = useState(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setColors(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-session"] });
    return () => obs.disconnect();
  }, []);
  return colors;
}
