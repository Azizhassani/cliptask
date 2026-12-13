import {
  useCallback,
  useEffect,
  useId,
  useState,
  type ComponentType,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  BellIcon,
  CloseIcon,
  HistoryIcon,
  InfoIcon,
  KeyboardIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  PowerIcon,
  ResetIcon,
  ShieldIcon,
  SunIcon,
} from "@/components/icons/DeskIcons";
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
  onThemeChanged,
  sendTestNotification,
  setCapturePaused,
  setExcludedApps,
  setHistoryLimit,
  setHotkey,
  setLaunchOnBoot,
  setTheme,
  type HotkeyStatus,
  type ThemePreference,
} from "@/lib/api";
import { applyTheme, useSystemColorScheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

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

  const systemScheme = useSystemColorScheme();

  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [theme, setThemeState] = useState<ThemePreference>("dark");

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
      setThemeState(settings.theme);
      applyTheme(settings.theme);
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
    let unlistenTheme: (() => void) | undefined;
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

    void onThemeChanged((nextTheme) => {
      if (active) {
        setThemeState(nextTheme);
        applyTheme(nextTheme);
      }
    }).then((fn) => {
      if (active) unlistenTheme = fn;
      else fn();
    });

    return () => {
      active = false;
      if (unlistenPaused) unlistenPaused();
      if (unlistenHotkey) unlistenHotkey();
      if (unlistenTheme) unlistenTheme();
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

  async function handleSelectTheme(next: ThemePreference) {
    try {
      const saved = await setTheme(next);
      setThemeState(saved);
      applyTheme(saved);
      flashStatus(`Theme set to ${saved}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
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

  async function handleTestNotification() {
    try {
      await sendTestNotification();
      flashStatus("Sent test notification.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (loading) {
    return (
      <div
        className="flex flex-1 flex-col gap-3.5 bg-[var(--bg-canvas)] px-4 pt-3 pb-5"
        aria-busy="true"
      >
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="group-card skeleton-slip h-20" />
        ))}
      </div>
    );
  }

  const themeOptions: Array<{
    value: ThemePreference;
    label: string;
    Icon: ComponentType<{ className?: string }>;
  }> = [
    { value: "dark", label: "Dark", Icon: MoonIcon },
    { value: "light", label: "Light", Icon: SunIcon },
    {
      value: "system",
      label: `System (${systemScheme})`,
      Icon: MonitorIcon,
    },
  ];

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]">
      {(error || statusMessage) && (
        <div
          role="status"
          aria-live="polite"
          className={
            error
              ? "mx-4 mt-2.5 rounded-lg border border-[var(--wax-border)] bg-[var(--wax-soft)] px-3 py-1.5 text-[0.8125rem] text-[var(--wax)]"
              : "mx-4 mt-2.5 rounded-lg border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-[0.8125rem] text-[var(--accent-bright)]"
          }
        >
          {error ?? statusMessage}
        </div>
      )}

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="flex min-w-0 flex-col gap-3.5 px-4 pt-3 pb-5">
          {/* Appearance */}
          <div className="group-card p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <PaletteIcon className="h-4 w-4 shrink-0 text-[var(--accent-bright)]" />
              <h2 className="font-serif text-[1.0625rem] font-semibold leading-[1.25] tracking-[-0.014em] text-[var(--text-primary)]">
                Appearance
              </h2>
            </div>

            <div
              role="radiogroup"
              aria-label="Theme preference"
              className="grid grid-cols-3 gap-1 rounded-full bg-[var(--bg-inset)] p-1 shadow-[inset_0_1px_2px_light-dark(rgba(32,26,21,0.08),rgba(6,4,3,0.4))]"
            >
              {themeOptions.map(({ value, label, Icon }) => {
                const selected = theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => void handleSelectTheme(value)}
                    className={cn(
                      "inline-flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1 text-[0.78125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                      selected
                        ? "bg-[var(--bg-row-active)] text-[var(--accent-bright)] shadow-xs"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Privacy & Exclusion */}
          <div className="group-card p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <ShieldIcon className="h-4 w-4 shrink-0 text-[var(--accent-bright)]" />
                <h2 className="font-serif text-[1.0625rem] font-semibold leading-[1.25] tracking-[-0.014em] text-[var(--text-primary)]">
                  Privacy &amp; Capture
                </h2>
              </div>
              {capturePaused && <Badge variant="default">Paused</Badge>}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--bg-inset)] px-3 py-2">
              <label htmlFor={pauseId} className="min-w-0 flex-1 cursor-pointer">
                <span className="block text-[0.875rem] font-medium leading-[1.34] tracking-[-0.006em] text-[var(--text-primary)]">
                  Pause clipboard capture
                </span>
                <span className="block text-[0.78125rem] leading-[1.4] tracking-[0.005em] text-[var(--text-muted)]">
                  Temporarily ignore all copied items on desktop
                </span>
              </label>
              <input
                id={pauseId}
                type="checkbox"
                role="switch"
                checked={capturePaused}
                onChange={(e) => void handleTogglePause(e.target.checked)}
                className="toggle-switch shrink-0"
              />
            </div>

            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor={excludeId}
                  className="text-[0.8125rem] font-medium text-[var(--text-primary)]"
                >
                  Excluded window classes
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleResetExcludedApps()}
                  className="min-h-6 px-2 text-[0.78125rem]"
                >
                  <ResetIcon className="h-3 w-3" />
                  Defaults
                </Button>
              </div>

              <div className="mb-2 flex flex-wrap gap-1.5">
                {excludedApps.length === 0 ? (
                  <span className="text-[0.78125rem] text-[var(--text-muted)]">
                    No excluded apps configured.
                  </span>
                ) : (
                  excludedApps.map((appName) => (
                    <span
                      key={appName}
                      className="font-mono inline-flex items-center gap-1 rounded-full bg-[var(--bg-inset)] px-2.5 py-0.5 text-[0.75rem] text-[var(--text-primary)]"
                    >
                      {appName}
                      <button
                        type="button"
                        aria-label={`Remove ${appName}`}
                        onClick={() => void handleRemoveExcludedApp(appName)}
                        className="cursor-pointer rounded-full text-[var(--text-muted)] hover:text-[var(--wax)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        <CloseIcon className="h-3 w-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <form onSubmit={handleAddExcludedApp} className="flex min-w-0 gap-2">
                <Input
                  id={excludeId}
                  value={newAppInput}
                  onChange={(e) => setNewAppInput(e.target.value)}
                  placeholder="App class (e.g. keepassxc, firefox)"
                  className="h-8 min-w-0 flex-1 text-[0.8125rem]"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
                <Button type="submit" size="sm" className="shrink-0">
                  Add
                </Button>
              </form>

              <p className="mt-2 flex items-start gap-1.5 text-[0.78125rem] leading-[1.4] tracking-[0.005em] text-[var(--text-muted)]">
                <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-bright)]" />
                <span>
                  Matches X11/XWayland{" "}
                  <code className="font-mono text-[var(--text-primary)]">
                    WM_CLASS
                  </code>{" "}
                  and skips Wayland{" "}
                  <code className="font-mono text-[var(--text-primary)]">
                    secret
                  </code>{" "}
                  password hints automatically. Native Wayland apps hide window
                  classes from clients—use <strong>Pause capture</strong> above
                  when copying from them.
                </span>
              </p>
            </div>
          </div>

          {/* Clipboard History */}
          <div className="group-card p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <HistoryIcon className="h-4 w-4 text-[var(--accent-bright)]" />
              <h2 className="font-serif text-[1.0625rem] font-semibold leading-[1.25] tracking-[-0.014em] text-[var(--text-primary)]">
                Clipboard History
              </h2>
            </div>

            <form
              onSubmit={handleLimitSubmit}
              className="flex flex-wrap items-center gap-2"
            >
              <label
                htmlFor={limitId}
                className="text-[0.8125rem] whitespace-nowrap text-[var(--text-muted)]"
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
                className="tabular-nums h-8 w-16 text-[0.8125rem]"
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
                    className="tabular-nums min-h-7 px-2 text-[0.75rem]"
                  >
                    {preset}
                  </Button>
                ))}
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingLimit}
                className="ml-auto shrink-0"
              >
                Save
              </Button>
            </form>
            <p className="mt-2 text-[0.78125rem] leading-[1.4] tracking-[0.005em] text-[var(--text-muted)]">
              Pinned clips are never removed when trimming history.
            </p>
          </div>

          {/* Global Hotkey */}
          <div className="group-card p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyboardIcon className="h-4 w-4 text-[var(--accent-bright)]" />
                <h2 className="font-serif text-[1.0625rem] font-semibold leading-[1.25] tracking-[-0.014em] text-[var(--text-primary)]">
                  Global Hotkey
                </h2>
              </div>
              {hotkeyStatus && (
                <Badge variant={hotkeyStatus.active ? "sage" : "secondary"}>
                  {hotkeyStatus.backend === "wayland-portal"
                    ? "Wayland Portal"
                    : "X11"}
                </Badge>
              )}
            </div>

            <form onSubmit={handleHotkeySubmit} className="flex min-w-0 flex-wrap gap-2">
              <label htmlFor={hotkeyId} className="sr-only">
                Global hotkey accelerator
              </label>
              <Input
                id={hotkeyId}
                value={
                  recordingHotkey
                    ? "Press key combo (Esc cancels)…"
                    : hotkeyInput
                }
                onChange={(e) => setHotkeyInput(e.target.value)}
                onKeyDown={handleHotkeyInputKeyDown}
                readOnly={recordingHotkey}
                className="font-mono h-8 min-w-[140px] flex-1 text-[0.8125rem]"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
              <div className="flex shrink-0 items-center gap-1.5">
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
              </div>
            </form>

            {hotkeyStatus?.shortcut && (
              <p className="mt-2 text-[0.78125rem] leading-[1.4] tracking-[0.005em] text-[var(--text-muted)]">
                Active binding:{" "}
                <code className="font-mono text-[var(--accent-bright)]">
                  {hotkeyStatus.shortcut}
                </code>
              </p>
            )}

            {hotkeyStatus?.backend === "wayland-portal" && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[0.78125rem] leading-[1.4] tracking-[0.005em] text-[var(--text-muted)]">
                <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-bright)]" />
                <span>
                  GNOME Wayland portal v1 stores your preferred trigger on first
                  bind; to change an already-authorized shortcut, update it in{" "}
                  <strong>GNOME Settings → Keyboard</strong>.
                </span>
              </p>
            )}
          </div>

          {/* System / Autostart & Notifications */}
          <div className="group-card p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <PowerIcon className="h-4 w-4 text-[var(--accent-bright)]" />
              <h2 className="font-serif text-[1.0625rem] font-semibold leading-[1.25] tracking-[-0.014em] text-[var(--text-primary)]">
                System
              </h2>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--bg-inset)] px-3 py-2">
                <label htmlFor={autostartId} className="min-w-0 flex-1 cursor-pointer">
                  <span className="block text-[0.875rem] font-medium leading-[1.34] tracking-[-0.006em] text-[var(--text-primary)]">
                    Launch on boot
                  </span>
                  <span className="block text-[0.78125rem] leading-[1.4] tracking-[0.005em] text-[var(--text-muted)]">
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
                  className="toggle-switch shrink-0"
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--bg-inset)] px-3 py-2">
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[0.875rem] font-medium leading-[1.34] tracking-[-0.006em] text-[var(--text-primary)]">
                    <BellIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-bright)]" />
                    Due-todo notifications
                  </span>
                  <span className="block text-[0.78125rem] leading-[1.4] tracking-[0.005em] text-[var(--text-muted)]">
                    Alerts every minute when an open task reaches its due date
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleTestNotification()}
                  className="shrink-0"
                >
                  Send test
                </Button>
              </div>
            </div>
          </div>
        </div>
      </ScrollArea>
    </section>
  );
}
