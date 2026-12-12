import { Clipboard } from "lucide-react";
import { ClipPanel } from "@/components/ClipPanel";
import { Badge } from "@/components/ui/badge";
import { TooltipProvider } from "@/components/ui/tooltip";

export function App() {
  return (
    <TooltipProvider delayDuration={300}>
      <main className="flex h-screen flex-col bg-[#0d0e12] text-[#f3f4f6]">
        <header className="flex items-center justify-between border-b border-white/[0.08] bg-[#151720]/80 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8b5cf6]/20 text-[#a78bfa] ring-1 ring-[#8b5cf6]/35">
              <Clipboard className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-[#f3f4f6]">
                ClipTask
              </h1>
              <p className="text-[11px] text-[#8e93a4]">Local clipboard hub</p>
            </div>
          </div>

          <Badge variant="default">Clipboard</Badge>
        </header>

        <ClipPanel />
      </main>
    </TooltipProvider>
  );
}

export default App;
