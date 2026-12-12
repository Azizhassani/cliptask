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
