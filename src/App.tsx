import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  MotionConfig,
  motion,
  useAnimationControls,
  useReducedMotion,
} from "framer-motion";
import { CheckSquare, Clipboard, Settings, X } from "lucide-react";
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
  hideWindow,
  onHotkeyChanged,
  onWindowShown,
  type HotkeyStatus,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type ActiveTab = "clips" | "todos" | "settings";
const TAB_ORDER: ActiveTab[] = ["clips", "todos", "settings"];

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("clips");
  const [showSeq, setShowSeq] = useState(0);
  const [hotkeyStatus, setHotkeyStatus] = useState<HotkeyStatus | null>(null);

  const dismissingRef = useRef(false);
  const clipsTabRef = useRef<HTMLButtonElement>(null);
  const todosTabRef = useRef<HTMLButtonElement>(null);
  const settingsTabRef = useRef<HTMLButtonElement>(null);

  const panelControls = useAnimationControls();
  const prefersReducedMotion = useReducedMotion();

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
    void getHotkeyStatus()
      .then(setHotkeyStatus)
      .catch(() => {});

    let unlisten: (() => void) | undefined;
    let unlistenHotkey: (() => void) | undefined;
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
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    void onHotkeyChanged((status) => {
      if (active) {
        setHotkeyStatus(status);
      }
    }).then((fn) => {
      if (active) {
        unlistenHotkey = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      if (unlisten) unlisten();
      if (unlistenHotkey) unlistenHotkey();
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
      }

      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        void dismissPanel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dismissPanel]);

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const idx = TAB_ORDER.indexOf(activeTab);
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const next = TAB_ORDER[(idx + delta + TAB_ORDER.length) % TAB_ORDER.length];
      setActiveTab(next);
      if (next === "clips") {
        clipsTabRef.current?.focus();
      } else if (next === "todos") {
        todosTabRef.current?.focus();
      } else {
        settingsTabRef.current?.focus();
      }
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={300}>
        <motion.main
          animate={panelControls}
          className="glass-panel flex h-screen flex-col overflow-hidden rounded-2xl border border-white/[0.11] text-[#f3f4f6]"
        >
          <header
            data-tauri-drag-region
            className="flex items-center justify-between border-b border-white/[0.08] bg-[#151720]/75 px-4 py-3 backdrop-blur-md"
          >
            <div
              data-tauri-drag-region
              className="flex select-none items-center gap-2.5"
            >
              <div
                data-tauri-drag-region
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8b5cf6]/20 text-[#a78bfa] ring-1 ring-[#8b5cf6]/35"
              >
                <Clipboard className="pointer-events-none h-4 w-4" />
              </div>
              <div data-tauri-drag-region>
                <h1
                  data-tauri-drag-region
                  className="text-sm font-semibold tracking-tight text-[#f3f4f6]"
                >
                  ClipTask
                </h1>
                <p data-tauri-drag-region className="text-[11px] text-[#8e93a4]">
                  Clipboard &amp; tasks
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div
                role="tablist"
                aria-label="ClipTask sections"
                onKeyDown={handleTabKeyDown}
                className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0a0b0f]/90 p-0.5"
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
                    "relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]",
                    activeTab === "clips"
                      ? "text-[#c4b5fd]"
                      : "text-[#8e93a4] hover:text-[#f3f4f6]",
                  )}
                >
                  {activeTab === "clips" && (
                    <motion.span
                      layoutId="active-tab-pill"
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="absolute inset-0 rounded-md bg-[#8b5cf6]/25 ring-1 ring-[#8b5cf6]/40"
                    />
                  )}
                  <Clipboard className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">Clips</span>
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
                    "relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]",
                    activeTab === "todos"
                      ? "text-[#c4b5fd]"
                      : "text-[#8e93a4] hover:text-[#f3f4f6]",
                  )}
                >
                  {activeTab === "todos" && (
                    <motion.span
                      layoutId="active-tab-pill"
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="absolute inset-0 rounded-md bg-[#8b5cf6]/25 ring-1 ring-[#8b5cf6]/40"
                    />
                  )}
                  <CheckSquare className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">Todos</span>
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
                        "relative inline-flex cursor-pointer items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]",
                        activeTab === "settings"
                          ? "text-[#c4b5fd]"
                          : "text-[#8e93a4] hover:text-[#f3f4f6]",
                      )}
                    >
                      {activeTab === "settings" && (
                        <motion.span
                          layoutId="active-tab-pill"
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          className="absolute inset-0 rounded-md bg-[#8b5cf6]/25 ring-1 ring-[#8b5cf6]/40"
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
            <ClipPanel isActive={activeTab === "clips"} resetSignal={showSeq} />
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
            <TodoPanel isActive={activeTab === "todos"} resetSignal={showSeq} />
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

          <footer className="flex items-center justify-between border-t border-white/[0.06] bg-[#0a0b0f]/75 px-4 py-1.5 text-[11px] text-[#8e93a4]">
            <div className="flex items-center gap-2.5">
              {activeTab === "settings" ? (
                <span>
                  <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                    Ctrl+1/2/3
                  </kbd>{" "}
                  switch tabs
                </span>
              ) : (
                <>
                  <span>
                    <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                      ↑↓
                    </kbd>{" "}
                    move
                  </span>
                  {activeTab === "clips" ? (
                    <>
                      <span>
                        <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                          Enter
                        </kbd>{" "}
                        copy
                      </span>
                      <span>
                        <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                          P
                        </kbd>{" "}
                        pin
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                          Enter
                        </kbd>{" "}
                        done
                      </span>
                      <span>
                        <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                          E
                        </kbd>{" "}
                        edit
                      </span>
                      <span>
                        <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                          N
                        </kbd>{" "}
                        new
                      </span>
                    </>
                  )}
                  <span>
                    <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
                      Del
                    </kbd>{" "}
                    remove
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {hotkeyStatus?.active && hotkeyStatus.shortcut && (
                <span className="hidden rounded border border-[#8b5cf6]/30 bg-[#8b5cf6]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#a78bfa] sm:inline">
                  {hotkeyStatus.shortcut}
                </span>
              )}
              <span>
                <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]">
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
