# Changelog

All notable deviations from `PLAN.md` and phase-by-phase notes are documented here.

## Phase 0+1 — Scaffold + Clipboard Core

- **Combined Phase 0 and Phase 1:** Implemented the Tauri v2 + React/TS + Tailwind + shadcn/ui scaffold and the clipboard watcher/persistence/UI core together in one milestone.
- **Minimal tray icon ahead of Phase 3:** Added `src-tauri/src/tray.rs` with a tray icon and `Show / Hide ClipTask` + `Quit` menu in Phase 0+1 so manual verification can confirm tray icon rendering early. Global shortcut registration, frameless window styling, and auto-hide on blur remain in Phase 3.
- **Wayland clipboard support:** Enabled `arboard`'s `wayland-data-control` feature alongside X11 support in `src-tauri/Cargo.toml` because the target machine runs a Wayland session (`XDG_SESSION_TYPE=wayland` with XWayland `DISPLAY=:0`).
- **Compact dev build profile:** Set `crate-type = ["rlib"]` (desktop-only) and `[profile.dev] debug = 0` in `src-tauri/Cargo.toml` to keep `src-tauri/target` compact on disk.
