import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import {
  DEFAULT_BINDINGS,
  SHORTCUT_ACTIONS,
  comboFromEvent,
  comboKeys,
  comboLabel,
  keyLabel,
  labelFor,
  rebind,
  type ShortcutAction,
} from "@/features/shortcuts/keybindings";
import { keyNaming } from "@/features/shortcuts/useShortcutHint";
import { useSettingsStore } from "@/stores/settingsStore";
import { SettingsSection } from "./SettingsParts";

// Lets people choose their own keys. Click Change, press the new combination,
// and it's saved. Escape cancels. A combination can only belong to one action:
// taking it from another action leaves that one without a shortcut, and we say so.
export function ShortcutsSection() {
  const bindings = useSettingsStore((s) => s.settings.keyBindings);
  const update = useSettingsStore((s) => s.update);
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Cmd and Option on a Mac, Win on Windows.
  const naming = keyNaming();

  useEffect(() => {
    if (!recording) return;

    // Capture phase on window runs before the app's own shortcut handler, so
    // the keys pressed here are recorded instead of triggering their actions.
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(null);
        return;
      }
      const combo = comboFromEvent(e);
      if (!combo) return; // only a modifier so far; wait for the actual key
      const { bindings: next, displaced } = rebind(bindings, recording, combo);
      void update({ keyBindings: next });
      setNotice(displaced ? `${comboLabel(combo, naming)} was used for "${labelFor(displaced)}", which now has no shortcut.` : null);
      setRecording(null);
    };
    // Clicking anywhere else stops recording.
    const onPointer = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-recording]")) setRecording(null);
    };

    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, [recording, bindings, update, naming]);

  const isDefault = SHORTCUT_ACTIONS.every(({ id }) => bindings[id] === DEFAULT_BINDINGS[id]);

  return (
    <SettingsSection title="Keyboard shortcuts" description="Click Change and press the keys you want. Press Escape to cancel.">
      {SHORTCUT_ACTIONS.map(({ id, label }) => {
        const isRecording = recording === id;
        const keys = comboKeys(bindings[id]);
        return (
          <div key={id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm" data-recording={isRecording || undefined}>
            <span className="text-muted">{label}</span>
            <div className="flex items-center gap-2">
              <span className="flex min-h-8 items-center gap-1.5" aria-live="polite">
                {isRecording ? (
                  <span className="rounded-md border border-dashed border-accent px-2 py-0.5 text-xs text-accent">Press keys</span>
                ) : keys.length ? (
                  keys.map((k) => (
                    <kbd key={k} className="min-w-7 whitespace-nowrap rounded-md border border-line bg-bg px-2 py-0.5 text-center text-xs">
                      {keyLabel(k, naming)}
                    </kbd>
                  ))
                ) : (
                  <span className="text-xs text-muted">Not set</span>
                )}
              </span>
              <Button
                variant="ghost"
                className="!min-h-8 !px-2.5 text-xs"
                aria-label={`Change shortcut for ${label}`}
                onClick={() => {
                  setNotice(null);
                  setRecording(isRecording ? null : id);
                }}
              >
                {isRecording ? "Cancel" : "Change"}
              </Button>
              <Button
                variant="ghost"
                className="!min-h-8 !px-2.5 text-xs"
                aria-label={`Clear shortcut for ${label}`}
                disabled={!bindings[id] || isRecording}
                onClick={() => void update({ keyBindings: { ...bindings, [id]: "" } })}
              >
                Clear
              </Button>
            </div>
          </div>
        );
      })}

      {notice && (
        <p role="status" className="py-3 text-sm text-warning">
          {notice}
        </p>
      )}

      <div className="flex justify-end py-3">
        <Button
          variant="secondary"
          disabled={isDefault}
          onClick={() => {
            setRecording(null);
            setNotice(null);
            void update({ keyBindings: { ...DEFAULT_BINDINGS } });
          }}
        >
          Reset to defaults
        </Button>
      </div>
    </SettingsSection>
  );
}
