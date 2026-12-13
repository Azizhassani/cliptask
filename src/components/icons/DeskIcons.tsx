import type { SVGProps } from "react";

interface IconProps extends SVGProps<SVGSVGElement> {
  className?: string;
}

const BASE: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.25,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

/* ---------- Clip Type Icons ---------- */

/** Ruled index slip lines */
export function TextSlipIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <rect x="2.5" y="2" width="11" height="12" rx="1.5" />
      <path d="M5 5.5h6M5 8h6M5 10.5h3.75" />
    </svg>
  );
}

/** Interlocking brass folio link */
export function LinkFolioIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M6.75 9.25a3 3 0 0 0 4.24 0l1.76-1.76a3 3 0 0 0-4.24-4.24l-.88.88" />
      <path d="M9.25 6.75a3 3 0 0 0-4.24 0L3.25 8.51a3 3 0 0 0 4.24 4.24l.88-.88" />
    </svg>
  );
}

/** Mitered angle brackets + slash */
export function CodeBracketIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M5.25 4.75 2 8l3.25 3.25" />
      <path d="M10.75 4.75 14 8l-3.25 3.25" />
      <path d="m9 3.5-2 9" />
    </svg>
  );
}

/** Corner-cropped photographic plate */
export function ImagePlateIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <rect x="2" y="2.75" width="12" height="10.5" rx="1.5" />
      <circle cx="5.5" cy="6" r="1" />
      <path d="m3.5 11.75 3.25-3.25 2.25 2.25 1.75-1.75 2.25 2.75" />
    </svg>
  );
}

/* ---------- Action Icons ---------- */

/** Brass push-tack; filled toggles solid head when pinned */
export function PinIcon({
  className,
  filled = false,
  ...props
}: IconProps & { filled?: boolean }) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path
        d="M5.5 2.5h5l-.75 3.75 2 2v1.25H4.25V8.25l2-2L5.5 2.5Z"
        fill={filled ? "currentColor" : "none"}
      />
      <path d="M8 9.5v4.25" />
    </svg>
  );
}

/** Index slip -> ruled ledger transfer */
export function ClipToTodoIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M2.5 4h7.5M2.5 7.5h5.5M2.5 11h4" />
      <path d="M11.5 7.5v5M9 10h5" />
    </svg>
  );
}

/** Fine open stationery bin */
export function TrashIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M3 4.25h10" />
      <path d="M6 4.25V2.75h4v1.5" />
      <path d="m4.25 4.25.65 8.5a1 1 0 0 0 1 .95h4.2a1 1 0 0 0 1-.95l.65-8.5" />
      <path d="M6.75 6.75v4.25M9.25 6.75v4.25" />
    </svg>
  );
}

/** Fountain pen nib for inline todo edit */
export function EditNibIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="m10.75 2.5 2.75 2.75-7 7L3 13l.75-3.5 7-7Z" />
      <path d="m9.25 4 2.75 2.75" />
    </svg>
  );
}

/** Hairline check confirmation */
export function CheckTickIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="m3.25 8.5 3.25 3.25 6.25-7.25" />
    </svg>
  );
}

export function PlusIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M8 3.25v9.5M3.25 8h9.5" />
    </svg>
  );
}

export function CloseIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

/** Fine 2x3 margin grip dots */
export function GripDotsIcon({ className, ...props }: IconProps) {
  return (
    <svg
      {...BASE}
      fill="currentColor"
      stroke="none"
      className={className}
      {...props}
    >
      <circle cx="5.75" cy="4" r="0.9" />
      <circle cx="10.25" cy="4" r="0.9" />
      <circle cx="5.75" cy="8" r="0.9" />
      <circle cx="10.25" cy="8" r="0.9" />
      <circle cx="5.75" cy="12" r="0.9" />
      <circle cx="10.25" cy="12" r="0.9" />
    </svg>
  );
}

/* ---------- Navigation & Desk Utility Icons ---------- */

/** Index card drawer tab */
export function DrawerTabIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M3 5.25h10v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8Z" />
      <path d="M4.5 3h7" />
      <path d="M6 8.5h4" />
    </svg>
  );
}

/** Ruled ledger page tab */
export function LedgerTabIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <rect x="2.75" y="2.25" width="10.5" height="11.5" rx="1.25" />
      <path d="M5.5 2.25v11.5" />
      <path d="M7.5 5.75h3.5M7.5 8.5h3.5M7.5 11.25h2.25" />
    </svg>
  );
}

/** Precision brass dial / sliders for Settings */
export function SettingsDialIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M2.5 5h4.5M10 5h3.5" />
      <circle cx="8.5" cy="5" r="1.5" />
      <path d="M2.5 11h2.5M8 11h5.5" />
      <circle cx="6.5" cy="11" r="1.5" />
    </svg>
  );
}

/** Search loupe */
export function SearchLoupeIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3.25 3.25" />
    </svg>
  );
}

export function ChevronDownIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export function ChevronRightIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="m6 4 4 4-4 4" />
    </svg>
  );
}

export function FlagIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M3.5 2.5v11" />
      <path d="M3.5 3h8.25l-1.5 2.75 1.5 2.75H3.5" />
    </svg>
  );
}

export function CalendarIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.25" />
      <path d="M2.5 6.75h11M5.5 2.25v2.25M10.5 2.25v2.25" />
    </svg>
  );
}

export function AlertWaxIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <circle cx="8" cy="8" r="5.75" />
      <path d="M8 5v3.75" />
      <circle cx="8" cy="11.25" r="0.45" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function RepeatIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M11.5 3.5 13 5l-1.5 1.5" />
      <path d="M3 8V6.75A1.75 1.75 0 0 1 4.75 5H13" />
      <path d="M4.5 12.5 3 11l1.5-1.5" />
      <path d="M13 8v1.25A1.75 1.75 0 0 1 11.25 11H3" />
    </svg>
  );
}

export function TagIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M2.5 3.25v4.5l5.5 5.5 5.25-5.25-5.5-5.5h-4.5a.75.75 0 0 0-.75.75Z" />
      <circle cx="5.5" cy="6.25" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SubtasksIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="m2.5 4.75 1.25 1.25 2-2" />
      <path d="M7.5 5h6" />
      <path d="m2.5 10.75 1.25 1.25 2-2" />
      <path d="M7.5 11h6" />
    </svg>
  );
}

/* ---------- Settings Icons ---------- */

export function PaletteIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M8 2.25a5.75 5.75 0 1 0 0 11.5c.8 0 1.25-.45 1.25-1.1 0-.4-.18-.72-.3-.95-.14-.25.05-.65.45-.65h1.15a3.2 3.2 0 0 0 3.2-3.2A5.6 5.6 0 0 0 8 2.25Z" />
      <circle cx="5.25" cy="7.5" r="0.65" fill="currentColor" stroke="none" />
      <circle cx="7.25" cy="5" r="0.65" fill="currentColor" stroke="none" />
      <circle cx="10.25" cy="5.75" r="0.65" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ShieldIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M8 2 3 4v3.75c0 3.1 2.1 5.45 5 6.25 2.9-.8 5-3.15 5-6.25V4L8 2Z" />
    </svg>
  );
}

export function HistoryIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M2.75 5.25V2.75h2.5" />
      <path d="M3.1 6A5.5 5.5 0 1 1 2.6 9.5" />
      <path d="M8 5v3.25l2.25 1.25" />
    </svg>
  );
}

export function KeyboardIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <rect x="2" y="4" width="12" height="8" rx="1.25" />
      <path d="M4.5 6.75h.5M7 6.75h.5M9.5 6.75h.5M11.5 6.75h.5M5 9.5h6" />
    </svg>
  );
}

export function PowerIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M8 2.25V7.5" />
      <path d="M5 4.1a5.25 5.25 0 1 0 6 0" />
    </svg>
  );
}

export function BellIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M4.25 7a3.75 3.75 0 0 1 7.5 0c0 3 1.25 4.25 1.25 4.25H3S4.25 10 4.25 7Z" />
      <path d="M6.75 12.75a1.25 1.25 0 0 0 2.5 0" />
    </svg>
  );
}

export function InfoIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <circle cx="8" cy="8" r="5.75" />
      <path d="M8 7.5v3.75" />
      <circle cx="8" cy="5.25" r="0.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ResetIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M3 4.75V2.25h2.5" />
      <path d="M3.25 5.5a5.25 5.25 0 1 1-.5 4.25" />
    </svg>
  );
}

export function SunIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <circle cx="8" cy="8" r="2.5" />
      <path d="M8 2v1.25M8 12.75V14M2 8h1.25M12.75 8H14M3.75 3.75l.9.9M11.35 11.35l.9.9M12.25 3.75l-.9.9M4.65 11.35l-.9.9" />
    </svg>
  );
}

export function MoonIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <path d="M12.5 9.75A4.75 4.75 0 0 1 6.25 3.5a5.25 5.25 0 1 0 6.25 6.25Z" />
    </svg>
  );
}

export function MonitorIcon({ className, ...props }: IconProps) {
  return (
    <svg {...BASE} className={className} {...props}>
      <rect x="2" y="2.75" width="12" height="8.25" rx="1.25" />
      <path d="M5.5 13.5h5M8 11v2.5" />
    </svg>
  );
}
