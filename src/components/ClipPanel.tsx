import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import Fuse from "fuse.js";
import { ClipItem } from "@/components/ClipItem";
import {
  DrawerTabIcon,
  SearchLoupeIcon,
} from "@/components/icons/DeskIcons";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  convertClipToTodo,
  copyClip,
  deleteClip,
  getCapturePaused,
  getHistoryLimit,
  listClips,
  onCapturePaused,
  onClipsChanged,
  onNewClip,
  setCapturePaused,
  togglePinClip,
  type Clip,
} from "@/lib/api";
import { cn, isEditableTarget } from "@/lib/utils";

interface ClipPanelProps {
  isActive: boolean;
  resetSignal: number;
  searchQuery: string;
  onMatchCountChange?: (count: number) => void;
}

export function ClipPanel({
  isActive,
  resetSignal,
  searchQuery,
  onMatchCountChange,
}: ClipPanelProps) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [historyLimit, setHistoryLimit] = useState<number>(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copiedClipId, setCopiedClipId] = useState<number | null>(null);
  const [convertedClipId, setConvertedClipId] = useState<number | null>(null);
  const [capturePaused, setCapturePausedState] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const convertTimerRef = useRef<number | null>(null);

  const refreshClips = useCallback(async () => {
    try {
      const [items, limit] = await Promise.all([
        listClips(),
        getHistoryLimit(),
      ]);
      setClips(items);
      setHistoryLimit(limit);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshClips();
    void getCapturePaused()
      .then(setCapturePausedState)
      .catch(() => {});

    let unlistenNew: (() => void) | undefined;
    let unlistenChanged: (() => void) | undefined;
    let unlistenPaused: (() => void) | undefined;
    let active = true;

    void onNewClip(() => {
      if (active) {
        void refreshClips();
      }
    }).then((fn) => {
      if (active) unlistenNew = fn;
      else fn();
    });

    void onClipsChanged(() => {
      if (active) {
        void refreshClips();
      }
    }).then((fn) => {
      if (active) unlistenChanged = fn;
      else fn();
    });

    void onCapturePaused((paused) => {
      if (active) {
        setCapturePausedState(paused);
      }
    }).then((fn) => {
      if (active) unlistenPaused = fn;
      else fn();
    });

    return () => {
      active = false;
      if (unlistenNew) unlistenNew();
      if (unlistenChanged) unlistenChanged();
      if (unlistenPaused) unlistenPaused();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (convertTimerRef.current !== null) {
        window.clearTimeout(convertTimerRef.current);
      }
    };
  }, [refreshClips]);

  const fuse = useMemo(
    () =>
      new Fuse(clips, {
        keys: [
          { name: "content", weight: 2 },
          { name: "preview", weight: 1.5 },
          { name: "content_type", weight: 0.7 },
          { name: "source_app", weight: 0.7 },
        ],
        threshold: 0.38,
        ignoreLocation: true,
      }),
    [clips],
  );

  const trimmedQuery = searchQuery.trim();
  const visibleClips = useMemo(() => {
    if (!trimmedQuery) return clips;
    return fuse.search(trimmedQuery).map((res) => res.item);
  }, [clips, fuse, trimmedQuery]);

  useEffect(() => {
    onMatchCountChange?.(visibleClips.length);
  }, [visibleClips.length, onMatchCountChange]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [resetSignal, trimmedQuery]);

  useEffect(() => {
    if (visibleClips.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= visibleClips.length) {
      setSelectedIndex(visibleClips.length - 1);
    }
  }, [visibleClips.length, selectedIndex]);

  const handleCopy = useCallback(async (id: number) => {
    try {
      await copyClip(id);
      setCopiedClipId(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedClipId(null);
      }, 1200);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handleTogglePin = useCallback(
    async (id: number) => {
      try {
        await togglePinClip(id);
        await refreshClips();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [refreshClips],
  );

  const handleConvertToTodo = useCallback(async (id: number) => {
    try {
      await convertClipToTodo(id);
      setConvertedClipId(id);
      if (convertTimerRef.current !== null) {
        window.clearTimeout(convertTimerRef.current);
      }
      convertTimerRef.current = window.setTimeout(() => {
        setConvertedClipId(null);
      }, 1400);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handleDelete = useCallback(async (id: number) => {
    try {
      await deleteClip(id);
      setClips((prev) => prev.filter((c) => c.id !== id));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    if (!isActive) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (visibleClips.length === 0) return;

      const currentClip = visibleClips[selectedIndex];

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, visibleClips.length - 1));
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter" && currentClip) {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === "BUTTON") return;
        e.preventDefault();
        void handleCopy(currentClip.id);
      } else if ((e.key === "p" || e.key === "P") && currentClip) {
        e.preventDefault();
        void handleTogglePin(currentClip.id);
      } else if ((e.key === "t" || e.key === "T") && currentClip) {
        e.preventDefault();
        void handleConvertToTodo(currentClip.id);
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        currentClip
      ) {
        e.preventDefault();
        void handleDelete(currentClip.id);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isActive,
    visibleClips,
    selectedIndex,
    handleCopy,
    handleTogglePin,
    handleConvertToTodo,
    handleDelete,
  ]);

  async function handleTogglePause() {
    try {
      const next = await setCapturePaused(!capturePaused);
      setCapturePausedState(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const pinnedCount = clips.filter((c) => c.pinned).length;
  const unpinnedCount = clips.length - pinnedCount;
  const splitGroups = !trimmedQuery && pinnedCount > 0 && unpinnedCount > 0;

  const indexedClips = useMemo(
    () => visibleClips.map((clip, index) => ({ clip, index })),
    [visibleClips],
  );
  const pinnedGroup = splitGroups
    ? indexedClips.filter((entry) => entry.clip.pinned)
    : [];
  const recentGroup = splitGroups
    ? indexedClips.filter((entry) => !entry.clip.pinned)
    : indexedClips;

  function renderClipEntry({ clip, index }: { clip: Clip; index: number }) {
    return (
      <ClipItem
        key={clip.id}
        clip={clip}
        isSelected={index === selectedIndex}
        copiedFeedback={copiedClipId === clip.id}
        convertedFeedback={convertedClipId === clip.id}
        onSelect={() => setSelectedIndex(index)}
        onCopy={handleCopy}
        onTogglePin={handleTogglePin}
        onConvertToTodo={handleConvertToTodo}
        onDelete={handleDelete}
      />
    );
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]">
      {/* Quiet inline capture status — no boxed bar or pills */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 pt-2 pb-1 text-[0.78125rem] leading-[1.35] tracking-[0.005em] text-[var(--text-muted)]">
        <button
          type="button"
          onClick={() => void handleTogglePause()}
          aria-pressed={capturePaused}
          title={
            capturePaused
              ? "Resume clipboard capture"
              : "Pause clipboard capture"
          }
          className="inline-flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span
            aria-hidden="true"
            className={cn(
              "inline-block h-1.5 w-1.5 rounded-full",
              capturePaused ? "bg-[var(--accent)]" : "bg-[var(--sage)]",
            )}
          />
          <span>
            {capturePaused ? "Capture paused" : "Watching clipboard"}
          </span>
        </button>

        <span className="tabular-nums text-[0.78125rem] text-[var(--text-muted)]/85">
          {pinnedCount > 0 ? `${pinnedCount} pinned · ` : ""}
          {unpinnedCount}/{historyLimit}
        </span>
      </div>

      {error && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 mt-1.5 rounded-lg border border-[var(--wax-border)] bg-[var(--wax-soft)] px-3 py-1.5 text-[0.8125rem] text-[var(--wax)]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="px-4 pt-2 pb-5" aria-busy="true">
          <div className="group-card skeleton-slip divide-y divide-[var(--row-divider)]">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="space-y-2 p-3">
                <div className="h-3.5 w-11/12 rounded bg-[var(--bg-subtle)]" />
                <div className="h-3.5 w-3/4 rounded bg-[var(--bg-subtle)]" />
                <div className="flex justify-between pt-0.5">
                  <div className="h-3 w-16 rounded bg-[var(--bg-subtle)]" />
                  <div className="h-3 w-10 rounded bg-[var(--bg-subtle)]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : visibleClips.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="group-card mb-3.5 inline-flex h-12 w-12 items-center justify-center text-[var(--accent-bright)]">
            {trimmedQuery ? (
              <SearchLoupeIcon className="h-5 w-5" />
            ) : (
              <DrawerTabIcon className="h-5 w-5" />
            )}
          </div>
          <p className="font-serif text-[1.0625rem] font-semibold leading-[1.25] tracking-[-0.014em] text-[var(--text-primary)]">
            {trimmedQuery ? "No matching clips" : "Your clip tray is clear"}
          </p>
          <p className="mt-1 max-w-[270px] text-[0.78125rem] leading-[1.42] tracking-[0.004em] text-[var(--text-muted)]">
            {trimmedQuery
              ? `Nothing in your clipboard history matched "${trimmedQuery}".`
              : "Copy text, a link, code, or an image anywhere on your desktop to file it here."}
          </p>
        </div>
      ) : (
        <ScrollArea className="min-h-0 min-w-0 flex-1">
          <div
            role="listbox"
            aria-label="Clipboard history"
            className="flex min-w-0 flex-col gap-3.5 px-4 pt-2 pb-5"
          >
            {splitGroups && (
              <div className="min-w-0">
                <p
                  role="presentation"
                  className="px-1.5 pb-1.5 text-[0.6875rem] font-semibold tracking-[0.09em] text-[var(--accent-bright)]/85 uppercase"
                >
                  Pinned
                </p>
                <div className="group-card">
                  <AnimatePresence initial={false}>
                    {pinnedGroup.map(renderClipEntry)}
                  </AnimatePresence>
                </div>
              </div>
            )}

            <div className="min-w-0">
              {splitGroups && (
                <p
                  role="presentation"
                  className="px-1.5 pb-1.5 text-[0.6875rem] font-semibold tracking-[0.09em] text-[var(--text-muted)]/85 uppercase"
                >
                  Recent
                </p>
              )}
              <div className="group-card">
                <AnimatePresence initial={false}>
                  {recentGroup.map(renderClipEntry)}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </ScrollArea>
      )}
    </section>
  );
}
