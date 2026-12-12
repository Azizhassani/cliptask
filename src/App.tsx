import { useEffect, useId, useState } from "react";
import { CheckSquare, Clipboard, X } from "lucide-react";
import { ClipPanel } from "@/components/ClipPanel";
import { TodoPanel } from "@/components/TodoPanel";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { hideWindow } from "@/lib/api";
import { cn } from "@/lib/utils";

type ActiveTab = "clips" | "todos";

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("clips");
  const clipsTabId = useId();
  const todosTabId = useId();
  const clipsPanelId = useId();
  const todosPanelId = useId();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing) {
        void hideWindow();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <TooltipProvider delayDuration={300}>
      <main className="flex h-screen flex-col overflow-hidden border border-white/10 bg-[#0d0e12] text-[#f3f4f6]">
        <header
          data-tauri-drag-region
          className="flex items-center justify-between border-b border-white/[0.08] bg-[#151720]/80 px-4 py-3 backdrop-blur-md"
        >
          <div
            data-tauri-drag-region
            className="flex select-none items-center gap-2.5"
          >
            <div
              data-tauri-drag-region
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8b5cf6]/20 text-[#a78bfa] ring-1 ring-[#8b5cf6]/35"
            >
              <Clipboard className="h-4 w-4 pointer-events-none" />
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
              className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0a0b0f] p-0.5"
            >
              <button
                id={clipsTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === "clips"}
                aria-controls={clipsPanelId}
                onClick={() => setActiveTab("clips")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]",
                  activeTab === "clips"
                    ? "bg-[#8b5cf6]/20 text-[#a78bfa]"
                    : "text-[#8e93a4] hover:text-[#f3f4f6]",
                )}
              >
                <Clipboard className="h-3.5 w-3.5" />
                Clips
              </button>

              <button
                id={todosTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === "todos"}
                aria-controls={todosPanelId}
                onClick={() => setActiveTab("todos")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]",
                  activeTab === "todos"
                    ? "bg-[#8b5cf6]/20 text-[#a78bfa]"
                    : "text-[#8e93a4] hover:text-[#f3f4f6]",
                )}
              >
                <CheckSquare className="h-3.5 w-3.5" />
                Todos
              </button>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Hide to tray"
                  onClick={() => void hideWindow()}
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
          <ClipPanel />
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
          <TodoPanel />
        </div>
      </main>
    </TooltipProvider>
  );
}

export default App;
