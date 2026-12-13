import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import Fuse from "fuse.js";
import { ClipboardList, Search } from "lucide-react";
import { ClipItem } from "@/components/ClipItem";
import { Badge } from "@/components/ui/badge";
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

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2">
        <button
          type="button"
          onClick={() => void handleTogglePause()}
          aria-pressed={capturePaused}
          title={
            capturePaused
              ? "Resume clipboard capture"
              : "Pause clipboard capture"
          }
          className="inline-flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-0.5 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span
            className={cn(
              "inline-block h-2 w-2 rounded-full",
              capturePaused
                ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]"
                : "bg-emerald-400/90 shadow-[0_0_8px_rgba(52,211,153,0.65)]",
            )}
          />
          <span>
            {capturePaused ? "Capture paused" : "Watching clipboard"}
          </span>
        </button>
        <div className="flex items-center gap-1.5">
          {pinnedCount > 0 && (
            <Badge variant="default">{pinnedCount} pinned</Badge>
          )}
          <Badge variant="secondary">
            {unpinnedCount}/{historyLimit}
          </Badge>
        </div>
      </div>

      {error && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 flex-col gap-2.5 p-4" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="skeleton-pulse rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-md bg-[var(--bg-subtle)]" />
                  <div className="h-4 w-12 rounded-md bg-[var(--bg-subtle)]" />
                </div>
                <div className="h-3 w-10 rounded bg-[var(--bg-subtle)]" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-11/12 rounded bg-[var(--bg-subtle)]" />
                <div className="h-3.5 w-3/4 rounded bg-[var(--bg-subtle)]" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleClips.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="relative mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-card)] text-[var(--accent-bright)] shadow-[0_0_28px_rgba(139,92,246,0.18)]">
            {trimmedQuery ? (
              <Search className="h-5 w-5" />
            ) : (
              <ClipboardList className="h-5 w-5" />
            )}
          </div>
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {trimmedQuery ? "No matching clips" : "No clips captured yet"}
          </p>
          <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-[var(--text-muted)]">
            {trimmedQuery
              ? `Nothing in your clipboard history matched "${trimmedQuery}".`
              : "Copy text, a link, code, or an image anywhere on your desktop and it will appear here automatically."}
          </p>
        </div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <div
            role="listbox"
            aria-label="Clipboard history"
            className="flex flex-col gap-2.5 p-4"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {visibleClips.map((clip, index) => (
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
              ))}
            </AnimatePresence>
          </div>
        </ScrollArea>
      )}
    </section>
  );
}
