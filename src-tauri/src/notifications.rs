use crate::db::Database;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

const INITIAL_DELAY: Duration = Duration::from_secs(5);
const CHECK_INTERVAL: Duration = Duration::from_secs(60);

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn start_due_notifier(app: AppHandle, db: Arc<Database>) {
    std::thread::Builder::new()
        .name("cliptask-due-notifier".into())
        .spawn(move || {
            std::thread::sleep(INITIAL_DELAY);
            let mut notified: HashSet<(i64, i64)> = HashSet::new();

            loop {
                let now = now_millis();
                if let Ok(due_todos) = db.list_due_todos(now) {
                    for todo in due_todos {
                        let Some(due_at) = todo.due_at else {
                            continue;
                        };
                        if !notified.insert((todo.id, due_at)) {
                            continue;
                        }
                        let body = match todo.tag.as_deref() {
                            Some(tag) => format!("{} (#{tag})", todo.title),
                            None => todo.title.clone(),
                        };
                        if let Err(err) = app
                            .notification()
                            .builder()
                            .title("ClipTask — Task Due")
                            .body(&body)
                            .show()
                        {
                            eprintln!("ClipTask: failed to show due notification: {err}");
                        }
                    }
                }
                std::thread::sleep(CHECK_INTERVAL);
            }
        })
        .expect("Failed to spawn due-todo notifier thread");
}
