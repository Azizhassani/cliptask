import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  MotionConfig,
  motion,
  useAnimationControls,
  useReducedMotion,
} from "framer-motion";
import { CheckSquare, Clipboard, Search, Settings, X } from "lucide-react";
import { ClipPanel } from "@/components/ClipPanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import { TodoPanel } from "@/components/TodoPanel";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getHotkeyStatus,
  getSettings,
  hideWindow,
  onHotkeyChanged,
  onThemeChanged,
  onWindowShown,
  type HotkeyStatus,
} from "@/lib/api";
import { applyTheme } from "@/lib/theme";
import { cn, isEditableTarget } from "@/lib/utils";

type ActiveTab = "clips" | "todos" | "settings";
const TAB_ORDER: ActiveTab[] = ["clips", "todos", "settings"];

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("clips");
  const [showSeq, setShowSeq] = useState(0);
  const [hotkeyStatus, setHotkeyStatus] = useState<HotkeyStatus | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [clipMatchCount, setClipMatchCount] = useState(0);
  const [todoMatchCount, setTodoMatchCount] = useState(0);

  const dismissingRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const clipsTabRef = useRef<HTMLButtonElement>(null);
  const todosTabRef = useRef<HTMLButtonElement>(null);
  const settingsTabRef = useRef<HTMLButtonElement>(null);

  const panelControls = useAnimationControls();
  const prefersReducedMotion = useReducedMotion();

  const searchInputId = useId();
  const clipsTabId = useId();
  const todosTabId = useId();
  const settingsTabId = useId();
  const clipsPanelId = useId();
  const todosPanelId = useId();
  const settingsPanelId = useId();

  const playShowAnimation = useCallback(() => {
    dismissingRef.current = false;
    if (prefersReducedMotion) {
      panelControls.set({ opacity: 1, y: 0, scale: 1 });
      return;
    }
    panelControls.set({ opacity: 0, y: -8, scale: 0.985 });
    void panelControls.start({
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: 0.17, ease: [0.16, 1, 0.3, 1] },
    });
  }, [panelControls, prefersReducedMotion]);

  const dismissPanel = useCallback(async () => {
    if (dismissingRef.current) return;
    dismissingRef.current = true;
    try {
      if (!prefersReducedMotion) {
        await panelControls.start({
          opacity: 0,
          y: 6,
          scale: 0.985,
          transition: { duration: 0.13, ease: "easeIn" },
        });
      }
      await hideWindow();
    } finally {
      dismissingRef.current = false;
      panelControls.set({ opacity: 1, y: 0, scale: 1 });
    }
  }, [panelControls, prefersReducedMotion]);

  useEffect(() => {
    playShowAnimation();
    void getSettings()
      .then((s) => applyTheme(s.theme))
      .catch(() => {});
    void getHotkeyStatus()
      .then(setHotkeyStatus)
      .catch(() => {});

    let unlistenShown: (() => void) | undefined;
    let unlistenHotkey: (() => void) | undefined;
    let unlistenTheme: (() => void) | undefined;
    let active = true;

    void onWindowShown(() => {
      if (!active) return;
      setShowSeq((seq) => seq + 1);
      playShowAnimation();
      void getHotkeyStatus()
        .then((status) => {
          if (active) setHotkeyStatus(status);
        })
        .catch(() => {});
    }).then((fn) => {
      if (active) unlistenShown = fn;
      else fn();
    });

    void onHotkeyChanged((status) => {
      if (active) setHotkeyStatus(status);
    }).then((fn) => {
      if (active) unlistenHotkey = fn;
      else fn();
    });

    void onThemeChanged((theme) => {
      if (active) applyTheme(theme);
    }).then((fn) => {
      if (active) unlistenTheme = fn;
      else fn();
    });

    return () => {
      active = false;
      if (unlistenShown) unlistenShown();
      if (unlistenHotkey) unlistenHotkey();
      if (unlistenTheme) unlistenTheme();
    };
  }, [playShowAnimation]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.isComposing) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        if (e.key === "1") {
          e.preventDefault();
          setActiveTab("clips");
          return;
        }
        if (e.key === "2") {
          e.preventDefault();
          setActiveTab("todos");
          return;
        }
        if (e.key === "3") {
          e.preventDefault();
          setActiveTab("settings");
          return;
        }
        if (e.key.toLowerCase() === "f" && activeTab !== "settings") {
          e.preventDefault();
          searchInputRef.current?.focus();
          return;
        }
      }

      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        activeTab !== "settings" &&
        !isEditableTarget(e.target)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        void dismissPanel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, dismissPanel]);

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const idx = TAB_ORDER.indexOf(activeTab);
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const next =
        TAB_ORDER[(idx + delta + TAB_ORDER.length) % TAB_ORDER.length];
      setActiveTab(next);
      if (next === "clips") clipsTabRef.current?.focus();
      else if (next === "todos") todosTabRef.current?.focus();
      else settingsTabRef.current?.focus();
    }
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      if (searchQuery) {
        setSearchQuery("");
      } else {
        e.currentTarget.blur();
      }
    }
  }

  const hasSearch = searchQuery.trim().length > 0;

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={300}>
        <motion.main
          animate={panelControls}
          className="glass-panel flex h-screen flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] text-[var(--text-primary)]"
        >
          <header
            data-tauri-drag-region
            className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-header)] px-4 py-3 backdrop-blur-md"
          >
            <div
              data-tauri-drag-region
              className="flex select-none items-center gap-2.5"
            >
              <div
                data-tauri-drag-region
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-bright)] ring-1 ring-[var(--border-accent)]"
              >
                <Clipboard className="pointer-events-none h-4 w-4" />
              </div>
              <div data-tauri-drag-region>
                <h1
                  data-tauri-drag-region
                  className="text-sm font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  ClipTask
                </h1>
                <p
                  data-tauri-drag-region
                  className="text-[11px] text-[var(--text-muted)]"
                >
                  Clipboard &amp; tasks
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div
                role="tablist"
                aria-label="ClipTask sections"
                onKeyDown={handleTabKeyDown}
                className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5"
              >
                <button
                  ref={clipsTabRef}
                  id={clipsTabId}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "clips"}
                  aria-controls={clipsPanelId}
                  tabIndex={activeTab === "clips" ? 0 : -1}
                  onClick={() => setActiveTab("clips")}
                  className={cn(
                    "relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                    activeTab === "clips"
                      ? "text-[var(--accent-bright)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {activeTab === "clips" && (
                    <motion.span
                      layoutId="active-tab-pill"
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="absolute inset-0 rounded-md bg-[var(--accent-soft)] ring-1 ring-[var(--border-accent)]"
                    />
                  )}
                  <Clipboard className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">Clips</span>
                  {hasSearch && (
                    <span className="relative z-10 rounded bg-[var(--bg-subtle)] px-1 text-[10px]">
                      {clipMatchCount}
                    </span>
                  )}
                </button>

                <button
                  ref={todosTabRef}
                  id={todosTabId}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "todos"}
                  aria-controls={todosPanelId}
                  tabIndex={activeTab === "todos" ? 0 : -1}
                  onClick={() => setActiveTab("todos")}
                  className={cn(
                    "relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                    activeTab === "todos"
                      ? "text-[var(--accent-bright)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {activeTab === "todos" && (
                    <motion.span
                      layoutId="active-tab-pill"
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="absolute inset-0 rounded-md bg-[var(--accent-soft)] ring-1 ring-[var(--border-accent)]"
                    />
                  )}
                  <CheckSquare className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">Todos</span>
                  {hasSearch && (
                    <span className="relative z-10 rounded bg-[var(--bg-subtle)] px-1 text-[10px]">
                      {todoMatchCount}
                    </span>
                  )}
                </button>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      ref={settingsTabRef}
                      id={settingsTabId}
                      type="button"
                      role="tab"
                      aria-label="Settings"
                      aria-selected={activeTab === "settings"}
                      aria-controls={settingsPanelId}
                      tabIndex={activeTab === "settings" ? 0 : -1}
                      onClick={() => setActiveTab("settings")}
                      className={cn(
                        "relative inline-flex cursor-pointer items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                        activeTab === "settings"
                          ? "text-[var(--accent-bright)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {activeTab === "settings" && (
                        <motion.span
                          layoutId="active-tab-pill"
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          className="absolute inset-0 rounded-md bg-[var(--accent-soft)] ring-1 ring-[var(--border-accent)]"
                        />
                      )}
                      <Settings className="relative z-10 h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Settings (Ctrl+3)</TooltipContent>
                </Tooltip>
              </div>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Hide to tray"
                    onClick={() => void dismissPanel()}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Hide (Esc)</TooltipContent>
              </Tooltip>
            </div>
          </header>

          {activeTab !== "settings" && (
            <search className="border-b border-[var(--border-subtle)] bg-[var(--bg-header)]/50 px-4 py-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <label htmlFor={searchInputId} className="sr-only">
                  Fuzzy search clips and todos
                </label>
                <input
                  ref={searchInputRef}
                  id={searchInputId}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Fuzzy search clips & tasks… (/)"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] pr-8 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/75 transition-colors focus-visible:border-[var(--border-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </search>
          )}

          <div
            id={clipsPanelId}
            role="tabpanel"
            aria-labelledby={clipsTabId}
            hidden={activeTab !== "clips"}
            className={cn(
              "min-h-0 flex-1 flex-col",
              activeTab === "clips" ? "flex" : "hidden",
            )}
          >
            <ClipPanel
              isActive={activeTab === "clips"}
              resetSignal={showSeq}
              searchQuery={searchQuery}
              onMatchCountChange={setClipMatchCount}
            />
          </div>

          <div
            id={todosPanelId}
            role="tabpanel"
            aria-labelledby={todosTabId}
            hidden={activeTab !== "todos"}
            className={cn(
              "min-h-0 flex-1 flex-col",
              activeTab === "todos" ? "flex" : "hidden",
            )}
          >
            <TodoPanel
              isActive={activeTab === "todos"}
              resetSignal={showSeq}
              searchQuery={searchQuery}
              onMatchCountChange={setTodoMatchCount}
            />
          </div>

          <div
            id={settingsPanelId}
            role="tabpanel"
            aria-labelledby={settingsTabId}
            hidden={activeTab !== "settings"}
            className={cn(
              "min-h-0 flex-1 flex-col",
              activeTab === "settings" ? "flex" : "hidden",
            )}
          >
            <SettingsPanel />
          </div>

          <footer className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-footer)] px-4 py-1.5 text-[11px] text-[var(--text-muted)]">
            <div className="flex items-center gap-2 overflow-hidden whitespace-nowrap">
              {activeTab === "settings" ? (
                <span>
                  <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                    Ctrl+1/2/3
                  </kbd>{" "}
                  switch tabs
                </span>
              ) : activeTab === "clips" ? (
                <>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      ↑↓
                    </kbd>{" "}
                    move
                  </span>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      Enter
                    </kbd>{" "}
                    copy
                  </span>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      P
                    </kbd>{" "}
                    pin
                  </span>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      T
                    </kbd>{" "}
                    todo
                  </span>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      /
                    </kbd>{" "}
                    find
                  </span>
                </>
              ) : (
                <>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      Enter
                    </kbd>{" "}
                    done
                  </span>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      E
                    </kbd>{" "}
                    edit
                  </span>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      N
                    </kbd>{" "}
                    new
                  </span>
                  <span>
                    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                      Alt+↑↓
                    </kbd>{" "}
                    order
                  </span>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {hotkeyStatus?.active && hotkeyStatus.shortcut && (
                <span className="hidden rounded border border-[var(--border-accent)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-bright)] sm:inline">
                  {hotkeyStatus.shortcut}
                </span>
              )}
              <span>
                <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                  Esc
                </kbd>{" "}
                hide
              </span>
            </div>
          </footer>
        </motion.main>
      </TooltipProvider>
    </MotionConfig>
  );
}

export default App;
