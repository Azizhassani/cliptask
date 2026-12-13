import { useEffect, useRef, type PointerEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { beginWindowInteraction, endWindowInteraction } from "@/lib/api";

type ResizeDirection = Parameters<
  ReturnType<typeof getCurrentWindow>["startResizeDragging"]
>[0];

export function ResizeHandles() {
  const draggingRef = useRef(false);

  useEffect(() => {
    function handlePointerEnd() {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      void endWindowInteraction().catch(() => {});
    }

    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, []);

  function startResize(
    direction: ResizeDirection,
    e: PointerEvent<HTMLDivElement>,
  ) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    void (async () => {
      try {
        await beginWindowInteraction();
        await getCurrentWindow().startResizeDragging(direction);
      } catch {
        draggingRef.current = false;
        void endWindowInteraction().catch(() => {});
      }
    })();
  }

  return (
    <>
      {/* Edge hit zones */}
      <div
        aria-hidden="true"
        onPointerDown={(e) => startResize("North", e)}
        className="fixed top-0 right-2.5 left-2.5 z-40 h-[4px] cursor-ns-resize"
      />
      <div
        aria-hidden="true"
        onPointerDown={(e) => startResize("South", e)}
        className="fixed right-4 bottom-0 left-2.5 z-40 h-[5px] cursor-ns-resize"
      />
      <div
        aria-hidden="true"
        onPointerDown={(e) => startResize("West", e)}
        className="fixed top-2.5 bottom-2.5 left-0 z-40 w-[5px] cursor-ew-resize"
      />
      <div
        aria-hidden="true"
        onPointerDown={(e) => startResize("East", e)}
        className="fixed top-2.5 right-0 bottom-4 z-40 w-[5px] cursor-ew-resize"
      />

      {/* Corner hit zones */}
      <div
        aria-hidden="true"
        onPointerDown={(e) => startResize("NorthWest", e)}
        className="fixed top-0 left-0 z-50 h-2.5 w-2.5 cursor-nwse-resize"
      />
      <div
        aria-hidden="true"
        onPointerDown={(e) => startResize("NorthEast", e)}
        className="fixed top-0 right-0 z-50 h-2.5 w-2.5 cursor-nesw-resize"
      />
      <div
        aria-hidden="true"
        onPointerDown={(e) => startResize("SouthWest", e)}
        className="fixed bottom-0 left-0 z-50 h-2.5 w-2.5 cursor-nesw-resize"
      />

      {/* Bottom-right corner hit zone + subtle warm diagonal grip cue */}
      <div
        aria-hidden="true"
        title="Drag edge or corner to resize"
        onPointerDown={(e) => startResize("SouthEast", e)}
        className="group fixed right-0 bottom-0 z-50 flex h-4 w-4 cursor-nwse-resize items-end justify-end p-1"
      >
        <svg
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          className="h-2.5 w-2.5 text-[var(--text-muted)]/50 transition-colors duration-150 group-hover:text-[var(--accent-bright)]"
        >
          <path d="M10.5 4.5 4.5 10.5" />
          <path d="M10.5 8 8 10.5" />
        </svg>
      </div>
    </>
  );
}
