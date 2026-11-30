// Tests for keyboard shortcuts: reading key presses, labels on each system,
// and keeping bindings valid and unique.
import {
  DEFAULT_BINDINGS,
  comboFromEvent,
  comboKeys,
  comboLabel,
  keyLabel,
  findAction,
  isPlainKey,
  normaliseBindings,
  rebind,
} from "./keybindings";

// A small stand-in for a KeyboardEvent, with no modifiers unless given.
const key = (k: string, code = "", mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) => ({
  key: k,
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
});

describe("reading key presses", () => {
  it("names plain keys", () => {
    expect(comboFromEvent(key(" ", "Space"))).toBe("Space");
    expect(comboFromEvent(key("r", "KeyR"))).toBe("R");
    expect(comboFromEvent(key("Enter", "Enter"))).toBe("Enter");
    expect(comboFromEvent(key("ArrowUp", "ArrowUp"))).toBe("ArrowUp");
    expect(comboFromEvent(key("+", "Equal", { shiftKey: true }))).toBe("Shift+Plus");
  });

  it("puts modifiers in a fixed order", () => {
    // The second argument says whether we're on a Mac.
    expect(comboFromEvent(key("1", "Digit1", { ctrlKey: true }), false)).toBe("Mod+1");
    expect(comboFromEvent(key("F", "KeyF", { shiftKey: true, ctrlKey: true, altKey: true }), false)).toBe("Mod+Alt+Shift+F");
    expect(comboFromEvent(key("k", "KeyK", { metaKey: true }), false)).toBe("Meta+K");
  });

  it("uses Cmd as the main key on a Mac", () => {
    expect(comboFromEvent(key("1", "Digit1", { metaKey: true }), true)).toBe("Mod+1");
    expect(comboFromEvent(key("1", "Digit1", { ctrlKey: true }), true)).toBe("Ctrl+1");
    expect(comboFromEvent(key("1", "Digit1", { ctrlKey: true, metaKey: true }), true)).toBe("Mod+Ctrl+1");
  });

  it("reads the letter on the key when Option changes the character", () => {
    expect(comboFromEvent(key("ƒ", "KeyF", { altKey: true }), true)).toBe("Alt+F");
  });

  it("uses the physical digit with Shift", () => {
    expect(comboFromEvent(key("!", "Digit1", { shiftKey: true }))).toBe("Shift+1");
    expect(comboFromEvent(key("1", "Numpad1"))).toBe("Num1");
  });

  it("refuses modifiers on their own, Escape and Tab", () => {
    expect(comboFromEvent(key("Control", "ControlLeft", { ctrlKey: true }))).toBeNull();
    expect(comboFromEvent(key("Shift", "ShiftLeft", { shiftKey: true }))).toBeNull();
    expect(comboFromEvent(key("Escape", "Escape"))).toBeNull();
    expect(comboFromEvent(key("Tab", "Tab"))).toBeNull();
  });

  it("splits a binding into keys and spots plain keys", () => {
    expect(comboKeys("Ctrl+Shift+F")).toEqual(["Ctrl", "Shift", "F"]);
    expect(comboKeys("")).toEqual([]);
    expect(isPlainKey("Shift+F")).toBe(true);
    expect(isPlainKey("Ctrl+1")).toBe(false);
    expect(isPlainKey("Mod+1")).toBe(false);
  });
});

describe("key labels", () => {
  it("uses each system's names for modifier keys", () => {
    expect(comboLabel("Meta+Alt+K", "macos")).toBe("Cmd+Option+K");
    expect(comboLabel("Meta+K", "windows")).toBe("Win+K");
    expect(comboLabel("Meta+K", "other")).toBe("Super+K");
    expect(keyLabel("Ctrl", "macos")).toBe("Ctrl");
    expect(comboLabel("Mod+1", "macos")).toBe("Cmd+1");
    expect(comboLabel("Mod+1", "windows")).toBe("Ctrl+1");
    expect(comboLabel("Mod+1", "other")).toBe("Ctrl+1");
  });
});

describe("bindings", () => {
  it("fills in defaults and drops malformed values", () => {
    const b = normaliseBindings({ toggle: "P", reset: 42, skip: "Shift+Ctrl+S", focus: "" });
    expect(b.toggle).toBe("P");
    expect(b.reset).toBe(DEFAULT_BINDINGS.reset);
    expect(b.skip).toBe(DEFAULT_BINDINGS.skip); // modifiers in the wrong order
    expect(b.focus).toBe(""); // cleared on purpose
    expect(normaliseBindings(null)).toEqual(DEFAULT_BINDINGS);
  });

  it("turns the main key saved on another system into Mod", () => {
    expect(normaliseBindings({ goTimer: "Ctrl+1" }, false).goTimer).toBe("Mod+1");
    expect(normaliseBindings({ goTimer: "Meta+1" }, true).goTimer).toBe("Mod+1");
    // A real Control shortcut on a Mac stays as it is.
    expect(normaliseBindings({ goTimer: "Ctrl+1" }, true).goTimer).toBe("Ctrl+1");
    expect(normaliseBindings({ goTimer: "Ctrl+Meta+1" }, true).goTimer).toBe("Mod+Ctrl+1");
  });

  it("never keeps the same combination twice", () => {
    const b = normaliseBindings({ ...DEFAULT_BINDINGS, skip: "R" });
    expect(b.reset).toBe("R");
    expect(b.skip).toBe("");
  });

  it("finds the action for a combination", () => {
    expect(findAction(DEFAULT_BINDINGS, "Mod+3")).toBe("goHistory");
    expect(findAction(DEFAULT_BINDINGS, "Q")).toBeUndefined();
    expect(findAction(DEFAULT_BINDINGS, "")).toBeUndefined();
  });

  it("moves a combination from one action to another", () => {
    const { bindings, displaced } = rebind(DEFAULT_BINDINGS, "toggle", "S");
    expect(bindings.toggle).toBe("S");
    expect(bindings.skip).toBe("");
    expect(displaced).toBe("skip");
  });

  it("rebinding to the same combination changes nothing", () => {
    const { bindings, displaced } = rebind(DEFAULT_BINDINGS, "reset", "R");
    expect(bindings).toEqual(DEFAULT_BINDINGS);
    expect(displaced).toBeUndefined();
  });
});
