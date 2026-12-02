# Sprigtime

A free and open source focus timer, built around the Pomodoro technique, for Windows, macOS, Linux and Android. One React and TypeScript codebase, packaged with Tauri for the desktop and Capacitor for Android.

| Platform | Packages | Runs on |
|---|---|---|
| Windows | `.exe` installer, `.msi` | Windows 10 and 11 |
| macOS | `.dmg` (Apple silicon and Intel in one) | macOS 10.15 Catalina and newer |
| Linux | AppImage (any distro), `.deb` (Debian, Ubuntu, Mint, Pop!_OS), `.rpm` (Fedora, openSUSE, RHEL) | distros from 2022 on (glibc 2.35+) with WebKitGTK 4.1 |
| Android | `.apk` | Android 7.0 and newer |

Everything stays on your device. There are no accounts, no servers, no ads and no tracking, and the app works fully offline.

## Demo

![Sprigtime running on Windows, macOS, Linux and Android](docs/media/sprigtime-demo.gif)

The full video (76 seconds, no sound):


https://github.com/user-attachments/assets/6d32a035-145e-4f02-9380-2be9877f41fb


The tasks and history shown are example data. You can also [download the video](https://github.com/amanaswal9/sprigtime/raw/main/docs/media/sprigtime-demo.mp4) (3 MB).

## Screenshots

| Timer | Statistics |
|---|---|
| ![Timer on Windows](docs/media/windows/timer.png) | ![Statistics on macOS](docs/media/macos/statistics.png) |
| Windows, dark | macOS, dark |
| ![Timer on Linux](docs/media/linux/timer.png) | ![Retro style on Windows](docs/media/windows/retro-light.png) |
| Linux, light | Windows, Retro style in light |

<p>
  <img src="docs/media/android/timer.png" width="32%" alt="Timer on Android">
  <img src="docs/media/android/tasks.png" width="32%" alt="Tasks on Android">
  <img src="docs/media/android/statistics.png" width="32%" alt="Statistics on Android">
</p>

Every screen on each system:

<details>
<summary>Windows</summary>
<p>
  <img src="docs/media/windows/timer.png" width="49%" alt="Timer on Windows">
  <img src="docs/media/windows/tasks.png" width="49%" alt="Tasks on Windows">
  <img src="docs/media/windows/history.png" width="49%" alt="History on Windows">
  <img src="docs/media/windows/statistics.png" width="49%" alt="Statistics on Windows">
  <img src="docs/media/windows/settings.png" width="49%" alt="Settings on Windows">
</p>
</details>

<details>
<summary>macOS</summary>
<p>
  <img src="docs/media/macos/timer.png" width="49%" alt="Timer on macOS">
  <img src="docs/media/macos/tasks.png" width="49%" alt="Tasks on macOS">
  <img src="docs/media/macos/history.png" width="49%" alt="History on macOS">
  <img src="docs/media/macos/statistics.png" width="49%" alt="Statistics on macOS">
  <img src="docs/media/macos/settings.png" width="49%" alt="Settings on macOS">
</p>
</details>

<details>
<summary>Linux</summary>
<p>
  <img src="docs/media/linux/timer.png" width="49%" alt="Timer on Linux">
  <img src="docs/media/linux/tasks.png" width="49%" alt="Tasks on Linux">
  <img src="docs/media/linux/history.png" width="49%" alt="History on Linux">
  <img src="docs/media/linux/statistics.png" width="49%" alt="Statistics on Linux">
  <img src="docs/media/linux/settings.png" width="49%" alt="Settings on Linux">
</p>
</details>

<details>
<summary>Android</summary>
<p>
  <img src="docs/media/android/timer.png" width="32%" alt="Timer on Android">
  <img src="docs/media/android/tasks.png" width="32%" alt="Tasks on Android">
  <img src="docs/media/android/history.png" width="32%" alt="History on Android">
  <img src="docs/media/android/statistics.png" width="32%" alt="Statistics on Android">
  <img src="docs/media/android/settings.png" width="32%" alt="Settings on Android">
</p>
</details>

## Features

Timer
- Focus, short break and long break (25, 5 and 15 minutes by default, long break after every 4 focus sessions). All of it is adjustable.
- Start, pause, resume, reset, skip, and switch between session types.
- Keeps correct time when minimised, when the device sleeps, when Android suspends the app, and after the app is closed and reopened. A session that ended while the app was closed is recorded once, at its real end time.
- Optional auto-start for breaks and focus sessions.
- Progress ring, time in the window title, keep-screen-on, and a short banner when a session ends.

Tasks
- Create, edit, delete, complete and reopen tasks with a description, priority and estimated Pomodoros.
- Pick the task you're working on from the timer. Completed focus sessions count toward it.

History and statistics
- Every session is kept as completed, interrupted or skipped. Filter by period, a specific day, session type and result.
- Focus time per day, week and month, Pomodoro counts, daily average, current and best streak.
- Charts by hour, day, week or month with a 7-day trend line, comparison with the previous period, and focus time per task.

Settings
- Session lengths, long-break interval, auto-start, daily focus goal.
- Two styles, Normal and Retro, each in Light, Dark or AMOLED (pure black), or following the system. Retro is a handheld-RPG look: text-box panels, chunky buttons, a menu cursor, pixel headings and timer, and a block progress bar.
- Smooth screen, list and dialog animations, with a Reduced option (soft fades only) that follows the system by default.
- Notifications for focus and break endings, with or without sound.
- Five completion sounds (including a chiptune one), volume control and an optional ticking sound.
- Export a JSON backup, import one (checked first, then added to or replacing your data), or reset everything.
- Keyboard shortcuts on the desktop, and you can set your own keys for every action in Settings.

## Built with

| Part | Tools |
|---|---|
| Interface | React 19, TypeScript 6, Vite 8, Tailwind CSS 4, Lucide icons |
| Fonts | Fira Sans, plus Jersey 10 for the Retro theme (both SIL Open Font License), bundled with the app |
| State | Zustand 5 |
| Storage | IndexedDB through Dexie 4 |
| Charts | Recharts 3 |
| Android | Capacitor 8 with Local Notifications, App and Filesystem |
| Desktop | Tauri 2 (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux) with notification, window-state and single-instance plugins |
| Tests | Vitest, React Testing Library, fake-indexeddb, Playwright |

Every library that ships in the app is open source, and `npm run licenses` checks the npm ones. The app draws its window with the web view that comes with the system: WebKitGTK on Linux is open source, while WebView2 on Windows, WKWebView on macOS and Android System WebView belong to those systems and are not part of this project. On a Windows 10 computer without WebView2, the installer downloads it from Microsoft.

## Getting started

You need Node.js 22 or newer. Platform setup (Rust, JDK, Android SDK) is covered in [docs/development.md](docs/development.md).

```powershell
npm install
npm run dev
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Run in the browser at http://localhost:5173 |
| `npm test` | Unit and component tests |
| `npm run test:e2e` | End-to-end tests in Chromium at desktop and phone sizes |
| `npm run typecheck` | Type-check without building |
| `npm run build` | Build the web app into `dist/` |
| `npm run tauri:dev` | Desktop app with hot reload |
| `npm run tauri:build` | Desktop packages for the system you're on (`.exe`/`.msi`, `.dmg`, or `.deb`/`.rpm`/AppImage) |
| `npm run linux:docker` | Linux packages built in Docker, from any system, into `dist-linux/` |
| `npm run android:apk` | Android debug APK |
| `npm run android:release` | Android release APK (signed if `android/keystore.properties` exists) |
| `npm run android:open` | Open the Android project in Android Studio |
| `npm run icons` | Regenerate every app icon from the pixel-art sprite in `scripts/pixel-icon.mjs` |
| `npm run licenses` | Check that every runtime dependency has a FOSS licence |

## Build output

| Build | Path |
|---|---|
| Windows installer | `src-tauri/target/release/bundle/nsis/Sprigtime_1.0.0_x64-setup.exe` |
| Windows MSI | `src-tauri/target/release/bundle/msi/Sprigtime_1.0.0_x64_en-US.msi` |
| macOS | `src-tauri/target/universal-apple-darwin/release/bundle/dmg/` (built on a Mac or by GitHub Actions) |
| Linux | `dist-linux/` (Docker) or `src-tauri/target/release/bundle/{deb,rpm,appimage}/` |
| Android debug APK | `android/app/build/outputs/apk/debug/app-debug.apk` |
| Android release APK | `android/app/build/outputs/apk/release/app-release.apk` |

## Project layout

```
src/            the app (React + TypeScript)
  app/          entry point, routes, startup
  components/   UI, grouped by screen
  features/     timer engine, statistics, backup (plain TypeScript, unit tested)
  hooks/        React hooks
  services/     database, notifications, audio, theme, platform adapters
  stores/       app state (Zustand)
  styles/       design tokens and global CSS
src-tauri/      desktop shell for Windows, macOS and Linux (Rust)
android/        Android project (Capacitor)
e2e/            end-to-end tests (Playwright)
assets/         icon sources
scripts/        icon generation, licence check
packaging/      Linux Docker build and smoke test
.github/        GitHub Actions build for every platform
docs/           architecture and development notes, screenshots and demo video
licenses/       licence texts of bundled third-party assets
```

## Privacy

The app makes no network requests and has no accounts, analytics or API keys. Your data lives in the app's private storage on each device, which other apps can't read, and on Android it is left out of cloud backups and phone-to-phone transfers. Each device keeps its own data; move it between them with Settings, Data, Export and Import. An exported backup is a plain JSON file of your tasks, sessions and settings, so keep it wherever you would keep other personal files.

## Documentation

- [docs/architecture.md](docs/architecture.md): how the app is put together
- [docs/development.md](docs/development.md): setup, builds, release signing, troubleshooting
- [CHANGELOG.md](CHANGELOG.md): changes, test results and known limitations

## Licence

Sprigtime is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. See [LICENSE](LICENSE).

It is distributed in the hope that it will be useful, but without any warranty; without even the implied warranty of merchantability or fitness for a particular purpose.

Fira Sans and Jersey 10 are licensed under the SIL Open Font License 1.1 ([licenses/OFL-1.1-Fira-Sans.txt](licenses/OFL-1.1-Fira-Sans.txt), [licenses/OFL-1.1-Jersey-10.txt](licenses/OFL-1.1-Jersey-10.txt)). Other dependencies keep their own open source licences (MIT, Apache-2.0, ISC, BSD, MPL-2.0 and similar).

Pomodoro and the Pomodoro Technique are registered trademarks of Francesco Cirillo. Sprigtime is an independent project and is not affiliated with or endorsed by him. The name is used here only to describe the time management method the app follows.
