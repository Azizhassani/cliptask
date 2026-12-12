# ClipTask — Local Clipboard & Todo Manager for Kali Linux

Implementation plan for an AI coding agent. Target: lightweight, native-feeling, tray-resident desktop app combining a clipboard history manager and a todo manager.

## 1. Goals & Non-Goals

**Goals**

- Single lightweight binary/process, tray-resident, low idle CPU/RAM
- Clipboard history (configurable size, default 20), pinning, search, type-aware previews
- Todo list with tags, priority, due dates, subtasks
- Global hotkey to summon a combined panel; tray icon with quick menu
- Elegant, modern UI (glassmorphism/dark theme), keyboard-first
- Works reliably on Kali Linux (X11 primary target; note Wayland caveats below)
- Local-only data, no network dependency for core features

**Non-goals (v1)**

- Cloud sync / multi-device sync
- Mobile companion app
- Rich text / WYSIWYG editing in todos (Markdown is enough)

## 2. Tech Stack

- **Shell/runtime:** Tauri v2 (Rust backend + system WebView, WebKitGTK on Linux). Chosen over Electron for footprint: \~5-10MB binary vs Electron's bundled Chromium/Node, and far lower idle RAM.
- **Backend:** Rust
  - `arboard` or `x11-clipboard` crate for clipboard read access (prefer `arboard`: cross-backend, handles text + image formats)
  - `rusqlite` for local SQLite storage (single file, zero server)
  - `tauri-plugin-global-shortcut` for the hotkey
  - `tauri-plugin-autostart` for launch-on-boot
  - A background thread polling the clipboard every \~400-600ms, with content-hash dedup so identical copies don't spam history
- **Frontend:** React + TypeScript + Tailwind CSS + shadcn/ui components for the polished UI; Framer Motion for the small transitions that make a panel feel "impressive" (fade/slide on open, hover states, smooth list reordering)
- **State/data flow:** Tauri commands (`invoke`) for all backend calls; Tauri events (`listen`) to push new clipboard entries to the frontend live instead of polling from the UI side
- **Packaging:** `tauri-bundler` → `.deb` and `AppImage` (both fit Kali/Debian-based systems)

## 3. Architecture

```
┌─────────────────────────────┐
│         Frontend (WebView)   │
│  React + Tailwind + shadcn   │
│  - Clip panel  - Todo panel  │
│  - Settings    - Search bar  │
└───────────▲─────────────────┘
            │ invoke / listen (Tauri IPC)
┌───────────┴─────────────────┐
│          Rust backend         │
│  - Clipboard watcher thread   │
│  - SQLite data layer          │
│  - Tray icon + menu           │
│  - Global shortcut handler    │
│  - Exclusion-list checker     │
└───────────────────────────────┘
            │
      ~/.local/share/cliptask/data.db  (XDG-compliant path)
```

The window itself is borderless/frameless, summoned by the hotkey or tray click, and auto-hides on blur — this is what makes it feel like a quick-access tool rather than a regular app window.

## 4. Data Model (SQLite)

```sql
CREATE TABLE clips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK(content_type IN ('text','link','code','image')),
  preview TEXT,              -- truncated preview or base64 thumbnail for images
  pinned INTEGER DEFAULT 0,
  source_app TEXT,           -- window class that copied it, if resolvable
  created_at INTEGER NOT NULL
);

CREATE TABLE todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  notes TEXT,
  tag TEXT,
  priority INTEGER DEFAULT 2,     -- 1=low 2=med 3=high
  due_at INTEGER,
  completed INTEGER DEFAULT 0,
  recurring TEXT,                 -- null | 'daily' | 'weekly' | 'monthly'
  sort_order INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE subtasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  todo_id INTEGER REFERENCES todos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  completed INTEGER DEFAULT 0,
  sort_order INTEGER
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
-- keys: history_limit, excluded_apps (JSON array), theme, hotkey, launch_on_boot
```

## 5. Feature Spec — MVP vs Stretch

**MVP (build first)**

- Clipboard polling + dedup + rolling history capped at `history_limit`
- Clip list UI: text preview, copy-back-to-clipboard on click, delete, pin
- Todo CRUD: add/edit/complete/delete, due date, priority
- Tray icon with Show/Quit menu
- Global hotkey opens the panel
- SQLite persistence, settings page for history size + hotkey
- `.deb` / AppImage packaging

**Stretch (after MVP works end-to-end)**

- Image clip previews (thumbnail render)
- Fuzzy search across clips and todos (`fuse.js` client-side is enough for local data of this size)
- "Convert clip to todo" action
- Subtasks/checklist, recurring todos
- Exclusion list UI (toggle apps/window classes to ignore for clipboard capture)
- Theme switcher (dark/light/system)
- Desktop notifications for due todos (`tauri-plugin-notification`)
- Drag-to-reorder todos

## 6. Project Structure

```
cliptask/
├── AGENTS.md                 # steady-state instructions for the coding agent
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/
│       ├── main.rs
│       ├── clipboard.rs      # watcher thread + dedup logic
│       ├── db.rs             # rusqlite setup + queries
│       ├── tray.rs           # tray icon + menu wiring
│       └── commands.rs       # #[tauri::command] functions exposed to frontend
├── src/                       # React frontend
│   ├── main.tsx
│   ├── App.tsx
│   ├── components/
│   │   ├── ClipPanel.tsx
│   │   ├── ClipItem.tsx
│   │   ├── TodoPanel.tsx
│   │   ├── TodoItem.tsx
│   │   └── SettingsPanel.tsx
│   ├── lib/api.ts             # thin wrapper around invoke() calls
│   └── styles/
├── package.json
└── README.md
```

## 7. Build Phases (hand this sequence to the agent)

Follow the usual steady-state loop per phase: plan → review → implement → manual verify on Kali → commit.

**Phase 0 — Scaffold**

- `cargo create-tauri-app` with the React-TS template
- Set up Tailwind + shadcn/ui
- Confirm `tauri dev` opens a window on Kali (verifies WebKitGTK deps are present: `webkit2gtk`, `libayatana-appindicator3` for tray support — install via apt if missing)

**Phase 1 — Clipboard core**

- Implement `clipboard.rs` watcher thread using `arboard`, polling + hashing to detect changes
- Write new entries to SQLite via `db.rs`, enforce `history_limit`, skip if pinned when trimming
- Emit a Tauri event on new clip so the frontend list updates live
- Build `ClipPanel`/`ClipItem`: click-to-copy-back, delete, pin toggle

**Phase 2 — Todo core**

- `commands.rs`: `add_todo`, `update_todo`, `delete_todo`, `list_todos`, `toggle_complete`
- `TodoPanel`/`TodoItem`: add bar, priority/due-date fields, complete checkbox

**Phase 3 — Shell: tray + hotkey + window behavior**

- Tray icon with Show/Hide + Quit menu (`tray.rs`)
- Global shortcut registers/unregisters cleanly, toggles window visibility
- Frameless window, auto-hide on blur, centered near cursor or fixed corner (pick one, keep it simple)

**Phase 4 — UI polish pass**

- Apply the chosen visual direction consistently (see Section 9)
- Framer Motion for panel open/close and list transitions
- Empty states, loading states, keyboard navigation (arrow keys + Enter to act on list items)

**Phase 5 — Settings & privacy**

- Settings panel: history limit, hotkey rebind, launch-on-boot toggle, exclusion list editor
- Exclusion check: before storing a clip, read the active window's class (via `xdotool getactivewindow getwindowclassname` shelled out, or `x11rb` crate) and skip if it matches an excluded app

**Phase 6 — Stretch features**

- Pick from Section 5's stretch list based on remaining time/interest

**Phase 7 — Packaging & verification**

- `tauri build` → produce `.deb` and AppImage
- Install the `.deb` on the actual Kali machine, verify: tray icon appears, autostart entry works, hotkey works post-reboot, data persists across restarts

## 8. Security & Privacy Notes

- Clipboard content can include passwords/secrets. The exclusion list (Phase 5) is the main mitigation — ship it early if possible, not as an afterthought.
- Consider a simple heuristic fallback even before the exclusion list exists: skip storing clips that look like they came from a known password manager process name (`keepassxc`, `bitwarden`, `1password`), checked via process/window class.
- Store the DB at `~/.local/share/cliptask/data.db` (XDG Base Directory spec) with user-only file permissions (0600).
- No telemetry, no network calls — keep it fully offline by default.

## 9. Visual Direction ("impressive and elegant")

- Dark-first theme: deep charcoal/near-black background, a single accent color (e.g., violet or teal) used sparingly for active states and the pinned-clip indicator
- Frosted-glass panel: `backdrop-blur` + semi-transparent background so it feels layered over the desktop, not a flat window
- Generous spacing, rounded-xl corners, soft shadows — avoid default browser-looking buttons/inputs; use shadcn's styled primitives throughout
- Subtle motion only: 150-200ms ease transitions on open/close and item add/remove; nothing bouncy or attention-grabbing
- Type-specific icons for clip entries (link, code brackets, image, plain text) so the list is scannable at a glance

## 10. Testing Checklist (manual, matches your real-device-testing preference)

- [ ] Copy text, link, and an image — all three appear correctly typed in the panel
- [ ] History trims correctly at the configured limit, pinned items survive trimming
- [ ] Hotkey opens/closes panel reliably, including after the app has been idle for a while
- [ ] Tray icon context menu works; Quit actually exits the background process (check `ps`)
- [ ] Todo CRUD, due dates, and completion persist across app restart
- [ ] Exclusion list actually prevents capture from a listed app (test with a real password manager if available)
- [ ] `.deb` install + autostart survives a full reboot
- [ ] Idle RAM/CPU usage checked via `htop` — should stay in the tens of MB, not hundreds

## 11. Wayland Note

Kali defaults to X11 on most installs, which this plan assumes (simplifies clipboard watching and active-window detection). If the agent later needs Wayland support, clipboard access and active-window detection require different APIs (`wl-clipboard`, portal-based window info) — treat that as a separate follow-up phase, not part of v1.
