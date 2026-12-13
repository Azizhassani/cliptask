mod clipboard;
mod commands;
mod db;
mod hotkey;
mod notifications;
mod tray;
mod window;

use db::Database;
use hotkey::HotkeyManager;
use std::sync::Arc;
use tauri::{Manager, RunEvent, WindowEvent};
use window::WindowController;

const DEFAULT_HOTKEY: &str = "CommandOrControl+Shift+V";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let database = Arc::new(Database::init().expect("Failed to initialize ClipTask database"));
    let window_ctrl = Arc::new(WindowController::new());
    let hotkey_mgr = Arc::new(HotkeyManager::new());

    let mut builder = tauri::Builder::default()
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .arg("--autostart")
                .build(),
        )
        .plugin(tauri_plugin_notification::init());

    if !hotkey::is_wayland_session() {
        builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());
    }

    let app = builder
        .setup(move |app| {
            let db_for_watcher = Arc::clone(&database);
            let db_for_notifier = Arc::clone(&database);
            let configured_hotkey = database
                .get_setting("hotkey")
                .ok()
                .flatten()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| DEFAULT_HOTKEY.to_string());

            app.manage(database);
            app.manage(Arc::clone(&window_ctrl));
            app.manage(Arc::clone(&hotkey_mgr));

            let clipboard_handle = clipboard::start_watcher(app.handle().clone(), db_for_watcher);
            app.manage(clipboard_handle);

            tray::setup_tray(app)?;

            let started_hidden = std::env::args().any(|arg| arg == "--autostart");
            if !started_hidden {
                window_ctrl.show(app.handle());
            }
            hotkey_mgr.register(app.handle(), &configured_hotkey, Arc::clone(&window_ctrl));
            notifications::start_due_notifier(app.handle().clone(), db_for_notifier);
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    window
                        .state::<Arc<WindowController>>()
                        .hide(window.app_handle());
                }
                WindowEvent::Focused(focused) => {
                    window
                        .state::<Arc<WindowController>>()
                        .handle_focus_change(window.app_handle(), *focused);
                }
                _ => {}
            }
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
            commands::hide_window,
            commands::get_hotkey_status,
            commands::get_settings,
            commands::set_history_limit,
            commands::set_excluded_apps,
            commands::set_hotkey,
            commands::set_launch_on_boot,
            commands::get_capture_paused,
            commands::set_capture_paused,
            commands::add_subtask,
            commands::toggle_subtask,
            commands::delete_subtask,
            commands::reorder_todos,
            commands::convert_clip_to_todo,
            commands::set_theme,
            commands::send_test_notification,
        ])
        .build(tauri::generate_context!())
        .expect("Error while building ClipTask");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            app_handle.state::<Arc<HotkeyManager>>().unregister(app_handle);
        }
    });
}
