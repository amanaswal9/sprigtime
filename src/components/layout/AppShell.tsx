import { useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { TimerTicker } from "@/components/timer/TimerTicker";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { comboLabel } from "@/features/shortcuts/keybindings";
import { keyNaming } from "@/features/shortcuts/useShortcutHint";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTimerStore } from "@/stores/timerStore";
import { NAV_ITEMS } from "./nav";

// One responsive shell for both platforms:
// - wide windows (Windows desktop, tablets, phones in landscape): side rail
// - narrow screens (Android portrait): bottom tab bar, clear of the gesture bar
export function AppShell() {
  const sessionType = useTimerStore((s) => s.state?.type ?? "focus");
  const { pathname } = useLocation();
  const bindings = useSettingsStore((s) => s.settings.keyBindings);
  useKeyboardShortcuts();

  // Breaks switch the accent colour app-wide (see styles/index.css).
  useEffect(() => {
    document.documentElement.dataset.session = sessionType;
  }, [sessionType]);

  return (
    // overflow-hidden + relative keep everything (including visually hidden
    // inputs) inside the app frame, so the window itself never scrolls.
    <div className="relative flex h-full flex-col overflow-hidden md:flex-row pl-safe pr-safe">
      <TimerTicker />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <nav
        aria-label="Main"
        className="side-nav hidden md:flex md:w-56 md:shrink-0 md:flex-col md:gap-1 md:border-r md:border-line md:bg-surface md:p-3 pt-safe"
      >
        <div className="brand flex items-center gap-2 px-3 pb-4 pt-2 text-sm font-semibold tracking-wide">
          <span className="size-2.5 rounded-full bg-accent" aria-hidden />
          Sprigtime
        </div>
        {NAV_ITEMS.map(({ to, label, icon: Icon, shortcut }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            title={bindings[shortcut] ? `${label} (${comboLabel(bindings[shortcut], keyNaming())})` : label}
            className={({ isActive }) =>
              `flex min-h-10 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors ${
                isActive ? "bg-surface-2 text-fg" : "text-muted hover:bg-surface-2 hover:text-fg"
              }`
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>

      <main id="main" className="relative min-w-0 flex-1 overflow-y-auto pt-safe">
        <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-8 md:py-8">
          {/* Keyed by path so each screen plays its entrance animation when opened. */}
          <div key={pathname} className="page-enter">
            <Outlet />
          </div>
        </div>
      </main>

      <nav aria-label="Main" className="grid grid-cols-5 border-t border-line bg-surface pb-safe md:hidden">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium ${
                isActive ? "text-accent" : "text-muted"
              }`
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
