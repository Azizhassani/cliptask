# ClipTask

Lightweight, local-only, tray-resident clipboard history and todo manager built with **Tauri v2** (Rust), **React**, **TypeScript**, and **Tailwind CSS** for Kali Linux.

## Features

- **Clipboard history:** Polls clipboard changes (text, links, code snippets, and PNG images with thumbnails), deduplicates repeated copies, caps unpinned items at a configurable limit (default `20`), and preserves pinned entries.
- **Todo manager:** Priorities (`Low` / `Med` / `High`), due dates, repeating intervals (`daily` / `weekly` / `monthly`), tags, notes, expandable checklist subtasks, and drag-and-drop / keyboard reordering.
- **Fuzzy search & quick actions:** Client-side fuzzy search (`fuse.js`) across clips and todos (including subtasks) plus one-click / `T`-key **Convert clip to todo**.
- **Tray & global hotkey:** Frameless centered quick-access panel with tray menu (`Show / Hide ClipTask`, `Quit`), `Esc` / blur auto-hide, and global hotkey toggle (`Ctrl+Shift+V` by default via XDG `GlobalShortcuts` portal on Wayland or `tauri-plugin-global-shortcut` on X11).
- **Privacy & system integration:** Pure-Rust `x11rb` active-window class exclusion list, Wayland `x-kde-passwordManagerHint` (`secret`) auto-skip, one-click **Pause capture** toggle, **Dark / Light / System** themes, **Launch on boot** (`--autostart` starts quietly in the tray), and due-todo desktop notifications.

## Development

### Prerequisites (Debian / Kali Linux)

- Rust (`cargo` / `rustc`) and Node.js (`v22+`)
- System libraries: `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `libgtk-3-dev`, `librsvg2-dev`, `libssl-dev`

### Run in dev mode & test

```bash
npm install
npm run tauri dev
```

Run automated checks:

```bash
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

## Packaging (`.deb` and `AppImage`)

```bash
npm run tauri build
```

On Kali Rolling (or behind a proxy/offline where `appimagetool` cannot fetch its runtime directly), pass `NO_STRIP=true` and a pre-downloaded `runtime-x86_64` outside `src-tauri/target/release/bundle/`:

```bash
curl -fSL -o /tmp/appimage-runtime-x86_64 https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64
NO_STRIP=true LDAI_RUNTIME_FILE=/tmp/appimage-runtime-x86_64 npm run tauri build
```

Artifacts are generated under:

- `src-tauri/target/release/bundle/deb/*.deb`
- `src-tauri/target/release/bundle/appimage/*.AppImage`

Install the `.deb` on Kali / Debian:

```bash
sudo apt install ./src-tauri/target/release/bundle/deb/ClipTask_0.1.0_amd64.deb
```

## Keyboard Shortcuts

| Context | Shortcut | Action |
| --- | --- | --- |
| Global | `Ctrl+Shift+V` | Toggle ClipTask panel |
| Global (Panel) | `Ctrl+1` / `Ctrl+2` / `Ctrl+3` | Switch Clips / Todos / Settings |
| Global (Panel) | `/` or `Ctrl+F` | Focus fuzzy search |
| Global (Panel) | `Esc` | Clear search / cancel edit / hide panel |
| Clips | `↑` / `↓` or `j` / `k` | Move selection |
| Clips | `Enter` | Copy selected clip back to clipboard |
| Clips | `P` | Pin / unpin selected clip |
| Clips | `T` | Convert selected clip to a todo |
| Clips / Todos | `Del` / `Backspace` | Delete selected item |
| Todos | `Enter` / `Space` | Toggle completion |
| Todos | `E` / `N` | Edit selected todo / focus new todo input |
| Todos | `Alt+↑` / `Alt+↓` | Reorder active todo |

## Data & Privacy

- All data is stored locally in `~/.local/share/cliptask/data.db` (`$XDG_DATA_HOME/cliptask/data.db`) with `0600` file permissions (`0700` on `~/.local/share/cliptask/`).
- No network requests or telemetry are made at runtime.

## GNOME Wayland Notes

- **Clipboard & Password Hints:** Uses `arboard` (`wayland-data-control`) and checks `x-kde-passwordManagerHint` (`secret`) via `wl-clipboard-rs`. Native Wayland apps do not expose their window class to clients; use **Pause capture** in the Clips header or Settings when copying secrets from native Wayland windows.
- **Global Hotkey:** Uses `org.freedesktop.portal.GlobalShortcuts` via `ashpd` (one-time GNOME authorization prompt). On GNOME 49's portal v1, changing an already-authorized binding may require editing it in **GNOME Settings → Keyboard**.
