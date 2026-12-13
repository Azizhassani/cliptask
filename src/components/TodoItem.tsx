import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronRight,
  Flag,
  GripVertical,
  ListChecks,
  Pencil,
  Plus,
  Repeat,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type {
  RecurringInterval,
  Todo,
  TodoPriority,
  UpdateTodoInput,
} from "@/lib/api";
import {
  dateInputValueToDueAt,
  dueAtToDateInputValue,
  formatDueDate,
} from "@/lib/dates";
import { cn } from "@/lib/utils";

interface TodoItemProps {
  todo: Todo;
  isSelected: boolean;
  editTriggerCount: number;
  canReorder: boolean;
  isDragTarget: boolean;
  onSelect: () => void;
  onEditingChange: (editing: boolean) => void;
  onToggleComplete: (id: number) => Promise<void>;
  onUpdate: (input: UpdateTodoInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onAddSubtask: (todoId: number, title: string) => Promise<void>;
  onToggleSubtask: (id: number) => Promise<void>;
  onDeleteSubtask: (id: number) => Promise<void>;
  onDragStart: (id: number) => void;
  onDragOverItem: (id: number) => void;
  onDropOnItem: (id: number) => void;
  onDragEnd: () => void;
}

export const PRIORITY_OPTIONS: Array<{
  value: TodoPriority;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 1,
    label: "Low",
    badgeClass:
      "bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)]",
  },
  {
    value: 2,
    label: "Med",
    badgeClass:
      "bg-[var(--accent-soft)] text-[var(--accent-bright)] border-[var(--border-accent)]",
  },
  {
    value: 3,
    label: "High",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  },
];

export const RECURRING_OPTIONS: Array<{
  value: "" | RecurringInterval;
  label: string;
}> = [
  { value: "", label: "No repeat" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

export function TodoItem({
  todo,
  isSelected,
  editTriggerCount,
  canReorder,
  isDragTarget,
  onSelect,
  onEditingChange,
  onToggleComplete,
  onUpdate,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onDragStart,
  onDragOverItem,
  onDropOnItem,
  onDragEnd,
}: TodoItemProps) {
  const itemRef = useRef<HTMLDivElement>(null);
  const prevEditTriggerRef = useRef(editTriggerCount);

  const checkboxId = useId();
  const editTitleId = useId();
  const editDueId = useId();
  const editRecurringId = useId();
  const editTagId = useId();
  const editNotesId = useId();
  const editPriorityName = useId();
  const subtaskInputId = useId();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(todo.title);
  const [priority, setPriority] = useState<TodoPriority>(todo.priority);
  const [dueDate, setDueDate] = useState(dueAtToDateInputValue(todo.due_at));
  const [recurring, setRecurring] = useState<"" | RecurringInterval>(
    todo.recurring ?? "",
  );
  const [tag, setTag] = useState(todo.tag ?? "");
  const [notes, setNotes] = useState(todo.notes ?? "");

  const [subtasksExpanded, setSubtasksExpanded] = useState(
    todo.subtasks.length > 0,
  );
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [addingSubtask, setAddingSubtask] = useState(false);

  const priorityMeta =
    PRIORITY_OPTIONS.find((opt) => opt.value === todo.priority) ??
    PRIORITY_OPTIONS[1];

  const dueInfo =
    todo.due_at != null ? formatDueDate(todo.due_at, todo.completed) : null;

  const doneSubtasks = todo.subtasks.filter((s) => s.completed).length;

  const startEditing = useCallback(() => {
    setTitle(todo.title);
    setPriority(todo.priority);
    setDueDate(dueAtToDateInputValue(todo.due_at));
    setRecurring(todo.recurring ?? "");
    setTag(todo.tag ?? "");
    setNotes(todo.notes ?? "");
    setEditing(true);
  }, [todo]);

  useEffect(() => {
    onEditingChange(editing);
    return () => {
      if (editing) {
        onEditingChange(false);
      }
    };
  }, [editing, onEditingChange]);

  useEffect(() => {
    if (editTriggerCount !== prevEditTriggerRef.current) {
      prevEditTriggerRef.current = editTriggerCount;
      if (isSelected && !editing) {
        startEditing();
      }
    }
  }, [editTriggerCount, isSelected, editing, startEditing]);

  useEffect(() => {
    if (isSelected) {
      itemRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [isSelected]);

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
        recurring: recurring || null,
        tag: tag.trim() || null,
        notes: notes.trim() || null,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSubtaskSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed || addingSubtask) return;
    setAddingSubtask(true);
    try {
      await onAddSubtask(todo.id, trimmed);
      setNewSubtaskTitle("");
      setSubtasksExpanded(true);
    } finally {
      setAddingSubtask(false);
    }
  }

  if (editing) {
    return (
      <motion.form
        layout="position"
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={handleSave}
        onKeyDown={handleEditKeyDown}
        className="glass-card rounded-xl border border-[var(--border-accent)] p-3 ring-1 ring-[var(--border-accent)]"
      >
        <div className="flex flex-col gap-2.5">
          <div>
            <label
              htmlFor={editTitleId}
              className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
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
              <legend className="mb-1 text-[11px] font-medium text-[var(--text-muted)]">
                Priority
              </legend>
              <div className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-inset)] p-1">
                {PRIORITY_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={cn(
                      "flex flex-1 cursor-pointer items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors",
                      priority === opt.value
                        ? "bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--border-accent)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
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
                className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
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

          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <label
                htmlFor={editRecurringId}
                className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Repeat
              </label>
              <select
                id={editRecurringId}
                value={recurring}
                onChange={(e) =>
                  setRecurring(e.target.value as "" | RecurringInterval)
                }
                className="h-8 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)] focus-visible:border-[var(--border-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {RECURRING_OPTIONS.map((opt) => (
                  <option key={opt.value || "none"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor={editTagId}
                className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Tag
              </label>
              <Input
                id={editTagId}
                name="tag"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Optional tag"
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={editNotesId}
              className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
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
              className="w-full resize-y rounded-lg border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 focus-visible:border-[var(--border-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
      </motion.form>
    );
  }

  return (
    <motion.div
      ref={itemRef}
      layout="position"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.17, ease: [0.16, 1, 0.3, 1] }}
      role="option"
      aria-selected={isSelected}
      onMouseEnter={onSelect}
      onClick={onSelect}
      className={cn(
        "glass-card group relative overflow-hidden rounded-xl border transition-colors duration-150",
        isDragTarget && "border-t-2 border-t-[var(--accent)]",
        isSelected
          ? "border-[var(--border-accent)] bg-[var(--bg-card-hover)] ring-1 ring-[var(--border-accent)]"
          : todo.completed
            ? "border-[var(--border-subtle)] opacity-70"
            : todo.priority === 3
              ? "border-amber-500/30"
              : "border-[var(--border-subtle)]",
      )}
    >
      {isSelected && (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 left-0 w-0.5 rounded-r-full bg-[var(--accent-bright)]"
        />
      )}

      <div
        draggable={canReorder}
        onDragStart={(e: DragEvent<HTMLDivElement>) => {
          if (!canReorder) return;
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(todo.id));
          onDragStart(todo.id);
        }}
        onDragOver={(e: DragEvent<HTMLDivElement>) => {
          if (!canReorder) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          onDragOverItem(todo.id);
        }}
        onDrop={(e: DragEvent<HTMLDivElement>) => {
          if (!canReorder) return;
          e.preventDefault();
          onDropOnItem(todo.id);
        }}
        onDragEnd={onDragEnd}
        className="p-3"
      >
        <div className="flex items-start gap-2 pr-14">
          {canReorder && (
            <span
              title="Drag or Alt+↑/↓ to reorder"
              className="mt-1.5 cursor-grab text-[var(--text-muted)]/60 opacity-50 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
          )}

          <label
            htmlFor={checkboxId}
            className="flex min-h-[32px] min-w-[24px] cursor-pointer items-start pt-1"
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
                  ? "text-[var(--text-muted)] line-through"
                  : "text-[var(--text-primary)]",
              )}
            >
              {todo.title}
            </p>

            {todo.notes && (
              <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-muted)]">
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
                      ? "border-red-500/35 bg-red-500/15 text-red-400"
                      : dueInfo.isToday
                        ? "border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-bright)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)]",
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

              {todo.recurring && (
                <Badge variant="default">
                  <Repeat className="h-2.5 w-2.5" />
                  {todo.recurring}
                </Badge>
              )}

              {todo.tag && (
                <Badge variant="outline" className="text-[var(--accent-bright)]">
                  <Tag className="h-2.5 w-2.5" />
                  {todo.tag}
                </Badge>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSubtasksExpanded((prev) => !prev);
                }}
                aria-expanded={subtasksExpanded}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                {subtasksExpanded ? (
                  <ChevronDown className="h-2.5 w-2.5" />
                ) : (
                  <ChevronRight className="h-2.5 w-2.5" />
                )}
                <ListChecks className="h-2.5 w-2.5" />
                {todo.subtasks.length > 0
                  ? `${doneSubtasks}/${todo.subtasks.length}`
                  : "Subtasks"}
              </button>
            </div>

            {subtasksExpanded && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-2.5 space-y-1.5 border-t border-[var(--border-subtle)] pt-2"
              >
                {todo.subtasks.map((sub) => (
                  <div
                    key={sub.id}
                    className="group/sub flex items-center justify-between gap-2 rounded-md px-1 py-0.5 hover:bg-[var(--bg-subtle)]"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={sub.completed}
                        onChange={() => void onToggleSubtask(sub.id)}
                        className="todo-checkbox scale-90"
                      />
                      <span
                        className={cn(
                          "truncate text-xs",
                          sub.completed
                            ? "text-[var(--text-muted)] line-through"
                            : "text-[var(--text-primary)]",
                        )}
                      >
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label={`Delete subtask ${sub.title}`}
                      onClick={() => void onDeleteSubtask(sub.id)}
                      className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] opacity-60 hover:text-red-400 group-hover/sub:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                <form onSubmit={handleSubtaskSubmit} className="flex gap-1.5 pt-0.5">
                  <label htmlFor={subtaskInputId} className="sr-only">
                    Add subtask
                  </label>
                  <Input
                    id={subtaskInputId}
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    placeholder="Add checklist item…"
                    className="h-7 px-2 text-xs"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={addingSubtask}
                    className="h-7 px-2 text-xs"
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                </form>
              </div>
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
              onClick={(e) => {
                e.stopPropagation();
                startEditing();
              }}
              className="opacity-70 group-hover:opacity-100"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Edit todo (E)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="destructiveGhost"
              size="icon"
              aria-label="Delete todo"
              onClick={(e) => {
                e.stopPropagation();
                void onDelete(todo.id);
              }}
              className="opacity-70 group-hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete todo (Del)</TooltipContent>
        </Tooltip>
      </div>
    </motion.div>
  );
}
