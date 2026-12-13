import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ClipboardList } from "lucide-react";
import { ClipItem } from "@/components/ClipItem";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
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
}

export function ClipPanel({ isActive, resetSignal }: ClipPanelProps) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [historyLimit, setHistoryLimit] = useState<number>(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copiedClipId, setCopiedClipId] = useState<number | null>(null);
  const [capturePaused, setCapturePausedState] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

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
    };
  }, [refreshClips]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [resetSignal]);

  useEffect(() => {
    if (clips.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= clips.length) {
      setSelectedIndex(clips.length - 1);
    }
  }, [clips.length, selectedIndex]);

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
      if (clips.length === 0) return;

      const currentClip = clips[selectedIndex];

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, clips.length - 1));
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
    clips,
    selectedIndex,
    handleCopy,
    handleTogglePin,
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
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
        <button
          type="button"
          onClick={() => void handleTogglePause()}
          aria-pressed={capturePaused}
          title={
            capturePaused
              ? "Resume clipboard capture"
              : "Pause clipboard capture"
          }
          className="inline-flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-0.5 text-xs text-[#8e93a4] transition-colors hover:bg-white/[0.05] hover:text-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]"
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
          className="mx-4 mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 flex-col gap-2.5 p-4" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="skeleton-pulse rounded-xl border border-white/[0.06] bg-[#151720]/70 p-3"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-md bg-white/[0.08]" />
                  <div className="h-4 w-12 rounded-md bg-white/[0.08]" />
                </div>
                <div className="h-3 w-10 rounded bg-white/[0.06]" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-11/12 rounded bg-white/[0.07]" />
                <div className="h-3.5 w-3/4 rounded bg-white/[0.05]" />
              </div>
            </div>
          ))}
        </div>
      ) : clips.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="relative mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#8b5cf6]/30 bg-[#151720]/90 text-[#a78bfa] shadow-[0_0_28px_rgba(139,92,246,0.22)]">
            <ClipboardList className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-[#f3f4f6]">
            No clips captured yet
          </p>
          <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-[#8e93a4]">
            Copy text, a link, code, or an image anywhere on your desktop and it
            will appear here automatically.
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
              {clips.map((clip, index) => (
                <ClipItem
                  key={clip.id}
                  clip={clip}
                  isSelected={index === selectedIndex}
                  copiedFeedback={copiedClipId === clip.id}
                  onSelect={() => setSelectedIndex(index)}
                  onCopy={handleCopy}
                  onTogglePin={handleTogglePin}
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
