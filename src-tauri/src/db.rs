use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const DEFAULT_HISTORY_LIMIT: i64 = 20;
const DEFAULT_HOTKEY: &str = "CommandOrControl+Shift+V";
pub const DEFAULT_EXCLUDED_APPS: &[&str] = &["keepassxc", "bitwarden", "1password"];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub history_limit: i64,
    pub excluded_apps: Vec<String>,
    pub hotkey: String,
    pub launch_on_boot: bool,
    pub theme: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Clip {
    pub id: i64,
    pub content: String,
    pub content_type: String,
    pub preview: Option<String>,
    pub pinned: bool,
    pub source_app: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Todo {
    pub id: i64,
    pub title: String,
    pub notes: Option<String>,
    pub tag: Option<String>,
    pub priority: i64,
    pub due_at: Option<i64>,
    pub completed: bool,
    pub recurring: Option<String>,
    pub sort_order: Option<i64>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct NewTodoInput {
    pub title: String,
    pub notes: Option<String>,
    pub tag: Option<String>,
    pub priority: Option<i64>,
    pub due_at: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateTodoInput {
    pub id: i64,
    pub title: String,
    pub notes: Option<String>,
    pub tag: Option<String>,
    pub priority: i64,
    pub due_at: Option<i64>,
}

pub struct Database {
    conn: Mutex<Connection>,
}

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn resolve_db_path() -> Result<PathBuf, String> {
    let base_dir = if let Ok(xdg) = std::env::var("XDG_DATA_HOME") {
        if !xdg.trim().is_empty() {
            PathBuf::from(xdg)
        } else {
            fallback_data_dir()?
        }
    } else {
        fallback_data_dir()?
    };
    Ok(base_dir.join("cliptask").join("data.db"))
}

fn fallback_data_dir() -> Result<PathBuf, String> {
    if let Some(dir) = dirs::data_local_dir() {
        return Ok(dir);
    }
    std::env::var("HOME")
        .map(|home| PathBuf::from(home).join(".local").join("share"))
        .map_err(|_| "Unable to resolve XDG data directory".to_string())
}

#[cfg(unix)]
fn enforce_dir_permissions(path: &std::path::Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700))
        .map_err(|e| format!("Failed to set directory permissions on {}: {e}", path.display()))
}

#[cfg(not(unix))]
fn enforce_dir_permissions(_path: &std::path::Path) -> Result<(), String> {
    Ok(())
}

#[cfg(unix)]
fn enforce_file_permissions(path: &std::path::Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))
        .map_err(|e| format!("Failed to set file permissions on {}: {e}", path.display()))
}

#[cfg(not(unix))]
fn enforce_file_permissions(_path: &std::path::Path) -> Result<(), String> {
    Ok(())
}

fn row_to_clip(row: &rusqlite::Row<'_>) -> rusqlite::Result<Clip> {
    let pinned_int: i64 = row.get(4)?;
    Ok(Clip {
        id: row.get(0)?,
        content: row.get(1)?,
        content_type: row.get(2)?,
        preview: row.get(3)?,
        pinned: pinned_int != 0,
        source_app: row.get(5)?,
        created_at: row.get(6)?,
    })
}

fn row_to_todo(row: &rusqlite::Row<'_>) -> rusqlite::Result<Todo> {
    let completed_int: i64 = row.get(6)?;
    Ok(Todo {
        id: row.get(0)?,
        title: row.get(1)?,
        notes: row.get(2)?,
        tag: row.get(3)?,
        priority: row.get(4)?,
        due_at: row.get(5)?,
        completed: completed_int != 0,
        recurring: row.get(7)?,
        sort_order: row.get(8)?,
        created_at: row.get(9)?,
    })
}

fn normalize_optional_text(value: Option<String>) -> Option<String> {
    value.and_then(|s| {
        let trimmed = s.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        }
    })
}

impl Database {
    /// Initializes the SQLite database at `~/.local/share/cliptask/data.db` with `0600` permissions.
    pub fn init() -> Result<Self, String> {
        let db_path = resolve_db_path()?;
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create data directory {}: {e}", parent.display()))?;
            enforce_dir_permissions(parent)?;
        }

        let conn = Connection::open(&db_path)
            .map_err(|e| format!("Failed to open SQLite database {}: {e}", db_path.display()))?;
        enforce_file_permissions(&db_path)?;

        let db = Self {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn new_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory()
            .map_err(|e| format!("Failed to open in-memory database: {e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        conn.execute_batch(
            r#"
            PRAGMA foreign_keys = ON;
            PRAGMA journal_mode = WAL;

            CREATE TABLE IF NOT EXISTS clips (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              content TEXT NOT NULL,
              content_type TEXT NOT NULL CHECK(content_type IN ('text','link','code','image')),
              preview TEXT,
              pinned INTEGER DEFAULT 0,
              source_app TEXT,
              created_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_clips_order
              ON clips(pinned DESC, created_at DESC, id DESC);

            CREATE TABLE IF NOT EXISTS todos (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              title TEXT NOT NULL,
              notes TEXT,
              tag TEXT,
              priority INTEGER DEFAULT 2,
              due_at INTEGER,
              completed INTEGER DEFAULT 0,
              recurring TEXT,
              sort_order INTEGER,
              created_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_todos_order
              ON todos(completed ASC, priority DESC, due_at ASC, created_at DESC, id DESC);

            CREATE TABLE IF NOT EXISTS subtasks (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              todo_id INTEGER REFERENCES todos(id) ON DELETE CASCADE,
              title TEXT NOT NULL,
              completed INTEGER DEFAULT 0,
              sort_order INTEGER
            );

            CREATE TABLE IF NOT EXISTS settings (
              key TEXT PRIMARY KEY,
              value TEXT
            );

            INSERT OR IGNORE INTO settings (key, value) VALUES
              ('history_limit', '20'),
              ('excluded_apps', '["keepassxc","bitwarden","1password"]'),
              ('theme', 'dark'),
              ('hotkey', 'CommandOrControl+Shift+V'),
              ('launch_on_boot', 'false');
            "#,
        )
        .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))?;
        Ok(())
    }

    /// Returns a setting value by key, if present.
    pub fn get_setting(&self, key: &str) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        Self::read_setting(&conn, key)
    }

    fn read_setting(conn: &Connection, key: &str) -> Result<Option<String>, String> {
        conn.query_row(
            "SELECT value FROM settings WHERE key = ?1",
            params![key],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed to query setting '{key}': {e}"))
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        Self::write_setting(&conn, key, value)
    }

    fn write_setting(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map_err(|e| format!("Failed to save setting '{key}': {e}"))?;
        Ok(())
    }

    pub fn get_excluded_apps(&self) -> Result<Vec<String>, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        Self::read_excluded_apps(&conn)
    }

    fn read_excluded_apps(conn: &Connection) -> Result<Vec<String>, String> {
        let raw = Self::read_setting(conn, "excluded_apps")?;
        if let Some(json) = raw {
            if let Ok(parsed) = serde_json::from_str::<Vec<String>>(&json) {
                return Ok(Self::normalize_excluded_apps(parsed));
            }
        }
        Ok(DEFAULT_EXCLUDED_APPS.iter().map(|s| (*s).to_string()).collect())
    }

    fn normalize_excluded_apps(apps: Vec<String>) -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        for item in apps {
            let trimmed = item.trim();
            if trimmed.is_empty() {
                continue;
            }
            if !out.iter().any(|existing| existing.eq_ignore_ascii_case(trimmed)) {
                out.push(trimmed.to_string());
            }
        }
        out
    }

    pub fn set_excluded_apps(&self, apps: Vec<String>) -> Result<Vec<String>, String> {
        let normalized = Self::normalize_excluded_apps(apps);
        let serialized = serde_json::to_string(&normalized)
            .map_err(|e| format!("Failed to serialize excluded_apps: {e}"))?;
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        Self::write_setting(&conn, "excluded_apps", &serialized)?;
        Ok(normalized)
    }

    pub fn set_history_limit(&self, limit: i64) -> Result<i64, String> {
        let clamped = limit.clamp(1, 500);
        let mut conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to begin transaction: {e}"))?;
        Self::write_setting(&tx, "history_limit", &clamped.to_string())?;
        Self::trim_unpinned_clips(&tx, clamped)?;
        tx.commit()
            .map_err(|e| format!("Failed to commit history_limit update: {e}"))?;
        Ok(clamped)
    }

    pub fn get_settings(&self, launch_on_boot: bool) -> Result<AppSettings, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let history_limit = Self::read_history_limit(&conn)?;
        let excluded_apps = Self::read_excluded_apps(&conn)?;
        let hotkey = Self::read_setting(&conn, "hotkey")?
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| DEFAULT_HOTKEY.to_string());
        let theme = Self::read_setting(&conn, "theme")?
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "dark".to_string());

        Ok(AppSettings {
            history_limit,
            excluded_apps,
            hotkey,
            launch_on_boot,
            theme,
        })
    }

    fn trim_unpinned_clips(conn: &Connection, limit: i64) -> Result<(), String> {
        conn.execute(
            "DELETE FROM clips
             WHERE pinned = 0
               AND id NOT IN (
                 SELECT id FROM clips
                 WHERE pinned = 0
                 ORDER BY created_at DESC, id DESC
                 LIMIT ?1
               )",
            params![limit],
        )
        .map_err(|e| format!("Failed to trim clip history: {e}"))?;
        Ok(())
    }

    /// Returns the configured clipboard history limit (default 20, minimum 1).
    pub fn get_history_limit(&self) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        Self::read_history_limit(&conn)
    }

    fn read_history_limit(conn: &Connection) -> Result<i64, String> {
        let val = Self::read_setting(conn, "history_limit")?;
        let parsed = val
            .and_then(|s| s.trim().parse::<i64>().ok())
            .unwrap_or(DEFAULT_HISTORY_LIMIT);
        Ok(parsed.clamp(1, 500))
    }

    pub fn list_clips(&self) -> Result<Vec<Clip>, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let mut stmt = conn
            .prepare(
                "SELECT id, content, content_type, preview, pinned, source_app, created_at
                 FROM clips
                 ORDER BY pinned DESC, created_at DESC, id DESC",
            )
            .map_err(|e| format!("Failed to prepare list_clips: {e}"))?;

        let rows = stmt
            .query_map([], row_to_clip)
            .map_err(|e| format!("Failed to query clips: {e}"))?;

        let mut clips = Vec::new();
        for row in rows {
            clips.push(row.map_err(|e| format!("Failed to read clip row: {e}"))?);
        }
        Ok(clips)
    }

    pub fn get_clip(&self, id: i64) -> Result<Option<Clip>, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        Self::fetch_clip_by_id(&conn, id)
    }

    fn fetch_clip_by_id(conn: &Connection, id: i64) -> Result<Option<Clip>, String> {
        conn.query_row(
            "SELECT id, content, content_type, preview, pinned, source_app, created_at
             FROM clips WHERE id = ?1",
            params![id],
            row_to_clip,
        )
        .optional()
        .map_err(|e| format!("Failed to fetch clip {id}: {e}"))
    }

    /// Inserts a clip (or bumps an identical entry's timestamp to the top) and trims
    /// unpinned rows beyond `history_limit` while preserving all pinned clips.
    pub fn insert_clip(
        &self,
        content: &str,
        content_type: &str,
        preview: Option<&str>,
        source_app: Option<&str>,
    ) -> Result<Clip, String> {
        let mut conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to begin transaction: {e}"))?;

        let now = now_millis();

        let existing_id: Option<i64> = tx
            .query_row(
                "SELECT id FROM clips WHERE content_type = ?1 AND content = ?2 LIMIT 1",
                params![content_type, content],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| format!("Failed to check duplicate clip: {e}"))?;

        let target_id = if let Some(id) = existing_id {
            tx.execute(
                "UPDATE clips
                 SET created_at = ?1,
                     preview = COALESCE(?2, preview),
                     source_app = COALESCE(?3, source_app)
                 WHERE id = ?4",
                params![now, preview, source_app, id],
            )
            .map_err(|e| format!("Failed to update duplicate clip {id}: {e}"))?;
            id
        } else {
            tx.execute(
                "INSERT INTO clips (content, content_type, preview, pinned, source_app, created_at)
                 VALUES (?1, ?2, ?3, 0, ?4, ?5)",
                params![content, content_type, preview, source_app, now],
            )
            .map_err(|e| format!("Failed to insert clip: {e}"))?;
            tx.last_insert_rowid()
        };

        let limit = Self::read_history_limit(&tx)?;
        Self::trim_unpinned_clips(&tx, limit)?;

        let clip = Self::fetch_clip_by_id(&tx, target_id)?
            .ok_or_else(|| "Inserted clip disappeared unexpectedly".to_string())?;

        tx.commit()
            .map_err(|e| format!("Failed to commit clip transaction: {e}"))?;
        Ok(clip)
    }

    pub fn toggle_pin_clip(&self, id: i64) -> Result<Clip, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let changed = conn
            .execute(
                "UPDATE clips SET pinned = CASE WHEN pinned = 0 THEN 1 ELSE 0 END WHERE id = ?1",
                params![id],
            )
            .map_err(|e| format!("Failed to toggle pin for clip {id}: {e}"))?;

        if changed == 0 {
            return Err(format!("Clip {id} not found"));
        }

        Self::fetch_clip_by_id(&conn, id)?
            .ok_or_else(|| format!("Clip {id} not found after toggle"))
    }

    pub fn delete_clip(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        conn.execute("DELETE FROM clips WHERE id = ?1", params![id])
            .map_err(|e| format!("Failed to delete clip {id}: {e}"))?;
        Ok(())
    }

    fn fetch_todo_by_id(conn: &Connection, id: i64) -> Result<Option<Todo>, String> {
        conn.query_row(
            "SELECT id, title, notes, tag, priority, due_at, completed, recurring, sort_order, created_at
             FROM todos WHERE id = ?1",
            params![id],
            row_to_todo,
        )
        .optional()
        .map_err(|e| format!("Failed to fetch todo {id}: {e}"))
    }

    pub fn list_todos(&self) -> Result<Vec<Todo>, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let mut stmt = conn
            .prepare(
                "SELECT id, title, notes, tag, priority, due_at, completed, recurring, sort_order, created_at
                 FROM todos
                 ORDER BY completed ASC,
                          priority DESC,
                          CASE WHEN due_at IS NULL THEN 1 ELSE 0 END ASC,
                          due_at ASC,
                          created_at DESC,
                          id DESC",
            )
            .map_err(|e| format!("Failed to prepare list_todos: {e}"))?;

        let rows = stmt
            .query_map([], row_to_todo)
            .map_err(|e| format!("Failed to query todos: {e}"))?;

        let mut todos = Vec::new();
        for row in rows {
            todos.push(row.map_err(|e| format!("Failed to read todo row: {e}"))?);
        }
        Ok(todos)
    }

    pub fn add_todo(&self, input: NewTodoInput) -> Result<Todo, String> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err("Todo title cannot be empty".to_string());
        }
        let priority = input.priority.unwrap_or(2).clamp(1, 3);
        let notes = normalize_optional_text(input.notes);
        let tag = normalize_optional_text(input.tag);
        let now = now_millis();

        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        conn.execute(
            "INSERT INTO todos (title, notes, tag, priority, due_at, completed, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)",
            params![title, notes, tag, priority, input.due_at, now],
        )
        .map_err(|e| format!("Failed to add todo: {e}"))?;

        let id = conn.last_insert_rowid();
        Self::fetch_todo_by_id(&conn, id)?
            .ok_or_else(|| "Inserted todo disappeared unexpectedly".to_string())
    }

    pub fn update_todo(&self, input: UpdateTodoInput) -> Result<Todo, String> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err("Todo title cannot be empty".to_string());
        }
        let priority = input.priority.clamp(1, 3);
        let notes = normalize_optional_text(input.notes);
        let tag = normalize_optional_text(input.tag);

        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let changed = conn
            .execute(
                "UPDATE todos
                 SET title = ?1, notes = ?2, tag = ?3, priority = ?4, due_at = ?5
                 WHERE id = ?6",
                params![title, notes, tag, priority, input.due_at, input.id],
            )
            .map_err(|e| format!("Failed to update todo {}: {e}", input.id))?;

        if changed == 0 {
            return Err(format!("Todo {} not found", input.id));
        }

        Self::fetch_todo_by_id(&conn, input.id)?
            .ok_or_else(|| format!("Todo {} not found after update", input.id))
    }

    pub fn toggle_complete(&self, id: i64) -> Result<Todo, String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let changed = conn
            .execute(
                "UPDATE todos SET completed = CASE WHEN completed = 0 THEN 1 ELSE 0 END WHERE id = ?1",
                params![id],
            )
            .map_err(|e| format!("Failed to toggle completion for todo {id}: {e}"))?;

        if changed == 0 {
            return Err(format!("Todo {id} not found"));
        }

        Self::fetch_todo_by_id(&conn, id)?
            .ok_or_else(|| format!("Todo {id} not found after toggle"))
    }

    pub fn delete_todo(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("DB lock poisoned: {e}"))?;
        let changed = conn
            .execute("DELETE FROM todos WHERE id = ?1", params![id])
            .map_err(|e| format!("Failed to delete todo {id}: {e}"))?;
        if changed == 0 {
            return Err(format!("Todo {id} not found"));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initializes_schema_and_default_settings() {
        let db = Database::new_in_memory().expect("in-memory db");
        assert_eq!(db.get_history_limit().unwrap(), 20);
        assert!(db.list_clips().unwrap().is_empty());
    }

    #[test]
    fn deduplicates_identical_clips_by_bumping_timestamp() {
        let db = Database::new_in_memory().unwrap();
        let first = db.insert_clip("hello", "text", Some("hello"), None).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(2));
        db.insert_clip("world", "text", Some("world"), None).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(2));
        let bumped = db.insert_clip("hello", "text", Some("hello"), None).unwrap();

        assert_eq!(first.id, bumped.id);
        let list = db.list_clips().unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].content, "hello");
        assert_eq!(list[1].content, "world");
    }

    #[test]
    fn trims_unpinned_history_to_limit_while_preserving_pinned() {
        let db = Database::new_in_memory().unwrap();
        {
            let conn = db.conn.lock().unwrap();
            conn.execute(
                "UPDATE settings SET value = '3' WHERE key = 'history_limit'",
                [],
            )
            .unwrap();
        }

        let pinned = db.insert_clip("keep-me", "text", Some("keep-me"), None).unwrap();
        db.toggle_pin_clip(pinned.id).unwrap();

        for i in 1..=5 {
            std::thread::sleep(std::time::Duration::from_millis(2));
            let text = format!("item-{i}");
            db.insert_clip(&text, "text", Some(&text), None).unwrap();
        }

        let list = db.list_clips().unwrap();
        assert_eq!(list.len(), 4); // 1 pinned + 3 unpinned
        assert!(list[0].pinned);
        assert_eq!(list[0].content, "keep-me");
        assert_eq!(list[1].content, "item-5");
        assert_eq!(list[2].content, "item-4");
        assert_eq!(list[3].content, "item-3");
    }

    #[test]
    fn toggle_pin_and_delete_work() {
        let db = Database::new_in_memory().unwrap();
        let clip = db.insert_clip("abc", "text", Some("abc"), None).unwrap();
        assert!(!clip.pinned);

        let pinned = db.toggle_pin_clip(clip.id).unwrap();
        assert!(pinned.pinned);

        let unpinned = db.toggle_pin_clip(clip.id).unwrap();
        assert!(!unpinned.pinned);

        db.delete_clip(clip.id).unwrap();
        assert!(db.get_clip(clip.id).unwrap().is_none());
    }

    #[test]
    fn adds_and_lists_todos_in_priority_and_due_order() {
        let db = Database::new_in_memory().unwrap();
        let low = db
            .add_todo(NewTodoInput {
                title: "Low priority".into(),
                notes: None,
                tag: Some("  chore  ".into()),
                priority: Some(1),
                due_at: Some(1000),
            })
            .unwrap();
        assert_eq!(low.tag.as_deref(), Some("chore"));

        let high_later = db
            .add_todo(NewTodoInput {
                title: "High later".into(),
                notes: Some("  details  ".into()),
                tag: None,
                priority: Some(3),
                due_at: Some(2000),
            })
            .unwrap();
        let high_sooner = db
            .add_todo(NewTodoInput {
                title: "High sooner".into(),
                notes: None,
                tag: None,
                priority: Some(3),
                due_at: Some(1000),
            })
            .unwrap();
        let high_nodue = db
            .add_todo(NewTodoInput {
                title: "High no due".into(),
                notes: None,
                tag: None,
                priority: Some(99), // clamped to 3
                due_at: None,
            })
            .unwrap();
        assert_eq!(high_nodue.priority, 3);

        db.toggle_complete(high_sooner.id).unwrap();

        let list = db.list_todos().unwrap();
        assert_eq!(list.len(), 4);
        assert_eq!(list[0].id, high_later.id);
        assert_eq!(list[1].id, high_nodue.id);
        assert_eq!(list[2].id, low.id);
        assert_eq!(list[3].id, high_sooner.id);
        assert!(list[3].completed);
    }

    #[test]
    fn rejects_empty_todo_title() {
        let db = Database::new_in_memory().unwrap();
        let err = db
            .add_todo(NewTodoInput {
                title: "   ".into(),
                notes: None,
                tag: None,
                priority: None,
                due_at: None,
            })
            .unwrap_err();
        assert!(err.contains("empty"));
    }

    #[test]
    fn updates_toggles_and_deletes_todo() {
        let db = Database::new_in_memory().unwrap();
        let todo = db
            .add_todo(NewTodoInput {
                title: "Draft report".into(),
                notes: None,
                tag: Some("work".into()),
                priority: None,
                due_at: None,
            })
            .unwrap();
        assert_eq!(todo.priority, 2);
        assert!(!todo.completed);

        let updated = db
            .update_todo(UpdateTodoInput {
                id: todo.id,
                title: "Final report".into(),
                notes: Some("Send to team".into()),
                tag: Some("".into()),
                priority: 3,
                due_at: Some(5000),
            })
            .unwrap();
        assert_eq!(updated.title, "Final report");
        assert_eq!(updated.notes.as_deref(), Some("Send to team"));
        assert_eq!(updated.tag, None);
        assert_eq!(updated.priority, 3);
        assert_eq!(updated.due_at, Some(5000));

        let toggled = db.toggle_complete(todo.id).unwrap();
        assert!(toggled.completed);

        db.delete_todo(todo.id).unwrap();
        assert!(db.list_todos().unwrap().is_empty());
    }

    #[test]
    fn updates_history_limit_and_trims_existing_unpinned_clips() {
        let db = Database::new_in_memory().unwrap();
        let pinned = db.insert_clip("keep", "text", Some("keep"), None).unwrap();
        db.toggle_pin_clip(pinned.id).unwrap();

        for i in 1..=5 {
            std::thread::sleep(std::time::Duration::from_millis(2));
            let text = format!("clip-{i}");
            db.insert_clip(&text, "text", Some(&text), None).unwrap();
        }

        let clamped = db.set_history_limit(2).unwrap();
        assert_eq!(clamped, 2);

        let clips = db.list_clips().unwrap();
        assert_eq!(clips.len(), 3); // 1 pinned + 2 newest unpinned
        assert_eq!(clips[0].content, "keep");
        assert_eq!(clips[1].content, "clip-5");
        assert_eq!(clips[2].content, "clip-4");
    }

    #[test]
    fn normalizes_and_persists_excluded_apps() {
        let db = Database::new_in_memory().unwrap();
        let saved = db
            .set_excluded_apps(vec![
                "  KeePassXC ".into(),
                "".into(),
                "keepassxc".into(),
                "Bitwarden".into(),
            ])
            .unwrap();
        assert_eq!(saved, vec!["KeePassXC", "Bitwarden"]);
        assert_eq!(db.get_excluded_apps().unwrap(), vec!["KeePassXC", "Bitwarden"]);
    }
}
