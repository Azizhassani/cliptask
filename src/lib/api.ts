import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type ClipType = "text" | "link" | "code" | "image";

export interface Clip {
  id: number;
  content: string;
  content_type: ClipType;
  preview: string | null;
  pinned: boolean;
  source_app: string | null;
  created_at: number;
}

export async function listClips(): Promise<Clip[]> {
  return invoke<Clip[]>("list_clips");
}

export async function copyClip(id: number): Promise<void> {
  return invoke<void>("copy_clip", { id });
}

export async function togglePinClip(id: number): Promise<Clip> {
  return invoke<Clip>("toggle_pin_clip", { id });
}

export async function deleteClip(id: number): Promise<void> {
  return invoke<void>("delete_clip", { id });
}

export async function getHistoryLimit(): Promise<number> {
  return invoke<number>("get_history_limit");
}

export async function onNewClip(
  handler: (clip: Clip) => void,
): Promise<UnlistenFn> {
  return listen<Clip>("clip:new", (event) => {
    handler(event.payload);
  });
}

export type TodoPriority = 1 | 2 | 3;
export type RecurringInterval = "daily" | "weekly" | "monthly";
export type ThemePreference = "dark" | "light" | "system";

export interface Subtask {
  id: number;
  todo_id: number;
  title: string;
  completed: boolean;
  sort_order: number | null;
}

export interface Todo {
  id: number;
  title: string;
  notes: string | null;
  tag: string | null;
  priority: TodoPriority;
  due_at: number | null;
  completed: boolean;
  recurring: RecurringInterval | null;
  sort_order: number | null;
  created_at: number;
  subtasks: Subtask[];
}

export interface NewTodoInput {
  title: string;
  notes?: string | null;
  tag?: string | null;
  priority?: TodoPriority;
  due_at?: number | null;
  recurring?: RecurringInterval | null;
}

export interface UpdateTodoInput {
  id: number;
  title: string;
  notes?: string | null;
  tag?: string | null;
  priority: TodoPriority;
  due_at?: number | null;
  recurring?: RecurringInterval | null;
}

export async function listTodos(): Promise<Todo[]> {
  return invoke<Todo[]>("list_todos");
}

export async function addTodo(input: NewTodoInput): Promise<Todo> {
  return invoke<Todo>("add_todo", { input });
}

export async function updateTodo(input: UpdateTodoInput): Promise<Todo> {
  return invoke<Todo>("update_todo", { input });
}

export async function toggleComplete(id: number): Promise<Todo> {
  return invoke<Todo>("toggle_complete", { id });
}

export async function deleteTodo(id: number): Promise<void> {
  return invoke<void>("delete_todo", { id });
}

export async function addSubtask(
  todoId: number,
  title: string,
): Promise<Subtask> {
  return invoke<Subtask>("add_subtask", { todoId, title });
}

export async function toggleSubtask(id: number): Promise<Subtask> {
  return invoke<Subtask>("toggle_subtask", { id });
}

export async function deleteSubtask(id: number): Promise<void> {
  return invoke<void>("delete_subtask", { id });
}

export async function reorderTodos(orderedIds: number[]): Promise<void> {
  return invoke<void>("reorder_todos", { orderedIds });
}

export async function convertClipToTodo(clipId: number): Promise<Todo> {
  return invoke<Todo>("convert_clip_to_todo", { clipId });
}

export interface HotkeyStatus {
  backend: string;
  shortcut: string;
  active: boolean;
}

export async function hideWindow(): Promise<void> {
  return invoke<void>("hide_window");
}

export async function getHotkeyStatus(): Promise<HotkeyStatus> {
  return invoke<HotkeyStatus>("get_hotkey_status");
}

export async function onWindowShown(
  handler: () => void,
): Promise<UnlistenFn> {
  return listen<unknown>("window:shown", () => {
    handler();
  });
}

export interface AppSettings {
  history_limit: number;
  excluded_apps: string[];
  hotkey: string;
  launch_on_boot: boolean;
  theme: ThemePreference;
}

export async function getSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

export async function setHistoryLimit(limit: number): Promise<number> {
  return invoke<number>("set_history_limit", { limit });
}

export async function setExcludedApps(apps: string[]): Promise<string[]> {
  return invoke<string[]>("set_excluded_apps", { apps });
}

export async function setHotkey(hotkey: string): Promise<HotkeyStatus> {
  return invoke<HotkeyStatus>("set_hotkey", { hotkey });
}

export async function setLaunchOnBoot(enabled: boolean): Promise<boolean> {
  return invoke<boolean>("set_launch_on_boot", { enabled });
}

export async function getCapturePaused(): Promise<boolean> {
  return invoke<boolean>("get_capture_paused");
}

export async function setCapturePaused(paused: boolean): Promise<boolean> {
  return invoke<boolean>("set_capture_paused", { paused });
}

export async function onClipsChanged(
  handler: () => void,
): Promise<UnlistenFn> {
  return listen<unknown>("clips:changed", () => {
    handler();
  });
}

export async function onCapturePaused(
  handler: (paused: boolean) => void,
): Promise<UnlistenFn> {
  return listen<boolean>("capture:paused", (event) => {
    handler(event.payload);
  });
}

export async function onHotkeyChanged(
  handler: (status: HotkeyStatus) => void,
): Promise<UnlistenFn> {
  return listen<HotkeyStatus>("hotkey:changed", (event) => {
    handler(event.payload);
  });
}

export async function setTheme(theme: ThemePreference): Promise<ThemePreference> {
  return invoke<ThemePreference>("set_theme", { theme });
}

export async function sendTestNotification(): Promise<void> {
  return invoke<void>("send_test_notification");
}

export async function onTodosChanged(
  handler: () => void,
): Promise<UnlistenFn> {
  return listen<unknown>("todos:changed", () => {
    handler();
  });
}

export async function onThemeChanged(
  handler: (theme: ThemePreference) => void,
): Promise<UnlistenFn> {
  return listen<ThemePreference>("theme:changed", (event) => {
    handler(event.payload);
  });
}

export async function beginWindowInteraction(): Promise<void> {
  return invoke<void>("begin_window_interaction");
}

export async function startWindowDrag(): Promise<void> {
  return invoke<void>("start_window_drag");
}

export async function endWindowInteraction(): Promise<void> {
  return invoke<void>("end_window_interaction");
}

export async function setBlurSuppressed(suppressed: boolean): Promise<void> {
  return invoke<void>("set_blur_suppressed", { suppressed });
}
