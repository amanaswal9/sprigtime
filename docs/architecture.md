# Architecture

## Overview

```
┌──────────────────────────── shared web app (src/) ─────────────────────────────┐
│  app/routes/*Page  ─┐                                                          │
│  components/*      ─┼─►  stores/ (Zustand: timer, tasks, settings)             │
│                     │          │                     │                         │
│  hooks/useSessions ─┘          ▼                     ▼                         │
│                     features/timer/engine.ts   services/database (Dexie)       │
│                     features/statistics        services/notifications, audio   │
│                     features/backup            services/theme                  │
│                                │                                               │
│                                ▼                                               │
│               services/platform - PlatformService interface                    │
└──────────────┬──────────────────────────┬──────────────────────────┬───────────┘
               ▼                          ▼                          ▼
         web adapter               capacitor adapter            tauri adapter
     (browser dev, tests)       (Android: notifications,     (desktop: Rust scheduler, 
                                 lifecycle, filesystem)        toast, Downloads save)
                                 android/ (Gradle)            src-tauri/ (Rust)
```

One React app is built once into `dist/`. Capacitor copies it into the Android project; Tauri embeds it in the Windows, macOS and Linux apps. There is no second frontend.

## Folder layout

```
src/
  app/            App.tsx (hash router), bootstrap.ts (startup), StartupError, routes/ (one file per screen)
  components/
    common/       Button, Dialog, ConfirmDialog, Form controls, Badge/Card, loading/empty/error states
    layout/       AppShell (side rail / bottom tabs), PageHeader, nav
    timer/        TimerFace, TimerControls, ModeTabs, CycleDots, TaskPicker, DailyGoal, FinishedBanner,
                  NotificationNotice, TimerTicker (headless driver)
    tasks/        TaskRow, TaskDialog
    statistics/   FocusChart (Recharts)
    settings/     SettingsParts, DataSection (export / import / reset)
  features/       pure TypeScript, no React, fully unit-tested
    timer/        engine.ts - the timer state machine
    statistics/   stats.ts - summaries, series, streaks, per-task totals
    backup/       backup.ts - export, validation, import, reset
  hooks/          useNow, useSessions/useToday, useKeyboardShortcuts, useThemeColors
  services/
    platform/     PlatformService interface, detect(), and the web, Capacitor and Tauri adapters
    database/     Dexie schema (db.ts) and repositories
    notifications/, audio/, theme.ts
  stores/         timerStore, tasksStore, settingsStore
  types/          domain types and defaults
  utils/          local-time date helpers, ids
  test/           test setup, fresh database, fake platform
src-tauri/        desktop shell for Windows, macOS and Linux (Rust): scheduler, save command, plugins, capabilities
android/          Capacitor Android project
e2e/              Playwright tests
assets/           app-icon.png, the 1024 px master icon (generated)
scripts/          icons.mjs, pixel-icon.mjs (app icon)
```

Rule of thumb: features/ decides what happens (pure functions), stores/ hold current state and run side effects, components/ render and dispatch.

## Timer

### State

One record, persisted to IndexedDB on every change:

```ts
interface TimerState {
  key: "current";
  sessionId: string;            // new per session run; becomes the SessionRecord id
  type: "focus" | "shortBreak" | "longBreak";
  status: "idle" | "running" | "paused";
  plannedMs: number;            // length fixed when the session is prepared
  remainingMs: number;          // authoritative while idle/paused
  startedAt: number | null;     // first start (epoch ms)
  segmentStartedAt: number | null; // start of the current running stretch
  endsAt: number | null;        // expected end while running
  focusCountInCycle: number;    // completed focus sessions since the last long break
  taskId: string | null;
}
```

### Engine

`features/timer/engine.ts` exposes pure functions `(state, config, now), then { state, effects }`:
`start`, `pause`, `reset`, `skip`, `switchType`, `setTask`, `applyConfig`, `reconcile`. Effects are data:
`record` (store a session), `schedule` / `cancel` (OS notification), `finished` (sound + banner).

- Running: `remaining = endsAt − now`. Nothing ever counts down.
- Pause: `remainingMs = endsAt − now`; notification cancelled.
- Resume: `endsAt = now + remainingMs`; notification rescheduled for the new end.
- Completion happens only in `reconcile(now)` when `now ≥ endsAt`. The record's `endedAt` is `endsAt`, not `now`, so a session discovered hours later is still dated correctly.
- Auto-start of the next session happens only if the end was noticed within 60 s. If the app was closed or suspended longer, the next session is prepared but waits for the user (it would otherwise start, unattended, sessions the user never saw).
- Clock moved backwards while running (now earlier than the current stretch's start by > 5 s): the session is paused with the time it had left, instead of running for hours.
- Outcomes: reaching the end = `completed`; Reset or switching type after starting = `interrupted`; Skip after starting = `skipped`. Unstarted sessions leave no record. Only completed focus sessions count as Pomodoros and toward the long break.
- Settings changes apply to a session that hasn't started; a started session keeps its length.

### Store

`stores/timerStore.ts` runs every engine call through one promise queue, so a UI tick, an app-resume event and a native "due" event can never interleave. For each transition it:

1. calls `timerRepo.commit(prev, next, records)` - one Dexie transaction that writes the session records and the new timer state, and credits the task;
2. updates the in-memory state;
3. runs the effects (notifications, sound, banner, keep-awake).

No duplicates, two layers: `commit` refuses to write if the stored timer has already moved past `prev.sessionId` (a stale transition), and never stores a record whose id already exists (the id is the session id). Task credit happens only when a record is newly stored.

### What drives reconcile

- `TimerTicker` (mounted once in the app shell) checks four times a second while running.
- Platform lifecycle: app resume (Android `appStateChange`/`resume`, window visibility and focus on the desktop).
- Native due events: Rust `timer-due` on the desktop; `localNotificationReceived` on Android in the foreground.
- Launch: `bootstrap()`, then `timerStore.init()` reconciles before the first render (recovery), and re-schedules the notification of a still-running session (same id, so no duplicate).

Only `TimerFace` re-renders on the 250 ms tick (it subscribes with `useNow`); the rest of the screen doesn't.

## Database

Dexie database `sprigtime`, `version(1)`:

| Table | Key | Indexes |
|---|---|---|
| `tasks` | `id` | `status, priority, createdAt, updatedAt` |
| `sessions` | `id` (= timer sessionId) | `startedAt, type, outcome, taskId, [type+startedAt]` |
| `settings` | `key` (`"app"`) | - |
| `timerState` | `key` (`"current"`) | - |

Migrations: add `this.version(2).stores({...}).upgrade(tx => { ... })` in `db.ts`; never edit an existing version block. Settings read through `normaliseSettings()`, so new settings get defaults without a migration.

Queries: History reads only its date range via the `startedAt` (or `[type+startedAt]`) index. Statistics reads all sessions once and aggregates in memory (streaks and "all time" need them); a year of heavy use is a few thousand rows.

Persistence: at startup the app calls `navigator.storage.persist()` to ask the engine not to evict its storage.

### Backup format

```json
{ "format": "sprigtime-backup", "version": 1, "exportedAt": 1796000000000,
  "data": { "tasks": [...], "sessions": [...], "settings": {...} } }
```

Import: parse, then validate every field of every record, ids unique, then show a summary, then user picks Add to my data (only new ids; existing records and settings untouched) or Replace my data (explicit, destructive, confirmed), then one transaction. Invalid files change nothing.

## Statistics

`features/statistics/stats.ts`, pure and tested:

- A Pomodoro is a completed focus session; focus time is the sum of their actual durations.
- Sessions belong to the local calendar day they started on. Ranges are built from local midnights with calendar arithmetic (DST-safe).
- Daily average divides by days of the range that have begun.
- Charts bucket by hour (today), day (≤ 62 days), week (Monday start, ≤ 40 weeks) or month.
- Streak: consecutive local days with ≥ 1 Pomodoro; today without one yet doesn't break it.

## Platform adapters

`services/platform/types.ts` is the only boundary to the OS:

| Method | Web (dev/tests) | Android (Capacitor) | Desktop: Windows, macOS, Linux (Tauri) |
|---|---|---|---|
| notification permission | `Notification` API | `LocalNotifications.check/requestPermissions` (Android 13+ runtime prompt) | `plugin-notification` |
| `scheduleNotification` | `setTimeout` (tab must stay open) | `LocalNotifications.schedule` - exact, `allowWhileIdle`, delivered by Android even if the app is suspended or closed | Rust thread sleeps until `at` (wall clock, 1 s steps), shows the toast, emits `timer-due` |
| `cancelNotification` | `clearTimeout` | `LocalNotifications.cancel` | Rust generation map makes the waiting thread exit |
| `onLifecycle` | `visibilitychange`, `focus` | `appStateChange`, `resume`, notification events | `visibilitychange`, window focus, `timer-due` |
| `setKeepAwake` | Screen Wake Lock | Screen Wake Lock (WebView) | Screen Wake Lock (WebView2) |
| `applyTheme` | - | status/navigation bar icon style | window title bar theme |
| `saveTextFile` | browser download | `Documents/Sprigtime/` | `Downloads\` (never overwrites; adds " (1)") |

`detectPlatform()` checks `window.__TAURI_INTERNALS__` and `Capacitor.isNativePlatform()`. Native adapters are dynamic imports, so each build only loads its own native code.

Android notifications use two channels (Android fixes a channel's sound once created): `timer-alerts` (sound, vibration) and `timer-alerts-silent`. The status-bar icon is `res/drawable/ic_stat_sprigtime.xml`. Alarms are exact: `USE_EXACT_ALARM` (Android 13+, granted at install, no prompt) and `SCHEDULE_EXACT_ALARM` limited to Android 12/12L (`maxSdkVersion="32"`, granted by default there). Before scheduling, the adapter checks `checkExactNotificationSetting()`; if exact alarms were revoked it schedules inexact instead, rather than letting the plugin open the system settings screen on every Start.

Desktop notifications need the app running (minimised or in the background is fine). If it's fully closed, no notification appears; the session is still recorded correctly at the next launch.

## Styling and themes

`src/styles/index.css` holds every colour and radius as a CSS custom property mapped into Tailwind (`bg-surface`, `text-muted`, `bg-accent` and so on). Dark mode is a `.dark` class on `<html>`, set before first paint from `localStorage` (mirrored by `services/theme.ts`). During breaks `data-session` switches the accent colour app-wide. To restyle the app, edit the tokens.

## Decisions

- Capacitor 8 rather than 7: current stable line; its Local Notifications 8.3 lets each notification choose exact or inexact and reports the exact-alarm setting.
- TypeScript 6 rather than 7: TypeScript 7 is the new native compiler; 6 avoids tooling gaps. Upgrade later.
- Hash routing: identical behaviour under Capacitor's and Tauri's local origins.
- IndexedDB on both platforms: one persistence layer and one set of tests. Capacitor's WebView storage is app-private and survives updates; it's removed by uninstalling or "Clear storage".
- Synthesised sounds (Web Audio): no audio files, works offline, identical on both platforms.
- Native dialogs avoided: confirmations are in-app `<dialog>`s; WebViews handle `window.confirm` inconsistently.
- Exact alarms on Android: the brief originally ruled them out, but inexact alarms were measured arriving up to ~75% of the session length late (an 18-minute window for a 25-minute session), which defeats a timer. Switched to `USE_EXACT_ALARM` on 2026-11-30 at the owner's request. (Google Play restricts `USE_EXACT_ALARM` to alarm/timer/calendar apps; this app is sideloaded for personal use.)
