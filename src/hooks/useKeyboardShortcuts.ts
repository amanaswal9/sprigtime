import { useEffect } from "react";
import { useNavigate } from "react-router";
import { comboFromEvent, findAction, isPlainKey, type ShortcutAction } from "@/features/shortcuts/keybindings";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTimerStore } from "@/stores/timerStore";

const ROUTES: Partial<Record<ShortcutAction, string>> = {
  goTimer: "/",
  goTasks: "/tasks",
  goHistory: "/history",
  goStats: "/stats",
  goSettings: "/settings",
};

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return el.isContentEditable || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

// Global keyboard shortcuts, using whatever keys are set in Settings.
// The Settings screen pauses this while it records a new key (it stops the
// event before it gets here).
export function useKeyboardShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      const combo = comboFromEvent(e);
      if (!combo) return;
      const action = findAction(useSettingsStore.getState().settings.keyBindings, combo);
      if (!action) return;

      // Keys that type characters are left alone while you write in a field,
      // and nothing fires behind an open dialog.
      if (document.querySelector("dialog[open]")) return;
      if (isPlainKey(combo) && isTyping(e.target)) return;
      // A focused button or link already reacts to Space and Enter itself.
      const tag = (e.target as HTMLElement | null)?.tagName;
      if ((combo === "Space" || combo === "Enter") && (tag === "BUTTON" || tag === "A")) return;

      e.preventDefault();
      const timer = useTimerStore.getState();
      const running = timer.state?.status === "running";
      const route = ROUTES[action];
      if (route) {
        void navigate(route);
        return;
      }
      switch (action) {
        case "toggle":
          void timer.toggle();
          break;
        case "reset":
          void timer.reset();
          break;
        case "skip":
          void timer.skip();
          break;
        case "focus":
          if (!running) void timer.switchType("focus");
          break;
        case "shortBreak":
          if (!running) void timer.switchType("shortBreak");
          break;
        case "longBreak":
          if (!running) void timer.switchType("longBreak");
          break;
        case "newTask":
          // The Tasks screen opens its "New task" dialog when it sees this.
          void navigate("/tasks", { state: { newTask: Date.now() } });
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}
