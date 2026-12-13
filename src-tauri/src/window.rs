use crate::db::{clamp_window_size, Database};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalSize, Window};

const BLUR_GRACE_WINDOW: Duration = Duration::from_millis(300);
const INTERACTION_BLUR_GRACE: Duration = Duration::from_millis(500);
const BLUR_DEBOUNCE: Duration = Duration::from_millis(120);
const RESIZE_SAVE_DEBOUNCE: Duration = Duration::from_millis(250);

pub struct WindowController {
    last_shown_at: Mutex<Option<Instant>>,
    last_resize_at: Mutex<Option<Instant>>,
    pending_size: Mutex<Option<(u32, u32)>>,
    saved_size: Mutex<Option<(u32, u32)>>,
    resize_seq: AtomicU64,
    flush_scheduled: AtomicBool,
    interaction_active: AtomicBool,
    blur_suppressed: AtomicBool,
    focus_seq: AtomicU64,
    has_shown_once: AtomicBool,
}

impl WindowController {
    pub fn new() -> Self {
        Self {
            last_shown_at: Mutex::new(None),
            last_resize_at: Mutex::new(None),
            pending_size: Mutex::new(None),
            saved_size: Mutex::new(None),
            resize_seq: AtomicU64::new(0),
            flush_scheduled: AtomicBool::new(false),
            interaction_active: AtomicBool::new(false),
            blur_suppressed: AtomicBool::new(false),
            focus_seq: AtomicU64::new(0),
            has_shown_once: AtomicBool::new(false),
        }
    }

    fn record_shown_at(&self, now: Instant) {
        if let Ok(mut guard) = self.last_shown_at.lock() {
            *guard = Some(now);
        }
    }

    fn record_resize_at(&self, now: Instant) {
        if let Ok(mut guard) = self.last_resize_at.lock() {
            *guard = Some(now);
        }
    }

    /// Marks the start of an interactive window resize or move drag so compositor
    /// focus changes during the grab do not hide the window.
    pub fn begin_interaction(&self) {
        self.interaction_active.store(true, Ordering::SeqCst);
        self.record_resize_at(Instant::now());
        self.focus_seq.fetch_add(1, Ordering::SeqCst);
    }

    /// Ends an active interactive resize/move drag while retaining a brief grace window.
    pub fn end_interaction(&self) {
        self.interaction_active.store(false, Ordering::SeqCst);
        self.record_resize_at(Instant::now());
        self.focus_seq.fetch_add(1, Ordering::SeqCst);
    }

    /// Temporarily suppresses blur auto-hide (e.g., while a native select/date popup is open).
    pub fn set_blur_suppressed(&self, suppressed: bool) {
        self.blur_suppressed.store(suppressed, Ordering::SeqCst);
        if suppressed {
            self.focus_seq.fetch_add(1, Ordering::SeqCst);
        } else {
            self.record_resize_at(Instant::now());
        }
    }

    pub fn should_hide_on_blur(&self, now: Instant) -> bool {
        if self.interaction_active.load(Ordering::SeqCst)
            || self.blur_suppressed.load(Ordering::SeqCst)
        {
            return false;
        }
        if let Ok(guard) = self.last_shown_at.lock() {
            if let Some(shown_at) = *guard {
                if now.saturating_duration_since(shown_at) < BLUR_GRACE_WINDOW {
                    return false;
                }
            }
        }
        if let Ok(guard) = self.last_resize_at.lock() {
            if let Some(resized_at) = *guard {
                if now.saturating_duration_since(resized_at) < INTERACTION_BLUR_GRACE {
                    return false;
                }
            }
        }
        true
    }

    /// Restores the last persisted logical window dimensions on startup.
    pub fn restore_size(&self, app: &AppHandle, db: &Database) {
        let Ok(Some((width, height))) = db.get_window_size() else {
            return;
        };
        if let Ok(mut guard) = self.saved_size.lock() {
            *guard = Some((width, height));
        }
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.set_size(LogicalSize::new(f64::from(width), f64::from(height)));
        }
    }

    /// Schedules a debounced SQLite save when the user resizes the window.
    pub fn handle_resized(
        self: &Arc<Self>,
        window: &Window,
        physical_size: PhysicalSize<u32>,
        db: Arc<Database>,
    ) {
        if physical_size.width < 100 || physical_size.height < 100 {
            return;
        }
        let scale = window.scale_factor().unwrap_or(1.0);
        let logical = physical_size.to_logical::<f64>(scale);
        let width = logical.width.round().max(1.0) as u32;
        let height = logical.height.round().max(1.0) as u32;
        let clamped = clamp_window_size(width, height);

        self.record_resize_at(Instant::now());
        if let Ok(mut guard) = self.pending_size.lock() {
            *guard = Some(clamped);
        }
        self.resize_seq.fetch_add(1, Ordering::SeqCst);

        if self
            .flush_scheduled
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_ok()
        {
            let ctrl = Arc::clone(self);
            std::thread::spawn(move || loop {
                let seq_before = ctrl.resize_seq.load(Ordering::SeqCst);
                std::thread::sleep(RESIZE_SAVE_DEBOUNCE);
                let seq_after = ctrl.resize_seq.load(Ordering::SeqCst);
                if seq_before == seq_after {
                    ctrl.flush_pending_size(&db);
                    ctrl.flush_scheduled.store(false, Ordering::SeqCst);
                    if ctrl.resize_seq.load(Ordering::SeqCst) != seq_after
                        && ctrl
                            .flush_scheduled
                            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                            .is_ok()
                    {
                        continue;
                    }
                    break;
                }
            });
        }
    }

    /// Persists any pending resized dimensions immediately if they differ from the last saved size.
    pub fn flush_pending_size(&self, db: &Database) {
        let pending = self
            .pending_size
            .lock()
            .ok()
            .and_then(|mut guard| guard.take());
        let Some((w, h)) = pending else {
            return;
        };

        let already_saved = self
            .saved_size
            .lock()
            .ok()
            .is_some_and(|guard| *guard == Some((w, h)));
        if already_saved {
            return;
        }

        if let Ok(saved) = db.set_window_size(w, h) {
            if let Ok(mut guard) = self.saved_size.lock() {
                *guard = Some(saved);
            }
        }
    }

    pub fn show(&self, app: &AppHandle) {
        self.focus_seq.fetch_add(1, Ordering::SeqCst);
        self.interaction_active.store(false, Ordering::SeqCst);
        self.blur_suppressed.store(false, Ordering::SeqCst);
        self.record_shown_at(Instant::now());
        if let Some(window) = app.get_webview_window("main") {
            if !self.has_shown_once.swap(true, Ordering::SeqCst) {
                let _ = window.center();
            }
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
        let _ = app.emit("window:shown", ());
    }

    pub fn hide(&self, app: &AppHandle) {
        self.focus_seq.fetch_add(1, Ordering::SeqCst);
        self.interaction_active.store(false, Ordering::SeqCst);
        self.blur_suppressed.store(false, Ordering::SeqCst);
        if let Some(db) = app.try_state::<Arc<Database>>() {
            self.flush_pending_size(&db);
        }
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

    pub fn handle_focus_change(self: &Arc<Self>, app: &AppHandle, focused: bool) {
        let seq = self.focus_seq.fetch_add(1, Ordering::SeqCst) + 1;
        if focused {
            if self.interaction_active.swap(false, Ordering::SeqCst) {
                self.record_resize_at(Instant::now());
            }
            return;
        }

        if !self.should_hide_on_blur(Instant::now()) {
            return;
        }

        let ctrl = Arc::clone(self);
        let app_handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(BLUR_DEBOUNCE);
            if ctrl.focus_seq.load(Ordering::SeqCst) != seq {
                return;
            }
            if !ctrl.should_hide_on_blur(Instant::now()) {
                return;
            }
            let is_focused_now = app_handle
                .get_webview_window("main")
                .and_then(|w| w.is_focused().ok())
                .unwrap_or(false);
            if !is_focused_now {
                ctrl.hide(&app_handle);
            }
        });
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

    #[test]
    fn ignores_blur_within_resize_grace_window() {
        let ctrl = WindowController::new();
        let t0 = Instant::now();
        ctrl.record_resize_at(t0);
        assert!(!ctrl.should_hide_on_blur(t0 + Duration::from_millis(100)));
        assert!(!ctrl.should_hide_on_blur(t0 + Duration::from_millis(499)));
        assert!(ctrl.should_hide_on_blur(t0 + Duration::from_millis(500)));
    }

    #[test]
    fn suppresses_blur_while_interaction_or_popup_active() {
        let ctrl = WindowController::new();
        let t0 = Instant::now();
        ctrl.begin_interaction();
        assert!(!ctrl.should_hide_on_blur(t0 + Duration::from_secs(10)));

        ctrl.end_interaction();
        ctrl.set_blur_suppressed(true);
        assert!(!ctrl.should_hide_on_blur(t0 + Duration::from_secs(10)));

        ctrl.set_blur_suppressed(false);
        assert!(!ctrl.should_hide_on_blur(Instant::now()));
    }

    #[test]
    fn clears_interaction_and_keeps_grace_after_end_interaction() {
        let ctrl = WindowController::new();
        ctrl.begin_interaction();
        assert!(ctrl.interaction_active.load(Ordering::SeqCst));
        ctrl.end_interaction();
        assert!(!ctrl.interaction_active.load(Ordering::SeqCst));
        let now = Instant::now();
        assert!(!ctrl.should_hide_on_blur(now));
        assert!(ctrl.should_hide_on_blur(now + INTERACTION_BLUR_GRACE));
    }
}
