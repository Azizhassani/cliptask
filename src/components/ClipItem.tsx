import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Code2,
  FileText,
  Image as ImageIcon,
  Link2,
  Pin,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Clip, ClipType } from "@/lib/api";
import { cn } from "@/lib/utils";

interface ClipItemProps {
  clip: Clip;
  isSelected: boolean;
  copiedFeedback?: boolean;
  onSelect: () => void;
  onCopy: (id: number) => Promise<void>;
  onTogglePin: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

const TYPE_META: Record<
  ClipType,
  { label: string; Icon: typeof FileText }
> = {
  text: { label: "Text", Icon: FileText },
  link: { label: "Link", Icon: Link2 },
  code: { label: "Code", Icon: Code2 },
  image: { label: "Image", Icon: ImageIcon },
};

function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function ClipItem({
  clip,
  isSelected,
  copiedFeedback = false,
  onSelect,
  onCopy,
  onTogglePin,
  onDelete,
}: ClipItemProps) {
  const itemRef = useRef<HTMLDivElement>(null);
  const { label, Icon } = TYPE_META[clip.content_type] ?? TYPE_META.text;
  const displayPreview = clip.preview ?? clip.content;

  useEffect(() => {
    if (isSelected) {
      itemRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [isSelected]);

  return (
    <motion.div
      ref={itemRef}
      layout="position"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.17, ease: [0.16, 1, 0.3, 1] }}
      role="option"
      aria-selected={isSelected}
      onMouseEnter={onSelect}
      className={cn(
        "glass-card group relative overflow-hidden rounded-xl border transition-colors duration-150",
        isSelected
          ? "border-[#8b5cf6]/60 bg-[#1c1f2b]/95 ring-1 ring-[#8b5cf6]/45"
          : clip.pinned
            ? "border-[#8b5cf6]/40 shadow-[0_0_0_1px_rgba(139,92,246,0.12)]"
            : "border-white/[0.08]",
      )}
    >
      {(isSelected || clip.pinned) && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-y-2 left-0 w-0.5 rounded-r-full",
            isSelected ? "bg-[#a78bfa]" : "bg-[#8b5cf6]/70",
          )}
        />
      )}

      <button
        type="button"
        onClick={() => {
          onSelect();
          void onCopy(clip.id);
        }}
        className="w-full cursor-pointer rounded-xl p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]"
      >
        <div className="mb-2 flex items-center justify-between gap-2 pr-16">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-md",
                clip.pinned || isSelected
                  ? "bg-[#8b5cf6]/20 text-[#a78bfa]"
                  : "bg-white/[0.05] text-[#8e93a4]",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <Badge variant={clip.pinned ? "default" : "secondary"}>
              {label}
            </Badge>
            {clip.source_app && (
              <span className="truncate text-[11px] text-[#8e93a4]">
                {clip.source_app}
              </span>
            )}
          </div>
          <span className="shrink-0 text-[11px] text-[#8e93a4]">
            {copiedFeedback ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#a78bfa]">
                <Check className="h-3 w-3" />
                Copied
              </span>
            ) : (
              formatRelativeTime(clip.created_at)
            )}
          </span>
        </div>

        {clip.content_type === "image" ? (
          <div className="overflow-hidden rounded-lg border border-white/[0.06] bg-[#0a0b0f] p-1.5">
            <img
              src={displayPreview}
              alt="Copied image preview"
              className="max-h-36 w-full rounded object-contain"
              loading="lazy"
            />
          </div>
        ) : clip.content_type === "code" ? (
          <pre className="max-h-24 overflow-hidden rounded-lg border border-white/[0.06] bg-[#0a0b0f] px-2.5 py-2 font-mono text-xs leading-relaxed text-[#e5e7eb] whitespace-pre-wrap break-words">
            {displayPreview}
          </pre>
        ) : clip.content_type === "link" ? (
          <p className="line-clamp-2 break-all text-[13px] leading-snug text-[#a78bfa]">
            {displayPreview}
          </p>
        ) : (
          <p className="line-clamp-3 whitespace-pre-wrap break-words text-[13px] leading-snug text-[#f3f4f6]">
            {displayPreview}
          </p>
        )}
      </button>

      <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={clip.pinned ? "Unpin clip" : "Pin clip"}
              onClick={(e) => {
                e.stopPropagation();
                void onTogglePin(clip.id);
              }}
              className={cn(
                clip.pinned
                  ? "text-[#a78bfa] hover:text-[#c4b5fd]"
                  : "opacity-70 group-hover:opacity-100",
              )}
            >
              <Pin
                className={cn("h-3.5 w-3.5", clip.pinned && "fill-current")}
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {clip.pinned ? "Unpin clip (P)" : "Pin clip (P)"}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="destructiveGhost"
              size="icon"
              aria-label="Delete clip"
              onClick={(e) => {
                e.stopPropagation();
                void onDelete(clip.id);
              }}
              className="opacity-70 group-hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete clip (Del)</TooltipContent>
        </Tooltip>
      </div>
    </motion.div>
  );
}
