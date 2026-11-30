// Keyboard shortcuts that people can rebind.
//
// A binding is stored as a readable string such as "Space", "R", "Shift+F" or
// "Mod+1": modifiers in a fixed order, then the key. An empty string means the
// action has no shortcut. Plain functions only, so this is easy to test.
//
// "Mod" is the main shortcut key of the system: Cmd on a Mac and Ctrl
// everywhere else. That way the same settings (and backups) work on every
// computer. On a Mac the Control key is still available as "Ctrl", and on
// Windows and Linux the Windows or Super key is "Meta".

export type ShortcutAction =
  | "toggle"
  | "reset"
  | "skip"
  | "focus"
  | "shortBreak"
  | "longBreak"
  | "newTask"
  | "goTimer"
  | "goTasks"
  | "goHistory"
  | "goStats"
  | "goSettings";

export type KeyBindings = Record<ShortcutAction, string>;

export const SHORTCUT_ACTIONS: { id: ShortcutAction; label: string }[] = [
  { id: "toggle", label: "Start, pause or resume" },
  { id: "reset", label: "Reset the current session" },
  { id: "skip", label: "Skip to the next session" },
  { id: "focus", label: "Switch to focus" },
  { id: "shortBreak", label: "Switch to a short break" },
  { id: "longBreak", label: "Switch to a long break" },
  { id: "newTask", label: "New task" },
  { id: "goTimer", label: "Go to Timer" },
  { id: "goTasks", label: "Go to Tasks" },
  { id: "goHistory", label: "Go to History" },
  { id: "goStats", label: "Go to Statistics" },
  { id: "goSettings", label: "Go to Settings" },
];

export const DEFAULT_BINDINGS: KeyBindings = {
  toggle: "Space",
  reset: "R",
  skip: "S",
  focus: "F",
  shortBreak: "B",
  longBreak: "L",
  newTask: "N",
  goTimer: "Mod+1",
  goTasks: "Mod+2",
  goHistory: "Mod+3",
  goStats: "Mod+4",
  goSettings: "Mod+5",
};

const MODIFIERS = ["Mod", "Ctrl", "Alt", "Shift", "Meta"] as const;

// Apple keyboards put the main shortcut key on Cmd. The user agent says so in
// Safari, in the macOS web view used by the desktop build and on iPads.
export function isMacKeyboard(): boolean {
  return typeof navigator !== "undefined" && /Macintosh|Mac OS X|iPhone|iPad/.test(navigator.userAgent);
}

// Keys that can't be used: on their own they're modifiers, and Escape and Tab
// are needed to cancel and to move around the app with the keyboard.
const RESERVED = new Set(["Control", "Alt", "Shift", "Meta", "AltGraph", "CapsLock", "Escape", "Tab", "Dead", "Unidentified", "Process"]);

interface KeyLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

// The key part of a binding. Letters and digits come from the physical key, so
// Shift+1 is "Shift+1" rather than "Shift+!", and letters are always upper case.
function keyName(e: KeyLike): string | null {
  if (RESERVED.has(e.key)) return null;
  if (e.code && /^Digit[0-9]$/.test(e.code)) return e.code.slice(5);
  if (e.code && /^Numpad[0-9]$/.test(e.code)) return `Num${e.code.slice(6)}`;
  // Option on a Mac (and AltGr elsewhere) turns letters into other characters,
  // such as Option+F giving "ƒ". Use the letter printed on the key instead.
  if (e.altKey && e.code && /^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
  if (e.key === " ") return "Space";
  if (e.key === "+") return "Plus";
  if (e.key.length === 1) return e.key.toUpperCase();
  return e.key; // Enter, Backspace, ArrowUp, F5 and so on
}

// The binding string for a key press, or null if it can't be bound.
export function comboFromEvent(e: KeyLike, mac = isMacKeyboard()): string | null {
  const key = keyName(e);
  if (!key) return null;
  // Cmd on a Mac and Ctrl elsewhere both become "Mod".
  const mod = mac ? e.metaKey : e.ctrlKey;
  const ctrl = mac && e.ctrlKey;
  const meta = !mac && e.metaKey;
  const mods = [mod && "Mod", ctrl && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", meta && "Meta"].filter(Boolean);
  return [...mods, key].join("+");
}

// The separate keys of a binding, for showing each in its own box.
export function comboKeys(combo: string): string[] {
  return combo ? combo.split("+") : [];
}

// What a key is called on each system. Bindings are stored with the neutral
// names (Ctrl, Alt, Meta); only the labels change.
export function keyLabel(key: string, os: "macos" | "windows" | "other"): string {
  if (key === "Mod") return os === "macos" ? "Cmd" : "Ctrl";
  if (os === "macos") {
    if (key === "Meta") return "Cmd";
    if (key === "Alt") return "Option";
  }
  if (os === "windows" && key === "Meta") return "Win";
  if (key === "Meta") return "Super";
  return key;
}

export function comboLabel(combo: string, os: "macos" | "windows" | "other"): string {
  return comboKeys(combo)
    .map((k) => keyLabel(k, os))
    .join("+");
}

// True when a binding has no Mod, Ctrl, Alt or Meta, i.e. it would type a
// character. Those are ignored while you type in a text field.
export function isPlainKey(combo: string): boolean {
  return !/(^|\+)(Mod|Ctrl|Alt|Meta)\+/.test(combo);
}

function isValidCombo(v: unknown): v is string {
  if (typeof v !== "string") return false;
  if (v === "") return true;
  const parts = v.split("+");
  const key = parts.pop();
  if (!key || RESERVED.has(key)) return false;
  // Modifiers must be known, in the fixed order, and not repeated.
  let last = -1;
  for (const m of parts) {
    const i = MODIFIERS.indexOf(m as (typeof MODIFIERS)[number]);
    if (i <= last) return false;
    last = i;
  }
  return true;
}

// Older versions saved the main shortcut key by its own name. A key this
// system can't record under that name is the main key from another computer
// (Ctrl from Windows or Linux, Cmd from a Mac), so it becomes "Mod".
function toModKey(combo: string, mac: boolean): string {
  if (!combo) return combo;
  const parts = combo.split("+");
  const key = parts.pop() as string;
  const foreign = mac ? "Meta" : "Ctrl";
  const mods = new Set(parts.map((m) => (m === foreign ? "Mod" : m)));
  return [...MODIFIERS.filter((m) => mods.has(m)), key].join("+");
}

// Fill in missing actions with defaults, drop anything malformed, and make sure
// no key combination is used twice (the first action in the list keeps it).
export function normaliseBindings(raw: unknown, mac = isMacKeyboard()): KeyBindings {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_BINDINGS };
  const used = new Set<string>();
  for (const { id } of SHORTCUT_ACTIONS) {
    const stored = input[id];
    const value = isValidCombo(stored) ? toModKey(stored, mac) : DEFAULT_BINDINGS[id];
    if (value && used.has(value)) {
      out[id] = "";
    } else {
      out[id] = value;
      if (value) used.add(value);
    }
  }
  return out;
}

export function findAction(bindings: KeyBindings, combo: string): ShortcutAction | undefined {
  if (!combo) return undefined;
  return SHORTCUT_ACTIONS.find(({ id }) => bindings[id] === combo)?.id;
}

export interface RebindResult {
  bindings: KeyBindings;
  // The action that lost this combination because it now belongs to another one.
  displaced?: ShortcutAction;
}

// Give `action` the combination. If another action had it, that one is left
// without a shortcut (and reported) so a key never does two things.
export function rebind(bindings: KeyBindings, action: ShortcutAction, combo: string): RebindResult {
  const next = { ...bindings };
  const displaced = findAction(bindings, combo);
  if (displaced && displaced !== action) next[displaced] = "";
  next[action] = combo;
  return { bindings: next, displaced: displaced !== action ? displaced : undefined };
}

export function labelFor(action: ShortcutAction): string {
  return SHORTCUT_ACTIONS.find((a) => a.id === action)?.label ?? action;
}
