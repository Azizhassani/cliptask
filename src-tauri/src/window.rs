use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

const BLUR_GRACE_WINDOW: Duration = Duration::from_millis(300);

pub struct WindowController {
    last_shown_at: Mutex<Option<Instant>>,
}

impl WindowController {
    pub fn new() -> Self {
        Self {
            last_shown_at: Mutex::new(None),
        }
    }

    fn record_shown_at(&self, now: Instant) {
        if let Ok(mut guard) = self.last_shown_at.lock() {
            *guard = Some(now);
        }
    }

    pub fn should_hide_on_blur(&self, now: Instant) -> bool {
        let Ok(guard) = self.last_shown_at.lock() else {
            return true;
        };
        match *guard {
            Some(shown_at) => now.saturating_duration_since(shown_at) >= BLUR_GRACE_WINDOW,
            None => true,
        }
    }

    pub fn show(&self, app: &AppHandle) {
        self.record_shown_at(Instant::now());
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.center();
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
        let _ = app.emit("window:shown", ());
    }

    pub fn hide(&self, app: &AppHandle) {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.hide();
        }
    }

    pub fn toggle(&self, app: &AppHandle) {
        let is_visible = app
            .get_webview_window("main")
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false);

        if is_visible {
            self.hide(app);
        } else {
            self.show(app);
        }
    }

    pub fn handle_focus_change(&self, app: &AppHandle, focused: bool) {
        if !focused && self.should_hide_on_blur(Instant::now()) {
            self.hide(app);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ignores_blur_within_grace_window_and_allows_after() {
        let ctrl = WindowController::new();
        let t0 = Instant::now();
        assert!(ctrl.should_hide_on_blur(t0));

        ctrl.record_shown_at(t0);
        assert!(!ctrl.should_hide_on_blur(t0 + Duration::from_millis(100)));
        assert!(!ctrl.should_hide_on_blur(t0 + Duration::from_millis(299)));
        assert!(ctrl.should_hide_on_blur(t0 + Duration::from_millis(300)));
        assert!(ctrl.should_hide_on_blur(t0 + Duration::from_millis(500)));
    }
}
