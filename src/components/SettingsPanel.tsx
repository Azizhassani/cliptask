import {
  useCallback,
  useEffect,
  useId,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  History,
  Info,
  Keyboard,
  Power,
  RotateCcw,
  Shield,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  getCapturePaused,
  getHotkeyStatus,
  getSettings,
  onCapturePaused,
  onHotkeyChanged,
  setCapturePaused,
  setExcludedApps,
  setHistoryLimit,
  setHotkey,
  setLaunchOnBoot,
  type HotkeyStatus,
} from "@/lib/api";

const DEFAULT_EXCLUDED_APPS = ["keepassxc", "bitwarden", "1password"];
const HISTORY_PRESETS = [20, 50, 100];

function keyEventToAccelerator(e: globalThis.KeyboardEvent): string | null {
  const modifierKeys = new Set([
    "Control",
    "Shift",
    "Alt",
    "Meta",
    "Super",
    "AltGraph",
    "CapsLock",
  ]);
  if (modifierKeys.has(e.key)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey) parts.push("CommandOrControl");
  if (e.shiftKey) parts.push("Shift");
  if (e.altKey) parts.push("Alt");
  if (e.metaKey) parts.push("Super");

  if (parts.length === 0) {
    return null;
  }

  let keyName = e.key;
  if (keyName === " ") keyName = "Space";
  else if (keyName.length === 1) keyName = keyName.toUpperCase();

  parts.push(keyName);
  return parts.join("+");
}

export function SettingsPanel() {
  const pauseId = useId();
  const limitId = useId();
  const hotkeyId = useId();
  const excludeId = useId();
  const autostartId = useId();

  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [capturePaused, setCapturePausedState] = useState(false);
  const [excludedApps, setExcludedAppsState] = useState<string[]>(
    DEFAULT_EXCLUDED_APPS,
  );
  const [newAppInput, setNewAppInput] = useState("");

  const [historyLimitInput, setHistoryLimitInput] = useState("20");
  const [savingLimit, setSavingLimit] = useState(false);

  const [hotkeyInput, setHotkeyInput] = useState("CommandOrControl+Shift+V");
  const [hotkeyStatus, setHotkeyStatus] = useState<HotkeyStatus | null>(null);
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [savingHotkey, setSavingHotkey] = useState(false);

  const [launchOnBoot, setLaunchOnBootState] = useState(false);
  const [togglingAutostart, setTogglingAutostart] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [settings, paused, hkStatus] = await Promise.all([
        getSettings(),
        getCapturePaused(),
        getHotkeyStatus(),
      ]);
      setHistoryLimitInput(String(settings.history_limit));
      setExcludedAppsState(settings.excluded_apps);
      setHotkeyInput(settings.hotkey);
      setLaunchOnBootState(settings.launch_on_boot);
      setCapturePausedState(paused);
      setHotkeyStatus(hkStatus);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();

    let unlistenPaused: (() => void) | undefined;
    let unlistenHotkey: (() => void) | undefined;
    let active = true;

    void onCapturePaused((paused) => {
      if (active) setCapturePausedState(paused);
    }).then((fn) => {
      if (active) unlistenPaused = fn;
      else fn();
    });

    void onHotkeyChanged((status) => {
      if (active) setHotkeyStatus(status);
    }).then((fn) => {
      if (active) unlistenHotkey = fn;
      else fn();
    });

    return () => {
      active = false;
      if (unlistenPaused) unlistenPaused();
      if (unlistenHotkey) unlistenHotkey();
    };
  }, [loadAll]);

  useEffect(() => {
    if (!recordingHotkey) return;

    function handleRecordKeyDown(e: globalThis.KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecordingHotkey(false);
        return;
      }

      const accel = keyEventToAccelerator(e);
      if (accel) {
        setHotkeyInput(accel);
        setRecordingHotkey(false);
      }
    }

    window.addEventListener("keydown", handleRecordKeyDown, true);
    return () =>
      window.removeEventListener("keydown", handleRecordKeyDown, true);
  }, [recordingHotkey]);

  function flashStatus(msg: string) {
    setError(null);
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }

  async function handleTogglePause(checked: boolean) {
    try {
      const actual = await setCapturePaused(checked);
      setCapturePausedState(actual);
      flashStatus(
        actual ? "Clipboard capture paused." : "Clipboard capture resumed.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAddExcludedApp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = newAppInput.trim();
    if (!trimmed) return;
    try {
      const updated = await setExcludedApps([...excludedApps, trimmed]);
      setExcludedAppsState(updated);
      setNewAppInput("");
      flashStatus(`Added "${trimmed}" to exclusion list.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRemoveExcludedApp(appName: string) {
    try {
      const updated = await setExcludedApps(
        excludedApps.filter((item) => item !== appName),
      );
      setExcludedAppsState(updated);
      flashStatus(`Removed "${appName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleResetExcludedApps() {
    try {
      const updated = await setExcludedApps(DEFAULT_EXCLUDED_APPS);
      setExcludedAppsState(updated);
      flashStatus("Restored default password-manager exclusions.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function saveLimit(limitVal: number) {
    setSavingLimit(true);
    try {
      const clamped = await setHistoryLimit(limitVal);
      setHistoryLimitInput(String(clamped));
      flashStatus(`History limit saved (${clamped} unpinned clips).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingLimit(false);
    }
  }

  async function handleLimitSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = Number.parseInt(historyLimitInput, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
      setError("History limit must be a number between 1 and 500.");
      return;
    }
    await saveLimit(parsed);
  }

  async function handleHotkeySubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = hotkeyInput.trim();
    if (!trimmed) {
      setError("Enter or record a hotkey first.");
      return;
    }
    setSavingHotkey(true);
    try {
      const status = await setHotkey(trimmed);
      setHotkeyStatus(status);
      flashStatus("Hotkey preference saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingHotkey(false);
    }
  }

  function handleHotkeyInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape" && recordingHotkey) {
      e.preventDefault();
      setRecordingHotkey(false);
    }
  }

  async function handleToggleAutostart(checked: boolean) {
    setTogglingAutostart(true);
    try {
      const actual = await setLaunchOnBoot(checked);
      setLaunchOnBootState(actual);
      flashStatus(
        actual ? "Launch on boot enabled." : "Launch on boot disabled.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTogglingAutostart(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 flex-col gap-3 p-4" aria-busy="true">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="skeleton-pulse h-24 rounded-xl border border-white/[0.06] bg-[#151720]/70"
          />
        ))}
      </div>
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      {(error || statusMessage) && (
        <div
          role="status"
          aria-live="polite"
          className={
            error
              ? "mx-4 mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
              : "mx-4 mt-3 rounded-lg border border-[#8b5cf6]/35 bg-[#8b5cf6]/15 px-3 py-2 text-xs text-[#c4b5fd]"
          }
        >
          {error ?? statusMessage}
        </div>
      )}

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-3 p-4">
          {/* Privacy & Exclusion */}
          <div className="glass-card rounded-xl border border-white/[0.08] p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#a78bfa]" />
                <h2 className="text-xs font-semibold tracking-wide text-[#f3f4f6] uppercase">
                  Privacy &amp; Capture
                </h2>
              </div>
              {capturePaused && <Badge variant="default">Paused</Badge>}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0a0b0f]/75 px-3 py-2.5">
              <label htmlFor={pauseId} className="cursor-pointer">
                <span className="block text-xs font-medium text-[#f3f4f6]">
                  Pause clipboard capture
                </span>
                <span className="block text-[11px] text-[#8e93a4]">
                  Temporarily ignore all copied items on desktop
                </span>
              </label>
              <input
                id={pauseId}
                type="checkbox"
                role="switch"
                checked={capturePaused}
                onChange={(e) => void handleTogglePause(e.target.checked)}
                className="toggle-switch"
              />
            </div>

            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor={excludeId}
                  className="text-xs font-medium text-[#f3f4f6]"
                >
                  Excluded window classes
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleResetExcludedApps()}
                  className="h-6 px-2 text-[11px]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Defaults
                </Button>
              </div>

              <div className="mb-2 flex flex-wrap gap-1.5">
                {excludedApps.length === 0 ? (
                  <span className="text-[11px] text-[#8e93a4]">
                    No excluded apps configured.
                  </span>
                ) : (
                  excludedApps.map((appName) => (
                    <span
                      key={appName}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#0a0b0f] px-2 py-0.5 text-[11px] text-[#f3f4f6]"
                    >
                      {appName}
                      <button
                        type="button"
                        aria-label={`Remove ${appName}`}
                        onClick={() => void handleRemoveExcludedApp(appName)}
                        className="cursor-pointer rounded text-[#8e93a4] hover:text-red-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#8b5cf6]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <form onSubmit={handleAddExcludedApp} className="flex gap-2">
                <Input
                  id={excludeId}
                  value={newAppInput}
                  onChange={(e) => setNewAppInput(e.target.value)}
                  placeholder="App class (e.g. keepassxc, firefox)"
                  className="h-8 text-xs"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
                <Button type="submit" size="sm">
                  Add
                </Button>
              </form>

              <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-[#8e93a4]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
                <span>
                  Matches X11/XWayland <code className="text-[#f3f4f6]">WM_CLASS</code>{" "}
                  and skips Wayland{" "}
                  <code className="text-[#f3f4f6]">secret</code> password hints
                  automatically. Native Wayland apps hide window classes from
                  clients—use <strong>Pause capture</strong> above when copying
                  from them.
                </span>
              </p>
            </div>
          </div>

          {/* Clipboard History */}
          <div className="glass-card rounded-xl border border-white/[0.08] p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <History className="h-4 w-4 text-[#a78bfa]" />
              <h2 className="text-xs font-semibold tracking-wide text-[#f3f4f6] uppercase">
                Clipboard History
              </h2>
            </div>

            <form
              onSubmit={handleLimitSubmit}
              className="flex items-center gap-2"
            >
              <label
                htmlFor={limitId}
                className="text-xs text-[#8e93a4] whitespace-nowrap"
              >
                Max unpinned
              </label>
              <Input
                id={limitId}
                type="number"
                min={1}
                max={500}
                value={historyLimitInput}
                onChange={(e) => setHistoryLimitInput(e.target.value)}
                className="h-8 w-20 text-xs"
              />
              <div className="flex items-center gap-1">
                {HISTORY_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void saveLimit(preset)}
                    disabled={savingLimit}
                    className="h-7 px-2 text-[11px]"
                  >
                    {preset}
                  </Button>
                ))}
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingLimit}
                className="ml-auto"
              >
                Save
              </Button>
            </form>
            <p className="mt-2 text-[11px] text-[#8e93a4]">
              Pinned clips are never removed when trimming history.
            </p>
          </div>

          {/* Global Hotkey */}
          <div className="glass-card rounded-xl border border-white/[0.08] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#a78bfa]" />
                <h2 className="text-xs font-semibold tracking-wide text-[#f3f4f6] uppercase">
                  Global Hotkey
                </h2>
              </div>
              {hotkeyStatus && (
                <Badge
                  variant={hotkeyStatus.active ? "default" : "secondary"}
                >
                  {hotkeyStatus.backend === "wayland-portal"
                    ? "Wayland Portal"
                    : "X11"}
                </Badge>
              )}
            </div>

            <form onSubmit={handleHotkeySubmit} className="flex gap-2">
              <label htmlFor={hotkeyId} className="sr-only">
                Global hotkey accelerator
              </label>
              <Input
                id={hotkeyId}
                value={
                  recordingHotkey ? "Press key combo (Esc cancels)…" : hotkeyInput
                }
                onChange={(e) => setHotkeyInput(e.target.value)}
                onKeyDown={handleHotkeyInputKeyDown}
                readOnly={recordingHotkey}
                className="h-8 font-mono text-xs"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRecordingHotkey((prev) => !prev)}
              >
                {recordingHotkey ? "Cancel" : "Record"}
              </Button>
              <Button type="submit" size="sm" disabled={savingHotkey}>
                Apply
              </Button>
            </form>

            {hotkeyStatus?.shortcut && (
              <p className="mt-2 text-[11px] text-[#8e93a4]">
                Active binding:{" "}
                <code className="text-[#c4b5fd]">{hotkeyStatus.shortcut}</code>
              </p>
            )}

            {hotkeyStatus?.backend === "wayland-portal" && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-[#8e93a4]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
                <span>
                  GNOME Wayland portal v1 stores your preferred trigger on first
                  bind; to change an already-authorized shortcut, update it in{" "}
                  <strong>GNOME Settings → Keyboard</strong>.
                </span>
              </p>
            )}
          </div>

          {/* System / Autostart */}
          <div className="glass-card rounded-xl border border-white/[0.08] p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <Power className="h-4 w-4 text-[#a78bfa]" />
              <h2 className="text-xs font-semibold tracking-wide text-[#f3f4f6] uppercase">
                System
              </h2>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0a0b0f]/75 px-3 py-2.5">
              <label htmlFor={autostartId} className="cursor-pointer">
                <span className="block text-xs font-medium text-[#f3f4f6]">
                  Launch on boot
                </span>
                <span className="block text-[11px] text-[#8e93a4]">
                  Writes an XDG autostart entry in ~/.config/autostart
                </span>
              </label>
              <input
                id={autostartId}
                type="checkbox"
                role="switch"
                checked={launchOnBoot}
                disabled={togglingAutostart}
                onChange={(e) => void handleToggleAutostart(e.target.checked)}
                className="toggle-switch"
              />
            </div>
          </div>
        </div>
      </ScrollArea>
    </section>
  );
}
