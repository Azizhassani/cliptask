# Changelog

All notable deviations from `PLAN.md` and phase-by-phase notes are documented here.

## Phase 0+1 — Scaffold + Clipboard Core

- **Combined Phase 0 and Phase 1:** Implemented the Tauri v2 + React/TS + Tailwind + shadcn/ui scaffold and the clipboard watcher/persistence/UI core together in one milestone.
- **Minimal tray icon ahead of Phase 3:** Added `src-tauri/src/tray.rs` with a tray icon and `Show / Hide ClipTask` + `Quit` menu in Phase 0+1 so manual verification can confirm tray icon rendering early. Global shortcut registration, frameless window styling, and auto-hide on blur remain in Phase 3.
- **Wayland clipboard support:** Enabled `arboard`'s `wayland-data-control` feature alongside X11 support in `src-tauri/Cargo.toml` because the target machine runs a Wayland session (`XDG_SESSION_TYPE=wayland` with XWayland `DISPLAY=:0`).
- **Compact dev build profile:** Set `crate-type = ["rlib"]` (desktop-only) and `[profile.dev] debug = 0` in `src-tauri/Cargo.toml` to keep `src-tauri/target` compact on disk.

## Phase 3 — Shell: Tray + Hotkey + Window Behavior

- **Dual global-shortcut backend (Wayland + X11):** Uses `ashpd` (`org.freedesktop.portal.GlobalShortcuts`) on Wayland sessions (with GNOME's one-time authorization dialog) and falls back to `tauri-plugin-global-shortcut` on X11, instead of X11-only `tauri-plugin-global-shortcut` in `PLAN.md`.
- **Centered frameless window on Wayland:** Uses compositor-managed centered placement on Wayland (with `window.center()` on X11) rather than cursor-relative or fixed-corner coordinates blocked by Wayland, plus hide-to-tray on close, `Esc` to dismiss, header `data-tauri-drag-region`, and a 300 ms post-show grace window before auto-hide on blur.

## Phase 5 — Settings & Privacy

- **Exclusion detection on Wayland (`x11rb` + MIME hint + pause toggle):** Replaced `xdotool` (not installed) with pure-Rust `x11rb` (`_NET_ACTIVE_WINDOW` → `WM_CLASS`) for X11/XWayland windows, added a Wayland `x-kde-passwordManagerHint` (`secret`) MIME-type check via `wl-clipboard-rs` for native Wayland password managers, and added a **Pause capture** toggle for manual privacy with native Wayland apps whose window class GNOME does not expose.
- **Hotkey rebind on GNOME Wayland (portal v1):** Because GNOME 49 exposes `org.freedesktop.portal.GlobalShortcuts` version 1 (without `ConfigureShortcuts`), rebinding in Settings persists the preferred trigger to SQLite, restarts the portal session (subscribing to `ShortcutsChanged`), and displays an inline note that already-bound shortcuts on GNOME Wayland may need to be changed in **GNOME Settings → Keyboard** (while X11 rebinds live via `tauri-plugin-global-shortcut`).
