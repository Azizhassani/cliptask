import { useEffect, useRef, type ComponentType } from "react";
import { motion } from "framer-motion";
import {
  CheckTickIcon,
  ClipToTodoIcon,
  CodeBracketIcon,
  ImagePlateIcon,
  LinkFolioIcon,
  PinIcon,
  TextSlipIcon,
  TrashIcon,
} from "@/components/icons/DeskIcons";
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
  convertedFeedback?: boolean;
  onSelect: () => void;
  onCopy: (id: number) => Promise<void>;
  onTogglePin: (id: number) => Promise<void>;
  onConvertToTodo: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

const TYPE_META: Record<
  ClipType,
  {
    label: string;
    Icon: ComponentType<{ className?: string }>;
    iconClass: string;
  }
> = {
  text: {
    label: "Text",
    Icon: TextSlipIcon,
    iconClass: "text-[var(--text-muted)]",
  },
  link: {
    label: "Link",
    Icon: LinkFolioIcon,
    iconClass: "text-[var(--accent-bright)]",
  },
  code: {
    label: "Code",
    Icon: CodeBracketIcon,
    iconClass: "text-[var(--sage)]",
  },
  image: {
    label: "Image",
    Icon: ImagePlateIcon,
    iconClass: "text-[var(--accent)]",
  },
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
  convertedFeedback = false,
  onSelect,
  onCopy,
  onTogglePin,
  onConvertToTodo,
  onDelete,
}: ClipItemProps) {
  const itemRef = useRef<HTMLDivElement>(null);
  const { label, Icon, iconClass } =
    TYPE_META[clip.content_type] ?? TYPE_META.text;
  const displayPreview = clip.preview ?? clip.content;

  useEffect(() => {
    if (isSelected) {
      itemRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [isSelected]);

  return (
    <motion.div
      ref={itemRef}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      role="option"
      aria-selected={isSelected}
      data-selected={isSelected}
      onMouseEnter={onSelect}
      className="group-row group relative min-w-0 max-w-full"
    >
      <button
        type="button"
        onClick={() => {
          onSelect();
          void onCopy(clip.id);
        }}
        className="block w-full min-w-0 cursor-pointer overflow-hidden rounded-[11px] px-3 pt-2.5 pb-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-inset"
      >
        {/* Content first — clear primary hierarchy */}
        <div className="min-w-0">
          {clip.content_type === "image" ? (
            <div className="overflow-hidden rounded-[8px] bg-[var(--bg-inset)] p-1.5">
              <img
                src={displayPreview}
                alt="Copied image preview"
                className="max-h-48 w-full max-w-full rounded object-contain"
                loading="lazy"
              />
            </div>
          ) : clip.content_type === "code" ? (
            <pre className="font-mono max-h-24 max-w-full overflow-x-hidden overflow-y-hidden rounded-[8px] bg-[var(--bg-inset)] px-2.5 py-2 text-[0.84375rem] leading-[1.48] tracking-[-0.01em] text-[var(--text-primary)] whitespace-pre-wrap [overflow-wrap:anywhere]">
              {displayPreview}
            </pre>
          ) : clip.content_type === "link" ? (
            <p className="line-clamp-2 break-all [overflow-wrap:anywhere] text-[0.96875rem] font-normal leading-[1.4] tracking-[-0.006em] text-[var(--accent-bright)] underline decoration-[var(--border-accent)] underline-offset-2">
              {displayPreview}
            </p>
          ) : (
            <p className="line-clamp-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-[0.96875rem] font-normal leading-[1.42] tracking-[-0.008em] text-[var(--text-primary)]">
              {displayPreview}
            </p>
          )}
        </div>

        {/* Quiet unboxed metadata line beneath content */}
        <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2 pr-[5.25rem] text-[0.78125rem] leading-[1.35] tracking-[0.005em] text-[var(--text-muted)]">
          <div className="flex min-w-0 items-center gap-1.5">
            <Icon className={cn("h-[13px] w-[13px] shrink-0", iconClass)} />
            <span className="shrink-0 font-medium">{label}</span>
            {clip.source_app && (
              <span className="truncate text-[var(--text-muted)]/85">
                · {clip.source_app}
              </span>
            )}
            {clip.pinned && (
              <PinIcon
                filled
                className="h-3 w-3 shrink-0 text-[var(--accent-bright)]"
              />
            )}
          </div>

          <span className="tabular-nums shrink-0 text-[0.75rem] text-[var(--text-muted)]/85">
            {convertedFeedback ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--sage)]">
                <CheckTickIcon className="h-3 w-3" />
                To todo
              </span>
            ) : copiedFeedback ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-bright)]">
                <CheckTickIcon className="h-3 w-3" />
                Copied
              </span>
            ) : (
              formatRelativeTime(clip.created_at)
            )}
          </span>
        </div>
      </button>

      {/* Quiet right-aligned action strip in the metadata row */}
      <div
        className={cn(
          "absolute right-2 bottom-1.5 flex items-center gap-0.5 transition-opacity duration-150",
          isSelected || clip.pinned
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Convert to todo"
              onClick={(e) => {
                e.stopPropagation();
                void onConvertToTodo(clip.id);
              }}
              className="h-6 w-6"
            >
              <ClipToTodoIcon className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Convert to todo (T)</TooltipContent>
        </Tooltip>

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
                "h-6 w-6",
                clip.pinned && "text-[var(--accent-bright)]",
              )}
            >
              <PinIcon
                filled={clip.pinned}
                data-pinned={clip.pinned}
                className="pin-tack-icon h-3.5 w-3.5"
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
              className="h-6 w-6"
            >
              <TrashIcon className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete clip (Del)</TooltipContent>
        </Tooltip>
      </div>
    </motion.div>
  );
}
