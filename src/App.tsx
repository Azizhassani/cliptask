import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  MotionConfig,
  motion,
  useAnimationControls,
  useReducedMotion,
} from "framer-motion";
import { ClipPanel } from "@/components/ClipPanel";
import { ResizeHandles } from "@/components/ResizeHandles";
import { SettingsPanel } from "@/components/SettingsPanel";
import { TodoPanel } from "@/components/TodoPanel";
import {
  CloseIcon,
  DrawerTabIcon,
  LedgerTabIcon,
  SearchLoupeIcon,
  SettingsDialIcon,
} from "@/components/icons/DeskIcons";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  endWindowInteraction,
  getHotkeyStatus,
  getSettings,
  hideWindow,
  onHotkeyChanged,
  onThemeChanged,
  onWindowShown,
  setBlurSuppressed,
  startWindowDrag,
  type HotkeyStatus,
} from "@/lib/api";
import { applyTheme } from "@/lib/theme";
import { cn, isEditableTarget } from "@/lib/utils";

type ActiveTab = "clips" | "todos" | "settings";
type MainTab = "clips" | "todos";
const MAIN_TABS: MainTab[] = ["clips", "todos"];

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("clips");
  const [lastMainTab, setLastMainTab] = useState<MainTab>("clips");
  const [showSeq, setShowSeq] = useState(0);
  const [hotkeyStatus, setHotkeyStatus] = useState<HotkeyStatus | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [clipMatchCount, setClipMatchCount] = useState(0);
  const [todoMatchCount, setTodoMatchCount] = useState(0);

  const dismissingRef = useRef(false);
  const windowDraggingRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const clipsTabRef = useRef<HTMLButtonElement>(null);
  const todosTabRef = useRef<HTMLButtonElement>(null);

  const panelControls = useAnimationControls();
  const prefersReducedMotion = useReducedMotion();

  const searchInputId = useId();
  const clipsTabId = useId();
  const todosTabId = useId();
  const settingsTabId = useId();
  const clipsPanelId = useId();
  const todosPanelId = useId();
  const settingsPanelId = useId();

  const selectTab = useCallback(
    (tab: ActiveTab) => {
      if (tab === "clips" || tab === "todos") {
        setLastMainTab(tab);
      }
      setActiveTab(tab);
    },
    [],
  );

  const playShowAnimation = useCallback(() => {
    dismissingRef.current = false;
    if (prefersReducedMotion) {
      panelControls.set({ opacity: 1, y: 0, scale: 1 });
      return;
    }
    panelControls.set({ opacity: 0, y: -6, scale: 0.99 });
    void panelControls.start({
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
    });
  }, [panelControls, prefersReducedMotion]);

  const dismissPanel = useCallback(async () => {
    if (dismissingRef.current) return;
    dismissingRef.current = true;
    try {
      if (!prefersReducedMotion) {
        await panelControls.start({
          opacity: 0,
          y: 5,
          scale: 0.99,
          transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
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
          selectTab("clips");
          return;
        }
        if (e.key === "2") {
          e.preventDefault();
          selectTab("todos");
          return;
        }
        if (e.key === "3") {
          e.preventDefault();
          selectTab("settings");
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
  }, [activeTab, dismissPanel, selectTab]);

  useEffect(() => {
    function isPopupControl(el: EventTarget | null): boolean {
      if (!(el instanceof HTMLElement)) return false;
      return (
        el.tagName === "SELECT" ||
        (el.tagName === "INPUT" && (el as HTMLInputElement).type === "date")
      );
    }

    function handleFocusIn(e: FocusEvent) {
      if (isPopupControl(e.target)) {
        void setBlurSuppressed(true).catch(() => {});
      }
    }

    function handleFocusOut(e: FocusEvent) {
      if (isPopupControl(e.target) && !isPopupControl(e.relatedTarget)) {
        void setBlurSuppressed(false).catch(() => {});
      }
    }

    function handleWindowDragEnd() {
      if (!windowDraggingRef.current) return;
      windowDraggingRef.current = false;
      void endWindowInteraction().catch(() => {});
    }

    window.addEventListener("focusin", handleFocusIn);
    window.addEventListener("focusout", handleFocusOut);
    window.addEventListener("pointerup", handleWindowDragEnd);
    window.addEventListener("pointercancel", handleWindowDragEnd);
    return () => {
      window.removeEventListener("focusin", handleFocusIn);
      window.removeEventListener("focusout", handleFocusOut);
      window.removeEventListener("pointerup", handleWindowDragEnd);
      window.removeEventListener("pointercancel", handleWindowDragEnd);
    };
  }, []);

  function handleHeaderPointerDown(e: React.PointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, select, textarea, a, [role="tab"], [role="button"]',
      )
    ) {
      return;
    }
    windowDraggingRef.current = true;
    void startWindowDrag().catch(() => {
      windowDraggingRef.current = false;
    });
  }

  function handleSegmentKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const currentMain: MainTab =
        activeTab === "todos" ? "todos" : "clips";
      const idx = MAIN_TABS.indexOf(currentMain);
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const next =
        MAIN_TABS[(idx + delta + MAIN_TABS.length) % MAIN_TABS.length];
      selectTab(next);
      if (next === "clips") clipsTabRef.current?.focus();
      else todosTabRef.current?.focus();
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
  const activeSegmentIndex =
    activeTab === "todos" || (activeTab === "settings" && lastMainTab === "todos")
      ? 1
      : 0;

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={300}>
        <motion.main
          animate={panelControls}
          className="desk-panel relative flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden rounded-[16px] text-[var(--text-primary)]"
        >
          <ResizeHandles />
          {/* Fixed top window chrome — only surface using backdrop-blur */}
          <header
            onPointerDown={handleHeaderPointerDown}
            className="border-b border-[var(--border-subtle)] bg-[var(--bg-header)] px-4 pt-3.5 pb-3 backdrop-blur-md"
          >
            {/* Row 1: Spacious serif wordmark + quiet utility buttons */}
            <div className="flex items-center justify-between gap-3">
              <h1 className="font-serif select-none text-[1.5rem] font-bold leading-[1.05] tracking-[-0.028em] text-[var(--text-primary)]">
                ClipTask
              </h1>

              <div className="flex items-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      id={settingsTabId}
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Settings"
                      aria-pressed={activeTab === "settings"}
                      aria-controls={settingsPanelId}
                      onClick={() =>
                        selectTab(
                          activeTab === "settings" ? lastMainTab : "settings",
                        )
                      }
                      className={cn(
                        "rounded-full",
                        activeTab === "settings" &&
                          "bg-[var(--accent-soft)] text-[var(--accent-bright)]",
                      )}
                    >
                      <SettingsDialIcon className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {activeTab === "settings"
                      ? `Back to ${lastMainTab === "clips" ? "Clips" : "Todos"}`
                      : "Settings (Ctrl+3)"}
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Hide to tray"
                      onClick={() => void dismissPanel()}
                      className="rounded-full"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Hide (Esc)</TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Row 2: iOS-style pill segmented control */}
            <div
              role="tablist"
              aria-label="ClipTask sections"
              onKeyDown={handleSegmentKeyDown}
              className="relative mt-2.5 grid grid-cols-2 rounded-full bg-[var(--bg-inset)] p-[3px] shadow-[inset_0_1px_2px_light-dark(rgba(32,26,21,0.1),rgba(6,4,3,0.45))]"
            >
              <span
                aria-hidden="true"
                data-index={activeSegmentIndex}
                className={cn(
                  "segment-thumb pointer-events-none absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)]",
                  activeTab === "settings" ? "opacity-0" : "opacity-100",
                )}
              />

              <button
                ref={clipsTabRef}
                id={clipsTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === "clips"}
                aria-controls={clipsPanelId}
                tabIndex={activeTab === "clips" || activeTab === "settings" ? 0 : -1}
                onClick={() => selectTab("clips")}
                className={cn(
                  "relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[0.84375rem] font-medium leading-none tracking-[-0.004em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                  activeTab === "clips"
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                <DrawerTabIcon
                  className={cn(
                    "h-3.5 w-3.5",
                    activeTab === "clips" && "text-[var(--accent-bright)]",
                  )}
                />
                <span>Clips</span>
                {hasSearch && (
                  <span className="tabular-nums text-[0.75rem] text-[var(--text-muted)]">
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
                onClick={() => selectTab("todos")}
                className={cn(
                  "relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[0.84375rem] font-medium leading-none tracking-[-0.004em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                  activeTab === "todos"
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                <LedgerTabIcon
                  className={cn(
                    "h-3.5 w-3.5",
                    activeTab === "todos" && "text-[var(--accent-bright)]",
                  )}
                />
                <span>Todos</span>
                {hasSearch && (
                  <span className="tabular-nums text-[0.75rem] text-[var(--text-muted)]">
                    {todoMatchCount}
                  </span>
                )}
              </button>
            </div>
          </header>

          {activeTab !== "settings" && (
            <search className="bg-[var(--bg-canvas)] px-4 pt-2.5 pb-1">
              <div className="relative flex items-center">
                <SearchLoupeIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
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
                  placeholder="Search clips & ledger… (/)"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-8.5 w-full rounded-[10px] bg-[var(--bg-inset)] pr-8 pl-8.5 text-[0.84375rem] leading-[1.4] text-[var(--text-primary)] shadow-[inset_0_1px_2px_light-dark(rgba(32,26,21,0.08),rgba(6,4,3,0.4))] placeholder:text-[var(--text-muted)]/70 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 cursor-pointer rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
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
              "min-h-0 min-w-0 flex-1 flex-col",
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
              "min-h-0 min-w-0 flex-1 flex-col",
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
              "min-h-0 min-w-0 flex-1 flex-col",
              activeTab === "settings" ? "flex" : "hidden",
            )}
          >
            <SettingsPanel />
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[var(--border-subtle)] bg-[var(--bg-footer)] py-1.5 pr-8 pl-4 text-[0.6875rem] tracking-[0.01em] text-[var(--text-muted)]/75">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              {activeTab === "settings" ? (
                <span>
                  <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                    Ctrl+1/2/3
                  </kbd>{" "}
                  switch tabs
                </span>
              ) : activeTab === "clips" ? (
                <>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      ↑↓
                    </kbd>{" "}
                    move
                  </span>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      Enter
                    </kbd>{" "}
                    copy
                  </span>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      P
                    </kbd>{" "}
                    pin
                  </span>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      T
                    </kbd>{" "}
                    todo
                  </span>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      /
                    </kbd>{" "}
                    find
                  </span>
                </>
              ) : (
                <>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      Enter
                    </kbd>{" "}
                    done
                  </span>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      E
                    </kbd>{" "}
                    edit
                  </span>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      N
                    </kbd>{" "}
                    new
                  </span>
                  <span>
                    <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
                      Alt+↑↓
                    </kbd>{" "}
                    order
                  </span>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {hotkeyStatus?.active && hotkeyStatus.shortcut && (
                <span className="font-mono hidden text-[0.65625rem] tracking-[0.02em] text-[var(--accent-bright)]/85 sm:inline">
                  {hotkeyStatus.shortcut}
                </span>
              )}
              <span>
                <kbd className="font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-group)] px-1 py-0.5 text-[0.65625rem] tracking-[0.02em] text-[var(--text-muted)]">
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
