//! Desktop shell for Sprigtime on Windows, macOS and Linux.
//!
//! The React app does all the work. Rust adds what a web view can't do reliably:
//! - fire the session-end notification on time even when the window is minimised
//!   (web views throttle JavaScript timers in hidden windows), and wake the web
//!   app with a `timer-due` event so it records the session immediately;
//! - save backup files to the user's Downloads folder.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

/// Pending notifications: notification id -> generation. Rescheduling or cancelling
/// an id changes or removes its generation, which makes the old waiting thread exit.
#[derive(Default)]
struct Scheduler {
    pending: Mutex<HashMap<i32, u64>>,
    next_gen: AtomicU64,
}

impl Scheduler {
    fn is_current(&self, id: i32, generation: u64) -> bool {
        self.pending.lock().map(|p| p.get(&id) == Some(&generation)).unwrap_or(false)
    }
}

// The system's standard notification sound. Without a sound name the
// notification is silent. Linux uses the freedesktop sound theme name.
#[cfg(target_os = "windows")]
const NOTIFICATION_SOUND: &str = "Default";
#[cfg(target_os = "macos")]
const NOTIFICATION_SOUND: &str = "Glass";
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
const NOTIFICATION_SOUND: &str = "message-new-instant";

fn now_ms() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as f64)
        .unwrap_or(0.0)
}

// Longest notification title or body passed on to the system.
const MAX_NOTIFICATION_TEXT: usize = 200;

// Fallback name when the requested one can't be used safely.
const DEFAULT_FILENAME: &str = "sprigtime-backup.json";

/// Turns a requested file name into one that is safe to create in Downloads:
/// letters, digits, `-`, `_`, `.` and spaces only (so no folders or drive
/// letters), no leading dot, no Windows device name such as `CON` or `NUL`,
/// and at most 100 characters. Anything else falls back to a default name.
fn safe_filename(requested: &str) -> String {
    let cleaned: String = requested
        .chars()
        .map(|c| if c.is_alphanumeric() || matches!(c, '-' | '_' | '.' | ' ') { c } else { '_' })
        .collect();
    let cleaned = cleaned.trim().trim_end_matches('.').to_string();
    let stem = cleaned.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ((stem.starts_with("COM") || stem.starts_with("LPT")) && stem.len() == 4 && stem.as_bytes()[3].is_ascii_digit());
    if cleaned.is_empty() || cleaned.starts_with('.') || cleaned.chars().count() > 100 || reserved {
        DEFAULT_FILENAME.to_string()
    } else {
        cleaned
    }
}

/// Show a notification at `at` (epoch ms). Replaces any pending one with the same id.
#[tauri::command]
fn schedule_notification(
    app: AppHandle,
    scheduler: State<'_, Scheduler>,
    id: i32,
    title: String,
    body: String,
    at: f64,
    sound: bool,
) {
    // A time that isn't a real number would leave the waiting thread running
    // until the app closes, so it is ignored. Over-long text is cut short.
    if !at.is_finite() {
        return;
    }
    let title: String = title.chars().take(MAX_NOTIFICATION_TEXT).collect();
    let body: String = body.chars().take(MAX_NOTIFICATION_TEXT).collect();

    let generation = scheduler.next_gen.fetch_add(1, Ordering::SeqCst) + 1;
    if let Ok(mut pending) = scheduler.pending.lock() {
        pending.insert(id, generation);
    }

    std::thread::spawn(move || {
        // Sleep in short steps against the wall clock, so system sleep/hibernate
        // and clock changes are handled and cancellation is noticed promptly.
        loop {
            let remaining = at - now_ms();
            if remaining <= 0.0 {
                break;
            }
            std::thread::sleep(Duration::from_millis(remaining.min(1000.0) as u64));
            if !app.state::<Scheduler>().is_current(id, generation) {
                return;
            }
        }

        {
            let scheduler = app.state::<Scheduler>();
            let Ok(mut pending) = scheduler.pending.lock() else { return };
            if pending.get(&id) != Some(&generation) {
                return;
            }
            pending.remove(&id);
        }

        // Wake the web app first so it records the session and plays its own sound.
        let _ = app.emit("timer-due", id);

        let mut builder = app.notification().builder().title(title).body(body);
        if sound {
            builder = builder.sound(NOTIFICATION_SOUND);
        }
        if let Err(err) = builder.show() {
            log::warn!("could not show notification: {err}");
        }
    });
}

#[tauri::command]
fn cancel_notification(scheduler: State<'_, Scheduler>, id: i32) {
    if let Ok(mut pending) = scheduler.pending.lock() {
        pending.remove(&id);
    }
}

/// Write a text file into the user's Downloads folder without overwriting
/// anything: an existing name gets " (1)", " (2)" and so on. Returns the full path.
#[tauri::command]
fn save_text_file(app: AppHandle, filename: String, contents: String) -> Result<String, String> {
    let safe = safe_filename(&filename);

    let dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .map_err(|e| format!("Could not find your Downloads folder: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let (stem, ext) = match safe.rsplit_once('.') {
        Some((s, e)) => (s.to_string(), format!(".{e}")),
        None => (safe.clone(), String::new()),
    };
    let mut path: PathBuf = dir.join(&safe);
    let mut n = 1;
    while path.exists() {
        path = dir.join(format!("{stem} ({n}){ext}"));
        n += 1;
    }
    std::fs::write(&path, contents).map_err(|e| format!("Could not save the file: {e}"))?;
    Ok(path.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Must be registered first: a second launch focuses the existing window instead.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .manage(Scheduler::default())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .invoke_handler(tauri::generate_handler![schedule_notification, cancel_notification, save_text_file])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            // GNOME shows only a close button by default. Ask GTK for minimise,
            // maximise and close on the right, as on every other desktop. KDE,
            // Xfce and others draw their own title bar and already have all three.
            #[cfg(target_os = "linux")]
            {
                use gtk::prelude::GtkSettingsExt;
                if let Some(settings) = gtk::Settings::default() {
                    settings.set_gtk_decoration_layout(Some(":minimize,maximize,close"));
                }
            }

            // The window starts hidden (tauri.conf.json) so the restored size/position
            // applies before it appears: no flash of a default-sized window on launch.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Sprigtime");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_normal_backup_names() {
        assert_eq!(safe_filename("sprigtime-backup-2026-12-01.json"), "sprigtime-backup-2026-12-01.json");
    }

    #[test]
    fn folders_and_drive_letters_cannot_be_used() {
        assert_eq!(safe_filename("../../Windows/evil.json"), DEFAULT_FILENAME);
        assert_eq!(safe_filename(r"C:\Users\x\evil.json"), "C__Users_x_evil.json");
        assert_eq!(safe_filename("a/b.json"), "a_b.json");
    }

    #[test]
    fn rejects_dot_names_device_names_and_long_names() {
        for name in ["", "   ", ".", "..", ".hidden", "CON", "con.json", "NUL.txt", "COM1", "lpt9.json", "name..."] {
            let safe = safe_filename(name);
            assert!(safe == DEFAULT_FILENAME || safe == "name", "{name:?} became {safe:?}");
        }
        assert_eq!(safe_filename(&"a".repeat(101)), DEFAULT_FILENAME);
        assert_eq!(safe_filename("COMPUTER.json"), "COMPUTER.json");
    }
}
