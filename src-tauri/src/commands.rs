use crate::clipboard::ClipboardHandle;
use crate::db::{Clip, Database};
use std::sync::Arc;
use tauri::State;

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
