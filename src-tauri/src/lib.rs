mod clipboard;
mod commands;
mod db;
mod hotkey;
mod instance;
mod notifications;
mod tray;
mod window;

use db::Database;
use hotkey::HotkeyManager;
use instance::{acquire_or_notify, InstanceLock, SingleInstanceGuard};
use std::sync::{Arc, Mutex};
use tauri::{Manager, RunEvent, WindowEvent};
use window::WindowController;

const DEFAULT_HOTKEY: &str = "CommandOrControl+Shift+V";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let started_hidden = std::env::args().any(|arg| arg == "--autostart");
    let mut primary_guard = match acquire_or_notify(!started_hidden) {
        InstanceLock::Primary(guard) => Some(guard),
        InstanceLock::Secondary => return,
    };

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
            let db_for_restore = Arc::clone(&database);
            let configured_hotkey = database
                .get_setting("hotkey")
                .ok()
                .flatten()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| DEFAULT_HOTKEY.to_string());

            app.manage(database);
            app.manage(Arc::clone(&window_ctrl));
            app.manage(Arc::clone(&hotkey_mgr));

            if let Some(ref mut guard) = primary_guard {
                guard.spawn_listener(app.handle().clone(), Arc::clone(&window_ctrl));
            }
            app.manage(Mutex::new(primary_guard));

            let clipboard_handle = clipboard::start_watcher(app.handle().clone(), db_for_watcher);
            app.manage(clipboard_handle);

            tray::setup_tray(app)?;
            window_ctrl.restore_size(app.handle(), &db_for_restore);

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
                WindowEvent::Resized(size) => {
                    let db = Arc::clone(&window.state::<Arc<Database>>());
                    window
                        .state::<Arc<WindowController>>()
                        .handle_resized(window, *size, db);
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
            commands::begin_window_interaction,
            commands::start_window_drag,
            commands::end_window_interaction,
            commands::set_blur_suppressed,
        ])
        .build(tauri::generate_context!())
        .expect("Error while building ClipTask");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let db = app_handle.state::<Arc<Database>>();
            app_handle
                .state::<Arc<WindowController>>()
                .flush_pending_size(&db);
            app_handle.state::<Arc<HotkeyManager>>().unregister(app_handle);
            if let Ok(mut guard) = app_handle
                .state::<Mutex<Option<SingleInstanceGuard>>>()
                .lock()
            {
                if let Some(instance_guard) = guard.take() {
                    instance_guard.cleanup();
                }
            }
        }
    });
}
