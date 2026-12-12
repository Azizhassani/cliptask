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

export interface Todo {
  id: number;
  title: string;
  notes: string | null;
  tag: string | null;
  priority: TodoPriority;
  due_at: number | null;
  completed: boolean;
  recurring: string | null;
  sort_order: number | null;
  created_at: number;
}

export interface NewTodoInput {
  title: string;
  notes?: string | null;
  tag?: string | null;
  priority?: TodoPriority;
  due_at?: number | null;
}

export interface UpdateTodoInput {
  id: number;
  title: string;
  notes?: string | null;
  tag?: string | null;
  priority: TodoPriority;
  due_at?: number | null;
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
