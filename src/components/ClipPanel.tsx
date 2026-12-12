import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Loader2 } from "lucide-react";
import { ClipItem } from "@/components/ClipItem";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  copyClip,
  deleteClip,
  getHistoryLimit,
  listClips,
  onNewClip,
  togglePinClip,
  type Clip,
} from "@/lib/api";

export function ClipPanel() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [historyLimit, setHistoryLimit] = useState<number>(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

    let unlisten: (() => void) | undefined;
    let active = true;

    void onNewClip(() => {
      if (active) {
        void refreshClips();
      }
    }).then((fn) => {
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [refreshClips]);

  async function handleCopy(id: number) {
    try {
      await copyClip(id);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleTogglePin(id: number) {
    try {
      await togglePinClip(id);
      await refreshClips();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteClip(id);
      setClips((prev) => prev.filter((c) => c.id !== id));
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
        <div className="flex items-center gap-2 text-xs text-[#8e93a4]">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400/90" />
          <span>Watching clipboard</span>
        </div>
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
        <div className="mx-4 mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-sm text-[#8e93a4]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#8b5cf6]" />
          Loading clipboard history…
        </div>
      ) : clips.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#151720] text-[#a78bfa]">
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
          <div className="flex flex-col gap-2.5 p-4">
            {clips.map((clip) => (
              <ClipItem
                key={clip.id}
                clip={clip}
                onCopy={handleCopy}
                onTogglePin={handleTogglePin}
                onDelete={handleDelete}
              />
            ))}
          </div>
        </ScrollArea>
      )}
    </section>
  );
}
