use crate::db::Database;
use arboard::{Clipboard, ImageData};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::imageops::FilterType;
use image::{ImageFormat, RgbaImage};
use sha2::{Digest, Sha256};
use std::borrow::Cow;
use std::io::Cursor;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const POLL_INTERVAL: Duration = Duration::from_millis(500);
const MAX_RAW_IMAGE_BYTES: usize = 24 * 1024 * 1024;
const PNG_DATA_URL_PREFIX: &str = "data:image/png;base64,";

pub enum ClipboardCommand {
    SetText {
        text: String,
        reply: mpsc::Sender<Result<(), String>>,
    },
    SetImage {
        png_data_url: String,
        reply: mpsc::Sender<Result<(), String>>,
    },
}

/// Thread-safe handle to the single clipboard owner worker thread.
/// Keeping one `arboard::Clipboard` instance alive ensures Linux X11/Wayland
/// retains clipboard ownership after `copy_clip` returns.
#[derive(Clone)]
pub struct ClipboardHandle {
    tx: mpsc::Sender<ClipboardCommand>,
    paused: Arc<AtomicBool>,
}

impl ClipboardHandle {
    pub fn is_paused(&self) -> bool {
        self.paused.load(Ordering::Relaxed)
    }

    pub fn set_paused(&self, paused: bool) {
        self.paused.store(paused, Ordering::Relaxed);
    }

    pub fn set_text(&self, text: String) -> Result<(), String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(ClipboardCommand::SetText {
                text,
                reply: reply_tx,
            })
            .map_err(|_| "Clipboard worker is unavailable".to_string())?;
        reply_rx
            .recv()
            .map_err(|_| "Clipboard worker dropped reply".to_string())?
    }

    pub fn set_image(&self, png_data_url: String) -> Result<(), String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(ClipboardCommand::SetImage {
                png_data_url,
                reply: reply_tx,
            })
            .map_err(|_| "Clipboard worker is unavailable".to_string())?;
        reply_rx
            .recv()
            .map_err(|_| "Clipboard worker dropped reply".to_string())?
    }
}

pub fn hash_bytes(prefix: &str, data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(prefix.as_bytes());
    hasher.update(data);
    let digest = hasher.finalize();
    let mut out = String::with_capacity(digest.len() * 2);
    for byte in digest {
        use std::fmt::Write;
        let _ = write!(out, "{byte:02x}");
    }
    out
}

fn hash_image(width: usize, height: usize, bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"image:");
    hasher.update(width.to_le_bytes());
    hasher.update(height.to_le_bytes());
    hasher.update(bytes);
    let digest = hasher.finalize();
    let mut out = String::with_capacity(digest.len() * 2);
    for byte in digest {
        use std::fmt::Write;
        let _ = write!(out, "{byte:02x}");
    }
    out
}

pub fn classify_text(text: &str) -> &'static str {
    let trimmed = text.trim();
    if !trimmed.contains(char::is_whitespace) {
        let lower = trimmed.to_ascii_lowercase();
        if lower.starts_with("http://")
            || lower.starts_with("https://")
            || lower.starts_with("ftp://")
            || lower.starts_with("www.")
        {
            return "link";
        }
    }

    if trimmed.starts_with("```") || trimmed.starts_with("#!/") {
        return "code";
    }

    let line_count = trimmed.lines().count();
    let code_tokens = [
        "fn ", "def ", "function ", "const ", "let ", "import ", "export ", "class ", "struct ",
        "impl ", "SELECT ", "=>", "->", "::", "</",
    ];
    let has_code_token = code_tokens.iter().any(|tok| trimmed.contains(tok));
    let has_braces_or_semi =
        trimmed.contains('{') && trimmed.contains('}') || trimmed.ends_with(';');

    if has_code_token || (line_count >= 2 && has_braces_or_semi) {
        return "code";
    }

    "text"
}

pub fn make_text_preview(text: &str) -> String {
    let trimmed = text.trim();
    const MAX_CHARS: usize = 240;
    if trimmed.chars().count() <= MAX_CHARS {
        return trimmed.to_string();
    }
    let truncated: String = trimmed.chars().take(MAX_CHARS - 1).collect();
    format!("{truncated}…")
}

fn encode_rgba_png_data_url(img: &RgbaImage) -> Option<String> {
    let mut buf = Cursor::new(Vec::new());
    image::DynamicImage::ImageRgba8(img.clone())
        .write_to(&mut buf, ImageFormat::Png)
        .ok()?;
    Some(format!("{PNG_DATA_URL_PREFIX}{}", BASE64.encode(buf.into_inner())))
}

fn encode_image_and_thumbnail(img: &ImageData<'_>) -> Option<(String, String)> {
    if img.bytes.is_empty() || img.bytes.len() > MAX_RAW_IMAGE_BYTES {
        return None;
    }
    let width = u32::try_from(img.width).ok()?;
    let height = u32::try_from(img.height).ok()?;
    let rgba = RgbaImage::from_raw(width, height, img.bytes.as_ref().to_vec())?;

    let full_url = encode_rgba_png_data_url(&rgba)?;
    let thumb = if width > 320 || height > 180 {
        image::DynamicImage::ImageRgba8(rgba)
            .resize(320, 180, FilterType::Triangle)
            .to_rgba8()
    } else {
        rgba
    };
    let thumb_url = encode_rgba_png_data_url(&thumb)?;
    Some((full_url, thumb_url))
}

fn decode_png_data_url(data_url: &str) -> Result<(usize, usize, Vec<u8>), String> {
    let b64 = data_url
        .strip_prefix(PNG_DATA_URL_PREFIX)
        .unwrap_or(data_url);
    let raw_png = BASE64
        .decode(b64)
        .map_err(|e| format!("Failed to decode base64 image clip: {e}"))?;
    let dyn_img = image::load_from_memory(&raw_png)
        .map_err(|e| format!("Failed to parse PNG image clip: {e}"))?;
    let rgba = dyn_img.to_rgba8();
    let width = rgba.width() as usize;
    let height = rgba.height() as usize;
    Ok((width, height, rgba.into_raw()))
}

pub fn parse_wm_class(raw: &[u8]) -> Option<String> {
    let mut parts = raw
        .split(|&b| b == 0)
        .filter(|s| !s.is_empty())
        .map(|s| String::from_utf8_lossy(s).trim().to_string())
        .filter(|s| !s.is_empty());

    let instance = parts.next();
    let class_name = parts.next();
    class_name.or(instance)
}

#[cfg(target_os = "linux")]
fn active_window_class() -> Option<String> {
    use x11rb::connection::Connection;
    use x11rb::protocol::xproto::{AtomEnum, ConnectionExt};

    let (conn, screen_num) = x11rb::connect(None).ok()?;
    let root = conn.setup().roots.get(screen_num)?.root;

    let net_active = conn
        .intern_atom(false, b"_NET_ACTIVE_WINDOW")
        .ok()?
        .reply()
        .ok()?
        .atom;
    let wm_class_atom = conn
        .intern_atom(false, b"WM_CLASS")
        .ok()?
        .reply()
        .ok()?
        .atom;

    let active_reply = conn
        .get_property(false, root, net_active, AtomEnum::WINDOW, 0, 1)
        .ok()?
        .reply()
        .ok()?;
    let active_win = active_reply.value32()?.next()?;
    if active_win == 0 {
        return None;
    }

    let class_reply = conn
        .get_property(false, active_win, wm_class_atom, AtomEnum::STRING, 0, 1024)
        .ok()?
        .reply()
        .ok()?;
    parse_wm_class(&class_reply.value)
}

#[cfg(not(target_os = "linux"))]
fn active_window_class() -> Option<String> {
    None
}

#[cfg(target_os = "linux")]
fn has_wayland_secret_hint() -> bool {
    if !crate::hotkey::is_wayland_session() {
        return false;
    }
    use std::io::Read;
    use wl_clipboard_rs::paste::{get_contents, get_mime_types, ClipboardType, MimeType, Seat};

    let Ok(mimes) = get_mime_types(ClipboardType::Regular, Seat::Unspecified) else {
        return false;
    };
    if !mimes.iter().any(|m| m == "x-kde-passwordManagerHint") {
        return false;
    }
    let Ok((mut pipe, _mime)) = get_contents(
        ClipboardType::Regular,
        Seat::Unspecified,
        MimeType::Specific("x-kde-passwordManagerHint"),
    ) else {
        return false;
    };

    let mut buf = Vec::with_capacity(16);
    if pipe.read_to_end(&mut buf).is_err() {
        return false;
    }
    String::from_utf8_lossy(&buf)
        .trim()
        .eq_ignore_ascii_case("secret")
}

#[cfg(not(target_os = "linux"))]
fn has_wayland_secret_hint() -> bool {
    false
}

pub fn is_excluded_app(source_app: Option<&str>, excluded_apps: &[String]) -> bool {
    let Some(app) = source_app else {
        return false;
    };
    let lower = app.to_ascii_lowercase();
    excluded_apps.iter().any(|blocked| {
        let b = blocked.trim().to_ascii_lowercase();
        !b.is_empty() && lower.contains(&b)
    })
}

fn seed_initial_hash(clipboard: &mut Clipboard) -> Option<String> {
    if let Ok(text) = clipboard.get_text() {
        if !text.trim().is_empty() {
            return Some(hash_bytes("text:", text.as_bytes()));
        }
    }
    if let Ok(img) = clipboard.get_image() {
        if !img.bytes.is_empty() {
            return Some(hash_image(img.width, img.height, img.bytes.as_ref()));
        }
    }
    None
}

pub fn start_watcher(app: AppHandle, db: Arc<Database>) -> ClipboardHandle {
    let (tx, rx) = mpsc::channel::<ClipboardCommand>();
    let paused = Arc::new(AtomicBool::new(false));
    let paused_for_thread = Arc::clone(&paused);

    std::thread::Builder::new()
        .name("cliptask-clipboard-watcher".into())
        .spawn(move || {
            let mut clipboard = loop {
                match Clipboard::new() {
                    Ok(cb) => break cb,
                    Err(err) => {
                        eprintln!("ClipTask: waiting for clipboard backend ({err})");
                        if let Ok(cmd) = rx.recv_timeout(Duration::from_secs(1)) {
                            match cmd {
                                ClipboardCommand::SetText { reply, .. }
                                | ClipboardCommand::SetImage { reply, .. } => {
                                    let _ = reply.send(Err(format!(
                                        "Clipboard backend unavailable: {err}"
                                    )));
                                }
                            }
                        }
                    }
                }
            };

            let mut last_hash = seed_initial_hash(&mut clipboard);

            loop {
                match rx.recv_timeout(POLL_INTERVAL) {
                    Ok(ClipboardCommand::SetText { text, reply }) => {
                        last_hash = Some(hash_bytes("text:", text.as_bytes()));
                        let res = clipboard
                            .set_text(text)
                            .map_err(|e| format!("Failed to set clipboard text: {e}"));
                        let _ = reply.send(res);
                    }
                    Ok(ClipboardCommand::SetImage { png_data_url, reply }) => {
                        let res = match decode_png_data_url(&png_data_url) {
                            Ok((width, height, bytes)) => {
                                last_hash = Some(hash_image(width, height, &bytes));
                                clipboard
                                    .set_image(ImageData {
                                        width,
                                        height,
                                        bytes: Cow::Owned(bytes),
                                    })
                                    .map_err(|e| format!("Failed to set clipboard image: {e}"))
                            }
                            Err(err) => Err(err),
                        };
                        let _ = reply.send(res);
                    }
                    Err(RecvTimeoutError::Timeout) => {
                        poll_once(
                            &app,
                            &db,
                            &mut clipboard,
                            &mut last_hash,
                            paused_for_thread.load(Ordering::Relaxed),
                        );
                    }
                    Err(RecvTimeoutError::Disconnected) => break,
                }
            }
        })
        .expect("Failed to spawn clipboard watcher thread");

    ClipboardHandle { tx, paused }
}

fn check_privacy_gate(db: &Database, paused: bool) -> (bool, Option<String>) {
    if paused || has_wayland_secret_hint() {
        return (true, None);
    }
    let source_app = active_window_class();
    let excluded = db.get_excluded_apps().unwrap_or_default();
    if is_excluded_app(source_app.as_deref(), &excluded) {
        return (true, source_app);
    }
    (false, source_app)
}

fn poll_once(
    app: &AppHandle,
    db: &Arc<Database>,
    clipboard: &mut Clipboard,
    last_hash: &mut Option<String>,
    paused: bool,
) {
    if let Ok(text) = clipboard.get_text() {
        if !text.trim().is_empty() {
            let hash = hash_bytes("text:", text.as_bytes());
            if last_hash.as_deref() == Some(hash.as_str()) {
                return;
            }
            *last_hash = Some(hash);

            let (skip, source_app) = check_privacy_gate(db, paused);
            if skip {
                return;
            }

            let content_type = classify_text(&text);
            let preview = make_text_preview(&text);
            match db.insert_clip(&text, content_type, Some(&preview), source_app.as_deref()) {
                Ok(clip) => {
                    let _ = app.emit("clip:new", &clip);
                }
                Err(err) => eprintln!("ClipTask: failed to store text clip: {err}"),
            }
            return;
        }
    }

    if let Ok(img) = clipboard.get_image() {
        if !img.bytes.is_empty() {
            let hash = hash_image(img.width, img.height, img.bytes.as_ref());
            if last_hash.as_deref() == Some(hash.as_str()) {
                return;
            }
            *last_hash = Some(hash);

            let (skip, source_app) = check_privacy_gate(db, paused);
            if skip {
                return;
            }

            if let Some((full_url, thumb_url)) = encode_image_and_thumbnail(&img) {
                match db.insert_clip(&full_url, "image", Some(&thumb_url), source_app.as_deref()) {
                    Ok(clip) => {
                        let _ = app.emit("clip:new", &clip);
                    }
                    Err(err) => eprintln!("ClipTask: failed to store image clip: {err}"),
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_links_code_and_plain_text() {
        assert_eq!(classify_text("https://example.com/path?a=1"), "link");
        assert_eq!(classify_text("www.kali.org"), "link");
        assert_eq!(classify_text("fn main() {\n    println!(\"hi\");\n}"), "code");
        assert_eq!(classify_text("#!/usr/bin/env bash\necho ok"), "code");
        assert_eq!(classify_text("Buy milk and coffee"), "text");
    }

    #[test]
    fn truncates_preview_safely_on_utf8_boundaries() {
        let long_text = "é".repeat(300);
        let preview = make_text_preview(&long_text);
        assert!(preview.ends_with('…'));
        assert_eq!(preview.chars().count(), 240);
    }

    #[test]
    fn detects_excluded_password_managers() {
        let excluded = vec![
            "keepassxc".to_string(),
            "bitwarden".to_string(),
            "1password".to_string(),
            "firefox".to_string(),
        ];
        assert!(is_excluded_app(Some("KeePassXC"), &excluded));
        assert!(is_excluded_app(Some("bitwarden-desktop"), &excluded));
        assert!(is_excluded_app(Some("1Password"), &excluded));
        assert!(is_excluded_app(Some("Firefox"), &excluded));
        assert!(!is_excluded_app(Some("org.gnome.Terminal"), &excluded));
        assert!(!is_excluded_app(None, &excluded));
    }

    #[test]
    fn parses_x11_wm_class_bytes() {
        assert_eq!(
            parse_wm_class(b"navigator\0Firefox\0"),
            Some("Firefox".to_string())
        );
        assert_eq!(
            parse_wm_class(b"keepassxc\0"),
            Some("keepassxc".to_string())
        );
        assert_eq!(parse_wm_class(b"\0\0"), None);
    }

    #[test]
    fn hashes_deterministically() {
        assert_eq!(hash_bytes("text:", b"abc"), hash_bytes("text:", b"abc"));
        assert_ne!(hash_bytes("text:", b"abc"), hash_bytes("text:", b"abd"));
    }
}
