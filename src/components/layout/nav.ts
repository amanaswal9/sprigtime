import { ChartColumn, History, ListTodo, Settings, Timer, type LucideIcon } from "lucide-react";
import type { ShortcutAction } from "@/features/shortcuts/keybindings";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  // The keyboard shortcut action that opens this screen (keys are set in Settings).
  shortcut: ShortcutAction;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Timer", icon: Timer, shortcut: "goTimer" },
  { to: "/tasks", label: "Tasks", icon: ListTodo, shortcut: "goTasks" },
  { to: "/history", label: "History", icon: History, shortcut: "goHistory" },
  { to: "/stats", label: "Statistics", icon: ChartColumn, shortcut: "goStats" },
  { to: "/settings", label: "Settings", icon: Settings, shortcut: "goSettings" },
];
