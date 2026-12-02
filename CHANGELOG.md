# Changelog

## 1.0.1 (2026-12-02)

- The tooltip of the New task button names a changed shortcut the way your system does (Ctrl or Cmd).
- A damaged backup with an empty entry is refused with a clear message.
- The Data section of Settings says that each device keeps its own data, on every system.
- Removed an unused Google Gradle plugin, unused icons and other leftovers from the project templates. The Gradle download is now checked against its SHA-256.

## 1.0.0 (2026-12-01)

First release of Sprigtime: Windows, macOS and Linux (Tauri 2) and Android (Capacitor 8) from one React codebase, fully offline, GPL-3.0-or-later.

### Timer
- Timestamp-based engine: start, pause, resume, reset, skip and switch session type. Long break after every N focus sessions.
- Sessions are recorded as completed, interrupted or skipped. Only completed focus sessions count as Pomodoros.
- Recovery after the app is closed: a session that ended meanwhile is recorded once, at its real end time.
- Optional auto-start of the next session, only if the end was noticed within a minute.
- A backwards jump of the system clock pauses the session instead of letting it run on.
- Every timer change goes through one queue and one database transaction, with two guards against duplicate records.

### Tasks, history and statistics
- Tasks with description, priority, estimate and progress; pick the active task on the timer.
- History grouped by local day, with filters for period, day, type and result.
- Statistics: focus time, Pomodoros, daily average, streaks, charts by hour, day, week or month, 7-day trend, comparison with the previous period, and focus time per task.

### Settings and data
- Session lengths, interval, auto-start, automatic transition, daily goal.
- Two styles, Normal and Retro, each with System, Light, Dark and AMOLED (pure black) colours. Retro is a handheld-RPG look with text-box panels, press-down buttons, a menu cursor, pixel headings and timer (Jersey 10), a tiled background and a 20-block progress bar; its dark mode is a night-time palette.
- Animations: screens slide in, lists stagger in, dialogs grow in, buttons give under a press, and colours cross-fade when the theme changes. The Animations setting (System, Full, Reduced) swaps movement for plain fades when reduced.
- Notifications for focus and break endings, notification sound, test notification.
- In-app sounds (chime, bell, soft, digital beep, chiptune), volume, ticking sound.
- JSON backup export, validated import (add to or replace your data), reset all data.

### Platforms
- Android: exact alarms (USE_EXACT_ALARM on Android 13+, no prompt; SCHEDULE_EXACT_ALARM only on Android 12), falling back to inexact alarms if the user turns them off. Two notification channels (with and without sound), own status-bar icon, adaptive launcher icon and splash screen. Backups go to Documents/Sprigtime.
- Desktop (Windows, macOS, Linux): a Rust thread fires the notification on time while the window is minimised and wakes the app to record the session. Remembers window size and position, allows only one running copy, title bar follows the theme. Backups go to Downloads.
- Windows: `.exe` installer and `.msi`, Windows 10 and 11.
- macOS: universal `.dmg` (Apple silicon and Intel), macOS 10.15 and newer. Built on a Mac or by GitHub Actions; unsigned, so the first launch is right-click, Open.
- Linux packages: AppImage (any distro), `.deb` and `.rpm`, built in Docker on Debian 12 so they run on distros from 2022 on. The app turns off WebKitGTK's DMA-BUF renderer by default, which otherwise shows a blank window on some NVIDIA, Wayland and WSL setups.
- Keyboard shortcut labels follow the system: Cmd and Option on a Mac, Win on Windows, Super on Linux.
- The main shortcut key is Cmd on a Mac and Ctrl on Windows and Linux, so the defaults are Cmd+1 to Cmd+5 on a Mac and Ctrl+1 to Ctrl+5 elsewhere. Shortcuts saved on one system work on the other after a backup is restored. Option+letter shortcuts on a Mac record the letter, not the special character it types.
- Desktop windows always have the system title bar with minimise, maximise and close buttons, including on GNOME, which normally shows only close.
- `.github/workflows/build.yml` builds every platform on GitHub's machines after the tests pass.

### Look and feel
- App icon: a pixel-art tomato kitchen timer on a transparent background everywhere, drawn in code so every size from 16 px to 1024 px is pixel-sharp, with a simpler hand-tuned version for the smallest sizes. The Android status-bar icon and the browser tab icon use the same artwork, and the Android splash screen shows it on deep navy.
- Fira Sans everywhere, bundled with the app; Jersey 10 for headings and the timer in the Retro theme.
- Responsive layout: side navigation on wide screens, bottom tabs on phones, safe-area padding for Android.
- Keyboard shortcuts for every action, rebindable in Settings: click Change and press any key or combination (Ctrl, Alt, Shift). Escape cancels, Clear removes a shortcut, Reset to defaults restores them all. A key can only belong to one action; taking it from another action is announced. Tooltips show the current keys. Plain-key shortcuts are ignored while typing in a field.
- Visible focus rings, 44 px touch targets, reduced-motion support.

### Security and privacy
- No network requests, accounts, analytics or API keys. A strict content security policy on every platform blocks inline and outside scripts and any outgoing connection.
- Android: app data is excluded from Google cloud backups and device-to-device transfer, the file provider only covers the app's private cache, and storage permission is asked for only on Android 10 and older.
- Backup import refuses files over 20 MB, text longer than the task form allows and impossible counts, and keeps only known fields from each record. Tests replay each of these hostile files.
- Desktop: the file-saving command only creates plain file names in Downloads (no folders, leading dots or Windows device names such as CON), and the notification command ignores invalid times and over-long text.
- Builds: every GitHub Actions step is pinned to an exact commit, each desktop build publishes SHA-256 checksums, and `SECURITY.md` explains how to report a problem privately.
- Dependency scans at release: `npm audit` and `cargo audit` report no known vulnerabilities.
- Release signing never stores the keystore password: `npm run android:release` asks for it with hidden input and passes it to that one build only. The key file lives outside the project, and `keystore.properties` (the key's location only) is git-ignored.

### Open source
- Licensed GPL-3.0-or-later. All runtime dependencies (59 npm packages, 240 Rust crates) use FOSS licences; `npm run licenses` re-checks the npm side.

## Test results

| Check | Result |
|---|---|
| Type check | clean |
| Unit and component tests | 121 passing |
| Rust tests | 3 passing |
| End-to-end tests (desktop and phone sizes) | 12 passing, also repeated 108 times without a failure |
| Windows build | installer and MSI build without warnings; the app launches and renders |
| Android build | debug and signed release APKs build and install |
| Android on a phone | signed release on a phone with Android 17: every screen, and a one-minute session in the background whose notification came 24 ms after the end |
| Android behaviour on the emulator | permission prompt on first Start; correct time after the process was killed and the app reopened; notification delivered by Android with the app killed; exact alarm fired on the second it was due |
| Linux build | `.deb`, `.rpm` and AppImage build in Docker (Debian 12) |
| Linux on a clean system | the `.deb` installs on fresh Debian 12 with its dependencies, the app starts and renders correctly (screenshot in `dist-linux/`) |
| Linux on a desktop | the AppImage runs as a window on Ubuntu 26.04 (WSL), once its sound library is present and the DMA-BUF renderer is off (now automatic) |
| macOS | the universal `.dmg` installs and runs on a GitHub macOS machine: import, tasks, timer and statistics |

Not yet tested: notifications and sound on a Mac, the `.rpm` on Fedora, Android 7 to 12, and desktop notification delivery from the installed apps.

## Known limitations

- Android: in deep Doze (phone idle, unplugged and still for a long time) Android only lets an app fire allow-while-idle alarms about once every 9 minutes, so a short break ending soon after a focus alert can be held back a little.
- Android: if exact alarms are turned off for the app in system settings, alerts fall back to inexact and can be late.
- Android: some phone makers' battery savers kill background apps and can drop alerts. Set the app's battery usage to Unrestricted.
- Desktop: the notification needs the app running (minimised is fine). If the app is closed, the session is still recorded the next time you open it.
- In-app sounds only play while the app is open; the system notification sound covers the background.
- Each device keeps its own data. Use export and import to move it.
- Keep-screen-on uses the Screen Wake Lock API, which some older Android WebViews don't support.
