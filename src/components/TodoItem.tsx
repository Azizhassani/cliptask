import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertCircle,
  Calendar,
  Flag,
  Pencil,
  Tag,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Todo, TodoPriority, UpdateTodoInput } from "@/lib/api";
import {
  dateInputValueToDueAt,
  dueAtToDateInputValue,
  formatDueDate,
} from "@/lib/dates";
import { cn } from "@/lib/utils";

interface TodoItemProps {
  todo: Todo;
  onToggleComplete: (id: number) => Promise<void>;
  onUpdate: (input: UpdateTodoInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export const PRIORITY_OPTIONS: Array<{
  value: TodoPriority;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 1,
    label: "Low",
    badgeClass: "bg-white/[0.05] text-[#8e93a4] border-white/[0.08]",
  },
  {
    value: 2,
    label: "Med",
    badgeClass: "bg-[#8b5cf6]/15 text-[#a78bfa] border-[#8b5cf6]/30",
  },
  {
    value: 3,
    label: "High",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
];

export function TodoItem({
  todo,
  onToggleComplete,
  onUpdate,
  onDelete,
}: TodoItemProps) {
  const checkboxId = useId();
  const editTitleId = useId();
  const editDueId = useId();
  const editTagId = useId();
  const editNotesId = useId();
  const editPriorityName = useId();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(todo.title);
  const [priority, setPriority] = useState<TodoPriority>(todo.priority);
  const [dueDate, setDueDate] = useState(dueAtToDateInputValue(todo.due_at));
  const [tag, setTag] = useState(todo.tag ?? "");
  const [notes, setNotes] = useState(todo.notes ?? "");

  const priorityMeta =
    PRIORITY_OPTIONS.find((opt) => opt.value === todo.priority) ??
    PRIORITY_OPTIONS[1];

  const dueInfo =
    todo.due_at != null ? formatDueDate(todo.due_at, todo.completed) : null;

  function startEditing() {
    setTitle(todo.title);
    setPriority(todo.priority);
    setDueDate(dueAtToDateInputValue(todo.due_at));
    setTag(todo.tag ?? "");
    setNotes(todo.notes ?? "");
    setEditing(true);
  }

  function handleEditKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      setEditing(false);
    }
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim() || saving) return;

    setSaving(true);
    try {
      await onUpdate({
        id: todo.id,
        title: title.trim(),
        priority,
        due_at: dateInputValueToDueAt(dueDate),
        tag: tag.trim() || null,
        notes: notes.trim() || null,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <form
        onSubmit={handleSave}
        onKeyDown={handleEditKeyDown}
        className="rounded-xl border border-[#8b5cf6]/45 bg-[#151720] p-3 shadow-[0_0_0_1px_rgba(139,92,246,0.12)]"
      >
        <div className="flex flex-col gap-2.5">
          <div>
            <label
              htmlFor={editTitleId}
              className="mb-1 block text-[11px] font-medium text-[#8e93a4]"
            >
              Title
            </label>
            <Input
              id={editTitleId}
              name="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <fieldset className="min-w-0">
              <legend className="mb-1 text-[11px] font-medium text-[#8e93a4]">
                Priority
              </legend>
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0a0b0f] p-1">
                {PRIORITY_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={cn(
                      "flex flex-1 cursor-pointer items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors",
                      priority === opt.value
                        ? "bg-[#8b5cf6]/25 text-[#f3f4f6] ring-1 ring-[#8b5cf6]/50"
                        : "text-[#8e93a4] hover:text-[#f3f4f6]",
                    )}
                  >
                    <input
                      type="radio"
                      name={editPriorityName}
                      value={opt.value}
                      checked={priority === opt.value}
                      onChange={() => setPriority(opt.value)}
                      className="sr-only"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="min-w-0">
              <label
                htmlFor={editDueId}
                className="mb-1 block text-[11px] font-medium text-[#8e93a4]"
              >
                Due date
              </label>
              <Input
                id={editDueId}
                name="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-[34px] px-2.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={editTagId}
              className="mb-1 block text-[11px] font-medium text-[#8e93a4]"
            >
              Tag
            </label>
            <Input
              id={editTagId}
              name="tag"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Optional tag (e.g. work, kali)"
              className="h-8 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor={editNotesId}
              className="mb-1 block text-[11px] font-medium text-[#8e93a4]"
            >
              Notes
            </label>
            <textarea
              id={editNotesId}
              name="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional details…"
              className="w-full resize-y rounded-lg border border-white/10 bg-[#0a0b0f] px-3 py-1.5 text-xs text-[#f3f4f6] placeholder:text-[#8e93a4]/70 focus-visible:border-[#8b5cf6]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-0.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditing(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div
      className={cn(
        "group relative rounded-xl border bg-[#151720] p-3 transition-colors duration-150 hover:bg-[#1c1f2b]",
        todo.completed
          ? "border-white/[0.05] opacity-70"
          : todo.priority === 3
            ? "border-amber-500/25"
            : "border-white/[0.08]",
      )}
    >
      <div className="flex items-start gap-2.5 pr-14">
        <label
          htmlFor={checkboxId}
          className="flex min-h-[36px] min-w-[28px] cursor-pointer items-start pt-1"
        >
          <input
            id={checkboxId}
            type="checkbox"
            checked={todo.completed}
            onChange={() => void onToggleComplete(todo.id)}
            className="todo-checkbox"
            aria-label={`Mark "${todo.title}" as ${todo.completed ? "incomplete" : "complete"}`}
          />
        </label>

        <div className="min-w-0 flex-1 pt-0.5">
          <p
            className={cn(
              "break-words text-[13px] font-medium leading-snug",
              todo.completed
                ? "text-[#8e93a4] line-through"
                : "text-[#f3f4f6]",
            )}
          >
            {todo.title}
          </p>

          {todo.notes && (
            <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#8e93a4]">
              {todo.notes}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge className={priorityMeta.badgeClass}>
              <Flag className="h-2.5 w-2.5" />
              {priorityMeta.label}
            </Badge>

            {dueInfo && (
              <Badge
                className={cn(
                  dueInfo.isOverdue
                    ? "border-red-500/35 bg-red-500/15 text-red-300"
                    : dueInfo.isToday
                      ? "border-[#8b5cf6]/35 bg-[#8b5cf6]/15 text-[#c4b5fd]"
                      : "border-white/[0.08] bg-white/[0.05] text-[#8e93a4]",
                )}
              >
                {dueInfo.isOverdue ? (
                  <AlertCircle className="h-2.5 w-2.5" />
                ) : (
                  <Calendar className="h-2.5 w-2.5" />
                )}
                {dueInfo.label}
              </Badge>
            )}

            {todo.tag && (
              <Badge variant="outline" className="text-[#a78bfa]/90">
                <Tag className="h-2.5 w-2.5" />
                {todo.tag}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Edit todo"
              onClick={startEditing}
              className="opacity-70 group-hover:opacity-100"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Edit todo</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="destructiveGhost"
              size="icon"
              aria-label="Delete todo"
              onClick={() => void onDelete(todo.id)}
              className="opacity-70 group-hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete todo</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
