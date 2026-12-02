# Development

## 1. Environment

Versions the project was last built with on Windows 11. Newer ones should work too.

| Tool | Version | Needed for |
|---|---|---|
| Node.js / npm | 26.13 / 11.20 | everything |
| Git | 2.56 | |
| WebView2 runtime | 158 | Windows app |
| Rust (rustup, cargo), MSVC toolchain | 1.100.1 | Windows app |
| Visual Studio 2022 Build Tools (C++), Windows SDK 10.0.26100 | | Windows app (Rust linker) |
| JDK (Microsoft OpenJDK) | 21.0.13 | Android build |
| Android Studio, SDK platform API 36, Build-Tools 36.0.0, Platform-Tools, Command-line Tools | | Android build |
| `JAVA_HOME` (system), `ANDROID_HOME` (user) | set | Android build |

### Installing the tools

Run in PowerShell, then open a new terminal so PATH updates apply.

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```
```powershell
winget install --id Rustlang.Rustup
```
```powershell
winget install --id Microsoft.OpenJDK.21
```
```powershell
winget install --id Google.AndroidStudio
```

After installing Android Studio, open it once and finish the setup wizard (it installs the Android SDK, platform-tools and build-tools). In SDK Manager make sure Android 16 (API 36) SDK Platform and Android SDK Command-line Tools are installed.

### Environment variables

```powershell
[Environment]::SetEnvironmentVariable("JAVA_HOME", (Split-Path (Split-Path (Get-Command java).Source)), "User")
```
```powershell
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
```

Alternatively point Gradle at Android Studio's bundled JDK: `JAVA_HOME = C:\Program Files\Android\Android Studio\jbr`.

Verify:

```powershell
rustc --version; cargo --version; java -version; echo $env:ANDROID_HOME
```


## 2. Everyday development

```powershell
npm install
npm run dev          # browser at http://localhost:5173, hot reload
npm test             # unit + component tests
npm run typecheck
npm run test:e2e     # Playwright (first run: npx playwright install chromium)
```

Most work happens in the browser. Notifications, background suspension and file saving behave differently on the real platforms, so check those on Android and on each desktop system you can reach.

The web adapter's notifications only work while the tab is open, and the browser pane/tab must allow notifications.

## 3. Windows (Tauri 2)

Requirements: Rust stable ≥ 1.90 (MSVC toolchain), VS Build Tools with "Desktop development with C++", WebView2 (built into Windows 11; the installer downloads it on Windows 10 if missing). Supports Windows 10 and 11, x64.

```powershell
npm run tauri:dev      # desktop window against the Vite dev server, hot reload
npm run tauri:build    # release build + installers
```

Output:

- `src-tauri/target/release/bundle/nsis/Sprigtime_1.0.0_x64-setup.exe` - per-user installer, no admin rights needed
- `src-tauri/target/release/bundle/msi/Sprigtime_1.0.0_x64_en-US.msi`
- `src-tauri/target/release/sprigtime.exe` - the bare executable

The first build compiles all Rust crates (5 to 15 minutes); later builds are incremental.

Window behaviour: size and position are remembered; a second launch focuses the running window instead of opening another; the title bar follows the app theme. Closing the window quits the app.

Notifications on Windows

- Shown by a native timer in Rust, so they fire on time even when the window is minimised.
- The app has to be running (minimised is fine). If it's closed, no toast appears; the session is still recorded correctly next time you open the app.
- They appear under the app's name only for the installed app (the installer registers its identity). In `tauri dev` or when running `target\release\sprigtime.exe` directly they may show under another name or not at all.
- Windows hides them during Do Not Disturb or Focus, and they can be turned off per app in Windows Settings, under System, then Notifications.

## 3a. Linux

The Linux packages can be built on any system with Docker, including Windows:

```powershell
npm run linux:docker
```

That builds inside Debian 12 (`packaging/linux/Dockerfile`) and writes three packages to `dist-linux/`:

| Package | For |
|---|---|
| `Sprigtime_1.0.0_amd64.AppImage` | Any distro. Make it executable and run it. |
| `Sprigtime_1.0.0_amd64.deb` | Debian, Ubuntu, Linux Mint, Pop!_OS, elementary and friends |
| `Sprigtime-1.0.0-1.x86_64.rpm` | Fedora, openSUSE, RHEL, Rocky, Alma |

Debian 12 is an older base on purpose: what's built against it also runs on newer distros. The packages need WebKitGTK 4.1, which every current distro ships; the `.deb` and `.rpm` pull it in automatically and the AppImage uses the system copy.

To check a build actually runs, the smoke test installs the `.deb` in a clean container, starts the app on a virtual screen and saves a screenshot to `dist-linux/linux-screenshot.png`:

```powershell
docker run --rm -v "${PWD}/dist-linux:/pkgs" -v "${PWD}/packaging/linux:/scripts" debian:bookworm sh /scripts/smoke-test.sh
```

On a Linux machine you can also build directly: install the prerequisites from the [Tauri Linux guide](https://v2.tauri.app/start/prerequisites/#linux) and run `npm run tauri:build`.

Notifications use the desktop's normal notification service (GNOME, KDE, Xfce and others). Arch users can install the `.deb` with `debtap` or simply use the AppImage; a Flatpak for Flathub can be added later.

## 3b. macOS

macOS builds need a Mac. On a Mac with Xcode Command Line Tools, Rust and Node.js:

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm ci
npx tauri build --target universal-apple-darwin
```

The `.dmg` lands in `src-tauri/target/universal-apple-darwin/release/bundle/dmg/` and runs on both Apple silicon and Intel Macs, macOS 10.15 and newer.

Without a Mac, GitHub builds it for free (see section 3c).

The build isn't signed with an Apple Developer ID (that needs a paid Apple account). The first time, macOS says it can't check the developer: right-click the app, choose Open, then Open again. After that it opens normally. Signing and notarisation can be added later through `bundle.macOS.signingIdentity` in `src-tauri/tauri.conf.json`.

Keyboard shortcuts use Cmd where Windows and Linux use Ctrl (Cmd+1 to Cmd+5 switch screens) and show Cmd and Option on a Mac. Notifications can be turned off in System Settings, under Notifications.

## 3c. Building every platform with GitHub Actions

`.github/workflows/build.yml` builds Windows, macOS, Linux and Android on GitHub's machines (free for public repositories) after running the tests and the licence check. It starts when you push a version tag, or by hand from the repository's Actions tab:

```powershell
git tag v1.0.0
git push --tags
```

Each platform's packages are attached to the run as a downloadable artifact. For a version tag, the last job also publishes the desktop packages as a GitHub release, with notes from `.github/release-notes/<tag>.md`. The signed APK is built locally (section 4) and attached to the release by hand.

## 4. Android (Capacitor 8)

Requirements: JDK 21, Android Studio with SDK platform API 36, `ANDROID_HOME`. Runs on Android 7.0 (API 24) and newer.

```powershell
npm run android:apk       # build web app, sync, assemble the debug APK
npm run android:open      # open the project in Android Studio (run on a device/emulator from there)
```

After changing web code, always sync (`npm run android:sync`, included in `android:apk`), or Android keeps the old UI.

### Install on a phone

Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

- Copy and open: copy the APK to the phone and open it; allow "Install unknown apps" for your file manager when asked.
- USB: enable Developer options, then USB debugging, connect, then:
  ```powershell
  & "$env:ANDROID_HOME\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
  ```

`-r` reinstalls over an existing copy and keeps its data. A debug APK and a release APK are signed with different keys, so Android won't install one over the other: uninstall first (this deletes the app's data, so export a backup first).

### Release APK

1. Create a signing key once, outside the project folder, and keep it and its password backed up. Without them you can never update the installed app.
   ```powershell
   & "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v -keystore "$HOME\sprigtime-release.jks" -keyalg RSA -keysize 2048 -validity 10000 -alias sprigtime -dname "CN=Sprigtime"
   ```
2. Create `android/keystore.properties` (git-ignored). It only says where the key is; the password never goes in a file:
   ```
   storeFile=C:/path/to/sprigtime-release.jks
   keyAlias=sprigtime
   ```
3. Build:
   ```powershell
   npm run android:release
   ```
   It asks for the keystore password (typing is hidden), passes it to Gradle for that one build through the `SPRIGTIME_KEYSTORE_PASSWORD` environment variable, and clears it afterwards. Gradle runs without its background daemon so no process keeps the password. Output: `android/app/build/outputs/apk/release/app-release.apk`. A release build started any other way stops with "No keystore password"; without `keystore.properties` you get `app-release-unsigned.apk`, which Android refuses to install.
4. For later releases, raise `versionCode` (and `versionName`) in `android/app/build.gradle`.

### App identity

Package name `com.personal.sprigtime` (`capacitor.config.ts`, `android/app/build.gradle`). Choose the final one before installing a copy you'll keep: a different package name is a different app, with separate data.

### Android background behaviour

- When the app leaves the screen, Android may suspend its WebView; JavaScript stops. The timer doesn't depend on it: when a session starts, the end notification is handed to Android, and on return the app recomputes everything from timestamps and records a finished session once.
- Alerts use exact alarms with "allow while idle", so they fire on time while the app is in the background or killed. Permissions: `USE_EXACT_ALARM` on Android 13+ (granted at install, no prompt); `SCHEDULE_EXACT_ALARM` on Android 12/12L only (granted by default there); none needed on Android 11 and older.
- If exact alarms are turned off for the app (Settings, then Apps, then Sprigtime, then Alarms & reminders, Android 12+), the app falls back to inexact alarms without nagging. Inexact alarms were measured arriving late by up to ~75% of the remaining time (an 18-minute window for a 25-minute session).
- In deep Doze (screen off, unplugged, stationary for a long time) Android allows an app's allow-while-idle alarms at most about once every 9 minutes, so a break ending less than 9 minutes after a focus alert can be held back slightly. Normal use (phone recently used or charging) isn't affected.
- Recorded session times never depend on any of this; they come from timestamps.
- `USE_EXACT_ALARM` is restricted on Google Play to alarm, timer and calendar apps. A focus timer qualifies, but a Play listing would have to declare it.
- Some manufacturers (Xiaomi, Huawei, OnePlus, Samsung "deep sleeping apps") kill background apps aggressively and may drop scheduled notifications. If alerts go missing, set the app's battery usage to Unrestricted (Settings, then Apps, then Sprigtime, then Battery).
- Android 13+ asks for notification permission the first time you start a timer. If you deny it, the timer works without alerts; re-enable in Settings, then Apps, then Sprigtime, then Notifications.
- Auto-start of the next session only happens if the app notices the end within a minute. If the phone was asleep longer, the next session waits for you.
- Backups are saved to `Documents/Sprigtime/`. On Android 10 and older the app asks for storage permission the first time.

## 5. Icons and splash

- Source: `scripts/pixel-icon.mjs`. The icon is pixel art defined in code: a 31 x 31 sprite for 32 px and up, and a hand-tuned 15 x 15 sprite that keeps the 16 to 24 px sizes readable. Every icon has a transparent background. On Android 8 and later the adaptive icon is a transparent background layer plus the tomato, kept inside the middle 72% so launcher masks never clip it. Some launchers fill the shape behind a transparent icon with white. The splash screen uses its own colour, navy `#0B1858` (`splash_background`).
- `npm run icons` regenerates everything from it: the desktop icons in `src-tauri/icons/` (including `icon.ico` and the macOS `icon.icns`), the Android launcher, adaptive and status-bar icons, `public/favicon.svg`, and the master image `assets/app-icon.png`.
- Each size is drawn at a whole-pixel scale (2x, 4x, 8x and so on) so the pixel art stays sharp instead of being resampled.
- Cargo does not notice when only the icon files change. After `npm run icons`, run `cargo clean --release -p sprigtime` in `src-tauri` before the next desktop build, or the app keeps its old icon.
- Android splash: `res/drawable/splash.xml` (Android 7 to 11) and the `windowSplashScreen*` items in `res/values/styles.xml` (Android 12+).
- Notification status-bar icon: `res/drawable/ic_stat_sprigtime.xml` (single colour).

## 6. Tests

| Command | Scope |
|---|---|
| `npm test` | Engine, statistics, backup, database (fake-indexeddb), stores, and screen tests (jsdom) |
| `npm run test:e2e` | The production build in Chromium at 1100×760 and Pixel 7 sizes, with a fake clock for full sessions, reloads and "closed for an hour" recovery |

What the automated tests can't cover - check by hand on a device: notification delivery and sound, alarm timing in deep Doze, permission prompts, file saving locations, the Windows toast.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `tauri dev`: port 5173 in use | Stop the other Vite server; the port is fixed so Tauri can find it |
| `linker link.exe not found` | Install VS Build Tools with the C++ workload, restart the terminal |
| `'java' is not recognized` | Open a new terminal after installing the JDK (PATH only updates in new windows) |
| Gradle: `SDK location not found` | Set `ANDROID_HOME`, or create `android/local.properties` with `sdk.dir=C:\\path\\to\\Android\\Sdk` |
| Gradle: unsupported class file version | Use JDK 21 (`java -version`) |
| Android shows an old UI | `npm run android:sync` after web changes |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Debug vs release signature: uninstall the old copy first (export a backup) |
| No notifications on Android | Check permission and battery setting (see above); try Settings, then Notifications, then Test |
| No toast on Windows | Use the installed app, not `sprigtime.exe` from `target`; check Do Not Disturb |
| Blank window in a Windows build | Check the CSP in `src-tauri/tauri.conf.json`; build with devtools: `npm run tauri build -- --debug` |
| "The app could not open its local storage" | Usually low disk space or a storage-clearing tool; data is left untouched |
