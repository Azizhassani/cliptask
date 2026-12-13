use crate::window::WindowController;
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[cfg(target_os = "linux")]
const SHORTCUT_ID: &str = "toggle-cliptask";
#[cfg(target_os = "linux")]
const SHORTCUT_DESC: &str = "Toggle ClipTask panel";

#[derive(Debug, Clone, Serialize)]
pub struct HotkeyStatus {
    pub backend: String,
    pub shortcut: String,
    pub active: bool,
}

struct HotkeyState {
    status: HotkeyStatus,
    #[cfg(target_os = "linux")]
    wayland_shutdown: Option<tokio::sync::oneshot::Sender<()>>,
}

pub struct HotkeyManager {
    state: Arc<Mutex<HotkeyState>>,
}

pub fn is_wayland_session() -> bool {
    if std::env::var("WAYLAND_DISPLAY")
        .map(|v| !v.trim().is_empty())
        .unwrap_or(false)
    {
        return true;
    }
    std::env::var("XDG_SESSION_TYPE")
        .map(|v| v.trim().eq_ignore_ascii_case("wayland"))
        .unwrap_or(false)
}

/// Converts a Tauri/Electron-style accelerator (e.g. `CommandOrControl+Shift+V`)
/// into the XDG GlobalShortcuts `preferred_trigger` format (`CTRL+SHIFT+v`).
pub fn to_xdg_trigger(accelerator: &str) -> String {
    accelerator
        .split('+')
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .map(|part| match part.to_ascii_lowercase().as_str() {
            "commandorcontrol" | "cmdorcontrol" | "control" | "ctrl" => "CTRL".to_string(),
            "shift" => "SHIFT".to_string(),
            "alt" | "option" => "ALT".to_string(),
            "super" | "meta" | "command" | "cmd" => "LOGO".to_string(),
            "space" => "space".to_string(),
            "enter" | "return" => "Return".to_string(),
            other if other.len() == 1 && other.chars().all(|c| c.is_ascii_alphabetic()) => {
                other.to_string()
            }
            _ => part.to_string(),
        })
        .collect::<Vec<_>>()
        .join("+")
}

impl HotkeyManager {
    pub fn new() -> Self {
        let initial_backend = if cfg!(target_os = "linux") && is_wayland_session() {
            "wayland-portal"
        } else {
            "x11"
        };

        Self {
            state: Arc::new(Mutex::new(HotkeyState {
                status: HotkeyStatus {
                    backend: initial_backend.to_string(),
                    shortcut: "CommandOrControl+Shift+V".to_string(),
                    active: false,
                },
                #[cfg(target_os = "linux")]
                wayland_shutdown: None,
            })),
        }
    }

    pub fn status(&self) -> HotkeyStatus {
        self.state
            .lock()
            .map(|s| s.status.clone())
            .unwrap_or(HotkeyStatus {
                backend: "unknown".to_string(),
                shortcut: String::new(),
                active: false,
            })
    }

    pub fn register(
        &self,
        app: &AppHandle,
        accelerator: &str,
        window_ctrl: Arc<WindowController>,
    ) {
        self.unregister(app);

        #[cfg(target_os = "linux")]
        if is_wayland_session() {
            self.register_wayland_portal(app, accelerator, window_ctrl);
            return;
        }

        self.register_x11(app, accelerator, window_ctrl);
    }

    pub fn rebind(
        &self,
        app: &AppHandle,
        accelerator: &str,
        window_ctrl: Arc<WindowController>,
    ) -> Result<HotkeyStatus, String> {
        let trimmed = accelerator.trim();
        if trimmed.is_empty() {
            return Err("Hotkey cannot be empty".to_string());
        }

        self.register(app, trimmed, window_ctrl);
        let status = self.status();

        if status.backend == "x11" && !status.active {
            return Err(format!(
                "Could not register shortcut '{trimmed}' on X11 (check format or conflict)"
            ));
        }
        Ok(status)
    }

    pub fn unregister(&self, app: &AppHandle) {
        if let Ok(mut guard) = self.state.lock() {
            #[cfg(target_os = "linux")]
            if let Some(tx) = guard.wayland_shutdown.take() {
                let _ = tx.send(());
            }
            guard.status.active = false;
        }

        if !(cfg!(target_os = "linux") && is_wayland_session()) {
            let _ = app.global_shortcut().unregister_all();
        }
    }

    fn register_x11(
        &self,
        app: &AppHandle,
        accelerator: &str,
        window_ctrl: Arc<WindowController>,
    ) {
        let register_res =
            app.global_shortcut()
                .on_shortcut(accelerator, move |app_handle, _sc, event| {
                    if event.state == ShortcutState::Pressed {
                        window_ctrl.toggle(app_handle);
                    }
                });

        let active = match register_res {
            Ok(()) => true,
            Err(err) => {
                eprintln!("ClipTask: failed to register X11 shortcut '{accelerator}': {err}");
                false
            }
        };

        if let Ok(mut guard) = self.state.lock() {
            guard.status = HotkeyStatus {
                backend: "x11".to_string(),
                shortcut: accelerator.to_string(),
                active,
            };
        }
    }

    #[cfg(target_os = "linux")]
    fn register_wayland_portal(
        &self,
        app: &AppHandle,
        accelerator: &str,
        window_ctrl: Arc<WindowController>,
    ) {
        let (shutdown_tx, mut shutdown_rx) = tokio::sync::oneshot::channel::<()>();
        let xdg_trigger = to_xdg_trigger(accelerator);

        if let Ok(mut guard) = self.state.lock() {
            guard.wayland_shutdown = Some(shutdown_tx);
            guard.status = HotkeyStatus {
                backend: "wayland-portal".to_string(),
                shortcut: accelerator.to_string(),
                active: false,
            };
        }

        let app_handle = app.clone();
        let state = Arc::clone(&self.state);
        let fallback_label = accelerator.to_string();

        tauri::async_runtime::spawn(async move {
            use ashpd::desktop::global_shortcuts::{GlobalShortcuts, NewShortcut};
            use futures_util::StreamExt;

            let proxy = match GlobalShortcuts::new().await {
                Ok(p) => p,
                Err(err) => {
                    eprintln!("ClipTask: GlobalShortcuts portal unavailable: {err}");
                    return;
                }
            };

            let session = match proxy.create_session().await {
                Ok(s) => s,
                Err(err) => {
                    eprintln!("ClipTask: failed to create GlobalShortcuts session: {err}");
                    return;
                }
            };

            let mut bound_trigger: Option<String> = None;

            if let Ok(req) = proxy.list_shortcuts(&session).await {
                if let Ok(listed) = req.response() {
                    if let Some(existing) = listed
                        .shortcuts()
                        .iter()
                        .find(|s| s.id() == SHORTCUT_ID)
                    {
                        let desc = existing.trigger_description().trim();
                        if !desc.is_empty() {
                            bound_trigger = Some(desc.to_string());
                        } else {
                            bound_trigger = Some(fallback_label.clone());
                        }
                    }
                }
            }

            if bound_trigger.is_none() {
                let new_shortcut = NewShortcut::new(SHORTCUT_ID, SHORTCUT_DESC)
                    .preferred_trigger(Some(xdg_trigger.as_str()));

                match proxy.bind_shortcuts(&session, &[new_shortcut], None).await {
                    Ok(req) => match req.response() {
                        Ok(resp) => {
                            let desc = resp
                                .shortcuts()
                                .iter()
                                .find(|s| s.id() == SHORTCUT_ID)
                                .map(|s| s.trigger_description().trim().to_string())
                                .filter(|s| !s.is_empty());
                            bound_trigger = Some(desc.unwrap_or_else(|| fallback_label.clone()));
                        }
                        Err(err) => {
                            eprintln!("ClipTask: portal shortcut binding cancelled or failed: {err}");
                            let _ = session.close().await;
                            return;
                        }
                    },
                    Err(err) => {
                        eprintln!("ClipTask: failed to call bind_shortcuts: {err}");
                        let _ = session.close().await;
                        return;
                    }
                }
            }

            let maybe_status = if let Ok(mut guard) = state.lock() {
                guard.status.active = true;
                if let Some(trigger) = bound_trigger {
                    guard.status.shortcut = trigger;
                }
                Some(guard.status.clone())
            } else {
                None
            };
            if let Some(status) = maybe_status {
                let _ = app_handle.emit("hotkey:changed", &status);
            }

            let activated = match proxy.receive_activated().await {
                Ok(stream) => stream,
                Err(err) => {
                    eprintln!("ClipTask: failed to subscribe to portal Activated signal: {err}");
                    let _ = session.close().await;
                    return;
                }
            };
            let mut activated = Box::pin(activated);

            let mut shortcuts_changed = match proxy.receive_shortcuts_changed().await {
                Ok(stream) => Some(Box::pin(stream)),
                Err(_) => None,
            };

            loop {
                tokio::select! {
                    _ = &mut shutdown_rx => {
                        break;
                    }
                    maybe_ev = activated.next() => {
                        match maybe_ev {
                            Some(ev) if ev.shortcut_id() == SHORTCUT_ID => {
                                window_ctrl.toggle(&app_handle);
                            }
                            Some(_) => {}
                            None => break,
                        }
                    }
                    maybe_changed = async {
                        match shortcuts_changed.as_mut() {
                            Some(stream) => stream.next().await,
                            None => std::future::pending().await,
                        }
                    } => {
                        match maybe_changed {
                            Some(changed) => {
                                if let Some(updated) = changed
                                    .shortcuts()
                                    .iter()
                                    .find(|s| s.id() == SHORTCUT_ID)
                                {
                                    let desc = updated.trigger_description().trim();
                                    if !desc.is_empty() {
                                        let next_status = if let Ok(mut guard) = state.lock() {
                                            guard.status.shortcut = desc.to_string();
                                            Some(guard.status.clone())
                                        } else {
                                            None
                                        };
                                        if let Some(status) = next_status {
                                            let _ = app_handle.emit("hotkey:changed", &status);
                                        }
                                    }
                                }
                            }
                            None => {
                                shortcuts_changed = None;
                            }
                        }
                    }
                }
            }

            let _ = session.close().await;
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_accelerators_to_xdg_triggers() {
        assert_eq!(to_xdg_trigger("CommandOrControl+Shift+V"), "CTRL+SHIFT+v");
        assert_eq!(to_xdg_trigger("Alt+Space"), "ALT+space");
        assert_eq!(to_xdg_trigger("Super+Shift+F5"), "LOGO+SHIFT+F5");
        assert_eq!(to_xdg_trigger("Ctrl+Enter"), "CTRL+Return");
    }
}
