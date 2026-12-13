use crate::clipboard::ClipboardHandle;
use crate::db::{AppSettings, Clip, Database, NewTodoInput, Todo, UpdateTodoInput};
use crate::hotkey::{HotkeyManager, HotkeyStatus};
use crate::window::WindowController;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_autostart::ManagerExt;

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
