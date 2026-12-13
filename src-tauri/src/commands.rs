use crate::clipboard::ClipboardHandle;
use crate::db::{AppSettings, Clip, Database, NewTodoInput, Subtask, Todo, UpdateTodoInput};
use crate::hotkey::{HotkeyManager, HotkeyStatus};
use crate::window::WindowController;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;

#[tauri::command]
pub fn list_clips(db: State<'_, Arc<Database>>) -> Result<Vec<Clip>, String> {
    db.list_clips()
}

#[tauri::command]
pub fn copy_clip(
    id: i64,
    db: State<'_, Arc<Database>>,
    clipboard: State<'_, ClipboardHandle>,
) -> Result<(), String> {
    let clip = db
        .get_clip(id)?
        .ok_or_else(|| format!("Clip {id} not found"))?;

    if clip.content_type == "image" {
        clipboard.set_image(clip.content)
    } else {
        clipboard.set_text(clip.content)
    }
}

#[tauri::command]
pub fn toggle_pin_clip(id: i64, db: State<'_, Arc<Database>>) -> Result<Clip, String> {
    db.toggle_pin_clip(id)
}

#[tauri::command]
pub fn delete_clip(id: i64, db: State<'_, Arc<Database>>) -> Result<(), String> {
    db.delete_clip(id)
}

#[tauri::command]
pub fn get_history_limit(db: State<'_, Arc<Database>>) -> Result<i64, String> {
    db.get_history_limit()
}

#[tauri::command]
pub fn list_todos(db: State<'_, Arc<Database>>) -> Result<Vec<Todo>, String> {
    db.list_todos()
}

#[tauri::command]
pub fn add_todo(input: NewTodoInput, db: State<'_, Arc<Database>>) -> Result<Todo, String> {
    db.add_todo(input)
}

#[tauri::command]
pub fn update_todo(input: UpdateTodoInput, db: State<'_, Arc<Database>>) -> Result<Todo, String> {
    db.update_todo(input)
}

#[tauri::command]
pub fn toggle_complete(id: i64, db: State<'_, Arc<Database>>) -> Result<Todo, String> {
    db.toggle_complete(id)
}

#[tauri::command]
pub fn delete_todo(id: i64, db: State<'_, Arc<Database>>) -> Result<(), String> {
    db.delete_todo(id)
}

#[tauri::command]
pub fn hide_window(app: AppHandle, window_ctrl: State<'_, Arc<WindowController>>) {
    window_ctrl.hide(&app);
}

#[tauri::command]
pub fn get_hotkey_status(hotkey: State<'_, Arc<HotkeyManager>>) -> HotkeyStatus {
    hotkey.status()
}

#[tauri::command]
pub fn get_settings(app: AppHandle, db: State<'_, Arc<Database>>) -> Result<AppSettings, String> {
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);
    db.get_settings(autostart_enabled)
}

#[tauri::command]
pub fn set_history_limit(
    app: AppHandle,
    limit: i64,
    db: State<'_, Arc<Database>>,
) -> Result<i64, String> {
    let clamped = db.set_history_limit(limit)?;
    let _ = app.emit("clips:changed", ());
    Ok(clamped)
}

#[tauri::command]
pub fn set_excluded_apps(
    apps: Vec<String>,
    db: State<'_, Arc<Database>>,
) -> Result<Vec<String>, String> {
    db.set_excluded_apps(apps)
}

#[tauri::command]
pub fn set_hotkey(
    app: AppHandle,
    hotkey: String,
    db: State<'_, Arc<Database>>,
    hotkey_mgr: State<'_, Arc<HotkeyManager>>,
    window_ctrl: State<'_, Arc<WindowController>>,
) -> Result<HotkeyStatus, String> {
    let trimmed = hotkey.trim().to_string();
    if trimmed.is_empty() {
        return Err("Hotkey cannot be empty".to_string());
    }

    let status = hotkey_mgr.rebind(&app, &trimmed, Arc::clone(&window_ctrl))?;
    db.set_setting("hotkey", &trimmed)?;
    let _ = app.emit("hotkey:changed", &status);
    Ok(status)
}

#[tauri::command]
pub fn set_launch_on_boot(
    app: AppHandle,
    enabled: bool,
    db: State<'_, Arc<Database>>,
) -> Result<bool, String> {
    let mgr = app.autolaunch();
    if enabled {
        mgr.enable()
            .map_err(|e| format!("Failed to enable launch on boot: {e}"))?;
    } else {
        mgr.disable()
            .map_err(|e| format!("Failed to disable launch on boot: {e}"))?;
    }
    let actual = mgr.is_enabled().unwrap_or(enabled);
    db.set_setting("launch_on_boot", if actual { "true" } else { "false" })?;
    Ok(actual)
}

#[tauri::command]
pub fn get_capture_paused(clipboard: State<'_, ClipboardHandle>) -> bool {
    clipboard.is_paused()
}

#[tauri::command]
pub fn set_capture_paused(
    app: AppHandle,
    paused: bool,
    clipboard: State<'_, ClipboardHandle>,
) -> bool {
    clipboard.set_paused(paused);
    let _ = app.emit("capture:paused", paused);
    paused
}

#[tauri::command]
pub fn add_subtask(
    todo_id: i64,
    title: String,
    db: State<'_, Arc<Database>>,
) -> Result<Subtask, String> {
    db.add_subtask(todo_id, &title)
}

#[tauri::command]
pub fn toggle_subtask(id: i64, db: State<'_, Arc<Database>>) -> Result<Subtask, String> {
    db.toggle_subtask(id)
}

#[tauri::command]
pub fn delete_subtask(id: i64, db: State<'_, Arc<Database>>) -> Result<(), String> {
    db.delete_subtask(id)
}

#[tauri::command]
pub fn reorder_todos(ordered_ids: Vec<i64>, db: State<'_, Arc<Database>>) -> Result<(), String> {
    db.reorder_todos(ordered_ids)
}

#[tauri::command]
pub fn convert_clip_to_todo(
    clip_id: i64,
    app: AppHandle,
    db: State<'_, Arc<Database>>,
) -> Result<Todo, String> {
    let clip = db
        .get_clip(clip_id)?
        .ok_or_else(|| format!("Clip {clip_id} not found"))?;

    let (title, notes) = if clip.content_type == "image" {
        ("Review copied image".to_string(), None)
    } else {
        let trimmed = clip.content.trim();
        let first_line = trimmed
            .lines()
            .find(|l| !l.trim().is_empty())
            .unwrap_or(trimmed)
            .trim();
        let char_count = first_line.chars().count();
        let short_title = if char_count > 120 {
            let cut: String = first_line.chars().take(119).collect();
            format!("{cut}…")
        } else {
            first_line.to_string()
        };
        let extra_notes = if trimmed != short_title {
            Some(trimmed.to_string())
        } else {
            None
        };
        (short_title, extra_notes)
    };

    let created = db.add_todo(NewTodoInput {
        title,
        notes,
        tag: Some(clip.content_type),
        priority: Some(2),
        due_at: None,
        recurring: None,
    })?;
    let _ = app.emit("todos:changed", ());
    Ok(created)
}

#[tauri::command]
pub fn set_theme(
    theme: String,
    app: AppHandle,
    db: State<'_, Arc<Database>>,
) -> Result<String, String> {
    let saved = db.set_theme(&theme)?;
    let _ = app.emit("theme:changed", &saved);
    Ok(saved)
}

#[tauri::command]
pub fn send_test_notification(app: AppHandle) -> Result<(), String> {
    app.notification()
        .builder()
        .title("ClipTask")
        .body("Desktop notifications for due todos are active.")
        .show()
        .map_err(|e| format!("Failed to send notification: {e}"))
}

#[tauri::command]
pub fn begin_window_interaction(window_ctrl: State<'_, Arc<WindowController>>) {
    window_ctrl.begin_interaction();
}

#[tauri::command]
pub fn start_window_drag(
    window: tauri::WebviewWindow,
    window_ctrl: State<'_, Arc<WindowController>>,
) -> Result<(), String> {
    window_ctrl.begin_interaction();
    if let Err(e) = window.start_dragging() {
        window_ctrl.end_interaction();
        return Err(format!("Failed to start window drag: {e}"));
    }
    Ok(())
}

#[tauri::command]
pub fn end_window_interaction(window_ctrl: State<'_, Arc<WindowController>>) {
    window_ctrl.end_interaction();
}

#[tauri::command]
pub fn set_blur_suppressed(suppressed: bool, window_ctrl: State<'_, Arc<WindowController>>) {
    window_ctrl.set_blur_suppressed(suppressed);
}
