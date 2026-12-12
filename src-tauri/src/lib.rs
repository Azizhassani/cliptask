mod clipboard;
mod commands;
mod db;
mod tray;

use db::Database;
use std::sync::Arc;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let database = Arc::new(Database::init().expect("Failed to initialize ClipTask database"));

    tauri::Builder::default()
        .setup(move |app| {
            let db_for_watcher = Arc::clone(&database);
            app.manage(database);

            let clipboard_handle = clipboard::start_watcher(app.handle().clone(), db_for_watcher);
            app.manage(clipboard_handle);

            tray::setup_tray(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_clips,
            commands::copy_clip,
            commands::toggle_pin_clip,
            commands::delete_clip,
            commands::get_history_limit,
            commands::list_todos,
            commands::add_todo,
            commands::update_todo,
            commands::toggle_complete,
            commands::delete_todo,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running ClipTask");
}
