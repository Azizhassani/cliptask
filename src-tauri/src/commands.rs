use crate::clipboard::ClipboardHandle;
use crate::db::{Clip, Database, NewTodoInput, Todo, UpdateTodoInput};
use crate::hotkey::{HotkeyManager, HotkeyStatus};
use crate::window::WindowController;
use std::sync::Arc;
use tauri::{AppHandle, State};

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
