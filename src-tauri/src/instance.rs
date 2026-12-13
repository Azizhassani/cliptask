use crate::window::WindowController;
use std::io::{Read, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::AppHandle;

pub struct SingleInstanceGuard {
    path: PathBuf,
    listener: Option<UnixListener>,
}

pub enum InstanceLock {
    Primary(SingleInstanceGuard),
    Secondary,
}

fn default_socket_path() -> PathBuf {
    if let Ok(runtime_dir) = std::env::var("XDG_RUNTIME_DIR") {
        if !runtime_dir.trim().is_empty() {
            return PathBuf::from(runtime_dir).join("cliptask.sock");
        }
    }
    let user = std::env::var("USER").unwrap_or_else(|_| "user".to_string());
    std::env::temp_dir().join(format!("cliptask-{user}.sock"))
}

pub fn acquire_or_notify(show_existing: bool) -> InstanceLock {
    acquire_or_notify_at(default_socket_path(), show_existing)
}

fn acquire_or_notify_at(path: PathBuf, show_existing: bool) -> InstanceLock {
    if let Ok(mut stream) = UnixStream::connect(&path) {
        if show_existing {
            let _ = stream.write_all(b"show\n");
            let _ = stream.flush();
        }
        return InstanceLock::Secondary;
    }

    if path.exists() {
        let _ = std::fs::remove_file(&path);
    }
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    match UnixListener::bind(&path) {
        Ok(listener) => {
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
            }
            InstanceLock::Primary(SingleInstanceGuard {
                path,
                listener: Some(listener),
            })
        }
        Err(_) => {
            // Race fallback: another instance just bound it.
            if let Ok(mut stream) = UnixStream::connect(&path) {
                if show_existing {
                    let _ = stream.write_all(b"show\n");
                    let _ = stream.flush();
                }
                return InstanceLock::Secondary;
            }
            InstanceLock::Primary(SingleInstanceGuard {
                path,
                listener: None,
            })
        }
    }
}

impl SingleInstanceGuard {
    pub fn spawn_listener(&mut self, app: AppHandle, window_ctrl: Arc<WindowController>) {
        let Some(listener) = self.listener.take() else {
            return;
        };
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                if read_show_command(stream) {
                    window_ctrl.show(&app);
                }
            }
        });
    }

    pub fn cleanup(&self) {
        remove_socket_if_present(&self.path);
    }
}

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        remove_socket_if_present(&self.path);
    }
}

fn read_show_command(mut stream: UnixStream) -> bool {
    let mut buf = [0u8; 32];
    if let Ok(n) = stream.read(&mut buf) {
        let msg = std::str::from_utf8(&buf[..n]).unwrap_or("");
        return msg.contains("show");
    }
    false
}

fn remove_socket_if_present(path: &Path) {
    if path.exists() {
        let _ = std::fs::remove_file(path);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    #[test]
    fn second_instance_signals_primary_listener() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let sock_path = std::env::temp_dir().join(format!("cliptask-test-{nonce}.sock"));

        let InstanceLock::Primary(mut primary) = acquire_or_notify_at(sock_path.clone(), true)
        else {
            panic!("Expected primary lock");
        };

        let listener = primary.listener.take().expect("listener bound");
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            if let Ok((stream, _)) = listener.accept() {
                let _ = tx.send(read_show_command(stream));
            }
        });

        let second = acquire_or_notify_at(sock_path.clone(), true);
        assert!(matches!(second, InstanceLock::Secondary));

        let signaled = rx.recv_timeout(Duration::from_secs(2)).unwrap();
        assert!(signaled);

        primary.cleanup();
        assert!(!sock_path.exists());
    }
}
