// Settings screen: timer lengths, appearance, notifications, sound, data and
// keyboard shortcuts. Every change is saved straight away.
import { Bell, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { Segmented, Select, Toggle } from "@/components/common/Form";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataSection } from "@/components/settings/DataSection";
import { NumberSetting, Row, SettingsSection } from "@/components/settings/SettingsParts";
import { ShortcutsSection } from "@/components/settings/ShortcutsSection";
import { playCompletion, SOUND_LABEL, unlockAudio } from "@/services/audio/audio";
import { PLATFORM_NAME, platform, type NotificationPermission, type PlatformKind } from "@/services/platform";
import { useSettingsStore } from "@/stores/settingsStore";
import type { CompletionSound, MotionPreference, ThemePreference, ThemeStyle } from "@/types";
import { numericId } from "@/utils/id";

// Plain words for each notification permission state.
const PERMISSION_TEXT: Record<NotificationPermission, string> = {
  granted: "Allowed",
  denied: "Blocked in system settings",
  prompt: "Not asked yet",
  unsupported: "Not available here",
};

// Where to turn notifications back on, per system.
const BLOCKED_HELP: Record<PlatformKind, string> = {
  android: "Notifications are blocked. Turn them on in Android Settings, under Apps, Sprigtime, Notifications.",
  windows: "Notifications are blocked. Turn them on in Windows Settings, under System, then Notifications.",
  macos: "Notifications are blocked. Turn them on in System Settings, under Notifications, then Sprigtime.",
  linux: "Notifications are blocked. Turn them on in your desktop's notification settings.",
  web: "Notifications are blocked for this site in the browser's site settings.",
};

// Each control writes one field through the settings store, which clamps and saves it.
export default function SettingsPage() {
  const s = useSettingsStore((st) => st.settings);
  const update = useSettingsStore((st) => st.update);
  const set = (patch: Partial<typeof s>) => void update(patch);

  const [perm, setPerm] = useState<NotificationPermission | null>(null);
  const [testNote, setTestNote] = useState<string | null>(null);
  // A few labels differ on Android (task switcher, phone sound).
  const kind = platform().kind;

  // Look up the permission once on open. If the platform can't say, treat it as unsupported.
  useEffect(() => {
    void platform().getNotificationPermission().then(setPerm).catch(() => setPerm("unsupported"));
  }, []);

  // Only offered while the system hasn't asked yet. After a refusal the user has to go to system settings.
  async function askPermission() {
    setPerm(await platform().requestNotificationPermission());
  }

  // Sends a real notification a few seconds from now, asking for permission first if needed.
  async function testNotification() {
    let p = await platform().getNotificationPermission();
    if (p === "prompt") p = await platform().requestNotificationPermission();
    setPerm(p);
    if (p !== "granted") {
      setTestNote("Notifications aren't allowed, so the test can't be shown.");
      return;
    }
    await platform().scheduleNotification({
      id: numericId("test-notification"),
      title: "Test notification",
      body: "Session alerts will look like this.",
      at: Date.now() + 5000,
      sound: s.notificationSound,
    });
    setTestNote("A test notification will appear in about 5 seconds.");
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-5">
        <SettingsSection title="Timer" description="New lengths apply from the next session that hasn't started yet.">
          <NumberSetting label="Focus" value={s.focusMinutes} min={1} max={180} unit="min" onCommit={(v) => set({ focusMinutes: v })} />
          <NumberSetting label="Short break" value={s.shortBreakMinutes} min={1} max={60} unit="min" onCommit={(v) => set({ shortBreakMinutes: v })} />
          <NumberSetting label="Long break" value={s.longBreakMinutes} min={1} max={120} unit="min" onCommit={(v) => set({ longBreakMinutes: v })} />
          <NumberSetting
            label="Long break after"
            description="Completed focus sessions before a long break"
            value={s.longBreakInterval}
            min={1}
            max={12}
            unit="times"
            onCommit={(v) => set({ longBreakInterval: v })}
          />
          <Toggle
            label="Move to the next session automatically"
            description="After a focus session, switch to the break (and back). Off: stay on the same session type."
            checked={s.autoTransition}
            onChange={(v) => set({ autoTransition: v })}
          />
          {/* Starting automatically only matters when the timer moves on by itself. */}
          <Toggle label="Start breaks automatically" checked={s.autoStartBreaks} disabled={!s.autoTransition} onChange={(v) => set({ autoStartBreaks: v })} />
          <Toggle label="Start focus sessions automatically" checked={s.autoStartFocus} disabled={!s.autoTransition} onChange={(v) => set({ autoStartFocus: v })} />
          <NumberSetting
            label="Daily focus goal"
            description="0 turns the goal off"
            value={s.dailyGoalMinutes}
            min={0}
            max={1440}
            unit="min"
            onCommit={(v) => set({ dailyGoalMinutes: v })}
          />
        </SettingsSection>

        <SettingsSection title="Appearance">
          <Row label="Style" description="Retro uses pixel headings, text-box panels and a block progress bar.">
            <Segmented<ThemeStyle>
              label="Style"
              value={s.themeStyle}
              onChange={(v) => set({ themeStyle: v })}
              options={[
                { value: "normal", label: "Normal" },
                { value: "retro", label: "Retro" },
              ]}
            />
          </Row>
          <Row label="Colours">
            <Segmented<ThemePreference>
              label="Colours"
              value={s.theme}
              onChange={(v) => set({ theme: v })}
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "amoled", label: "AMOLED" },
              ]}
            />
          </Row>
          <Row label="Animations" description="Reduced keeps soft fades but no sliding. System follows your device's setting.">
            <Segmented<MotionPreference>
              label="Animations"
              value={s.motion}
              onChange={(v) => set({ motion: v })}
              options={[
                { value: "system", label: "System" },
                { value: "full", label: "Full" },
                { value: "reduced", label: "Reduced" },
              ]}
            />
          </Row>
          <Toggle
            label={s.themeStyle === "retro" ? "Show progress bar" : "Show progress ring"}
            checked={s.showProgressRing}
            onChange={(v) => set({ showProgressRing: v })}
          />
          <Toggle
            label={kind === "android" ? "Show time in the task switcher title" : "Show time in the window title"}
            checked={s.showTimeInTitle}
            onChange={(v) => set({ showTimeInTitle: v })}
          />
          <Toggle
            label="Keep the screen on while a timer runs"
            description="Only while the app is open on screen."
            checked={s.keepScreenAwake}
            onChange={(v) => set({ keepScreenAwake: v })}
          />
        </SettingsSection>

        <SettingsSection
          title="Notifications"
          description="An alert when a session ends, even if the app is in the background. The timer works without them."
        >
          <Toggle label="Notifications" checked={s.notificationsEnabled} onChange={(v) => set({ notificationsEnabled: v })} />
          <Toggle label="When a focus session ends" checked={s.notifyFocusEnd} disabled={!s.notificationsEnabled} onChange={(v) => set({ notifyFocusEnd: v })} />
          <Toggle label="When a break ends" checked={s.notifyBreakEnd} disabled={!s.notificationsEnabled} onChange={(v) => set({ notifyBreakEnd: v })} />
          <Toggle
            label="Notification sound"
            description={kind === "android" ? "Uses your phone's notification sound." : "Uses your system's notification sound."}
            checked={s.notificationSound}
            disabled={!s.notificationsEnabled}
            onChange={(v) => set({ notificationSound: v })}
          />
          <Row label="Permission" description={perm ? PERMISSION_TEXT[perm] : "Checking"}>
            {perm === "prompt" && (
              <Button variant="secondary" onClick={() => void askPermission()}>
                Allow notifications
              </Button>
            )}
            <Button variant="secondary" onClick={() => void testNotification()} disabled={!s.notificationsEnabled}>
              <Bell className="size-4" aria-hidden />
              Test
            </Button>
          </Row>
          {/* After a test we show how it went; otherwise, if notifications are blocked, how to fix it. */}
          {(testNote || perm === "denied") && (
            <p className="py-3 text-xs text-muted" role="status">
              {testNote ?? BLOCKED_HELP[kind]}
            </p>
          )}
        </SettingsSection>

        <SettingsSection title="Sound" description="Sounds played by the app while it's open.">
          <Toggle label="Sounds" checked={s.soundEnabled} onChange={(v) => set({ soundEnabled: v })} />
          <Row label="Completion sound">
            <Select
              aria-label="Completion sound"
              value={s.completionSound}
              disabled={!s.soundEnabled}
              onChange={(e) => set({ completionSound: e.target.value as CompletionSound })}
              className="!w-40"
            >
              {(Object.keys(SOUND_LABEL) as CompletionSound[]).map((k) => (
                <option key={k} value={k}>
                  {SOUND_LABEL[k]}
                </option>
              ))}
            </Select>
            {/* Browsers keep audio locked until a tap or click, so unlock it before the preview plays. */}
            <Button
              variant="secondary"
              aria-label="Play completion sound"
              disabled={!s.soundEnabled}
              onClick={async () => {
                await unlockAudio();
                playCompletion(s.completionSound, s.volume);
              }}
              className="!px-3"
            >
              <Play className="size-4" aria-hidden />
            </Button>
          </Row>
          <Row label="Volume">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              aria-label="Volume"
              disabled={!s.soundEnabled}
              value={Math.round(s.volume * 100)}
              onChange={(e) => set({ volume: Number(e.target.value) / 100 })}
              className="w-40 accent-[var(--color-accent)]"
            />
            <span className="tabular w-10 text-right text-sm text-muted">{Math.round(s.volume * 100)}%</span>
          </Row>
          <Toggle
            label="Ticking sound"
            description="A quiet tick every second during focus sessions."
            checked={s.tickingSound}
            disabled={!s.soundEnabled}
            onChange={(v) => set({ tickingSound: v })}
          />
        </SettingsSection>

        <DataSection />

        {/* Phones rarely have a keyboard, so the shortcut editor is hidden on Android. */}
        {kind !== "android" && <ShortcutsSection />}

        <div className="flex flex-col items-center gap-1 pb-2 text-center text-xs text-muted">
          <p>
            Sprigtime {__APP_VERSION__} for {PLATFORM_NAME[kind]}
          </p>
          <p>Free software under the GPL v3. No account, no tracking, works offline.</p>
        </div>
      </div>
    </>
  );
}
