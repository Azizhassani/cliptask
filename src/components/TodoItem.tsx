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
  AlertWaxIcon,
  CalendarIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  EditNibIcon,
  GripDotsIcon,
  PlusIcon,
  RepeatIcon,
  SubtasksIcon,
  TagIcon,
  TrashIcon,
} from "@/components/icons/DeskIcons";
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
}> = [
  { value: 1, label: "Low" },
  { value: 2, label: "Med" },
  { value: 3, label: "High" },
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
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={handleSave}
        onKeyDown={handleEditKeyDown}
        data-selected="true"
        className="group-row p-3"
      >
        <div className="flex flex-col gap-2">
          <div>
            <label
              htmlFor={editTitleId}
              className="mb-1 block text-[0.6875rem] font-medium text-[var(--text-muted)]"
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

          <div className="grid grid-cols-1 gap-2 min-[440px]:grid-cols-2">
            <fieldset className="min-w-0">
              <legend className="mb-1 text-[0.6875rem] font-medium text-[var(--text-muted)]">
                Priority
              </legend>
              <div className="flex items-center gap-1.5 py-0.5">
                {PRIORITY_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    data-priority={opt.value}
                    data-selected={priority === opt.value}
                    className="priority-choice flex-1"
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
                className="mb-1 block text-[0.6875rem] font-medium text-[var(--text-muted)]"
              >
                Due date
              </label>
              <Input
                id={editDueId}
                name="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="tabular-nums h-[30px] px-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[440px]:grid-cols-2">
            <div className="min-w-0">
              <label
                htmlFor={editRecurringId}
                className="mb-1 block text-[0.6875rem] font-medium text-[var(--text-muted)]"
              >
                Repeat
              </label>
              <select
                id={editRecurringId}
                value={recurring}
                onChange={(e) =>
                  setRecurring(e.target.value as "" | RecurringInterval)
                }
                className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-xs text-[var(--text-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60"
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
                className="mb-1 block text-[0.6875rem] font-medium text-[var(--text-muted)]"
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
              className="mb-1 block text-[0.6875rem] font-medium text-[var(--text-muted)]"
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
              className="w-full resize-y rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60"
            />
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-0.5">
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
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      role="option"
      aria-selected={isSelected}
      data-selected={isSelected}
      onMouseEnter={onSelect}
      onClick={onSelect}
      className={cn(
        "group-row group relative min-w-0 max-w-full",
        isDragTarget && "border-t-2 border-t-[var(--accent)]",
        todo.completed && "opacity-60",
      )}
    >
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
        className="flex min-w-0 items-stretch"
      >
        {/* Ruled ledger margin column: grip + chamfered checkbox */}
        <div className="flex w-10 shrink-0 items-start justify-center gap-0.5 border-r border-[var(--ledger-margin)] py-2.5 pr-1 pl-1.5">
          {canReorder && (
            <span
              title="Drag or Alt+↑/↓ to reorder"
              className="mt-1 cursor-grab text-[var(--text-muted)]/55 opacity-40 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
            >
              <GripDotsIcon className="h-3.5 w-3.5" />
            </span>
          )}

          <label
            htmlFor={checkboxId}
            className="flex min-h-[24px] cursor-pointer items-center justify-center pt-0.5"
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
        </div>

        {/* Ledger entry body */}
        <div className="min-w-0 flex-1 py-2.5 pr-14 pl-3">
          <p
            className={cn(
              "[overflow-wrap:anywhere] text-[0.96875rem] font-medium leading-[1.36] tracking-[-0.01em]",
              todo.completed
                ? "text-[var(--text-muted)] line-through"
                : "text-[var(--text-primary)]",
            )}
          >
            {todo.title}
          </p>

          {todo.notes && (
            <p className="font-serif mt-0.5 line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-[0.8125rem] italic leading-[1.44] tracking-[0.004em] text-[var(--text-muted)]">
              {todo.notes}
            </p>
          )}

          {/* Quiet metadata strip aligned with Clips */}
          <div className="tabular-nums mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.78125rem] leading-[1.35] tracking-[0.005em] text-[var(--text-muted)]">
            <span className="priority-pill" data-priority={todo.priority}>
              {priorityMeta.label}
            </span>

            {dueInfo && (
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  dueInfo.isOverdue
                    ? "font-medium text-[var(--wax)]"
                    : dueInfo.isToday
                      ? "font-medium text-[var(--accent-bright)]"
                      : "text-[var(--text-muted)]",
                )}
              >
                {dueInfo.isOverdue ? (
                  <AlertWaxIcon className="h-[13px] w-[13px]" />
                ) : (
                  <CalendarIcon className="h-[13px] w-[13px]" />
                )}
                {dueInfo.label}
              </span>
            )}

            {todo.recurring && (
              <span className="inline-flex items-center gap-1 text-[var(--sage)]">
                <RepeatIcon className="h-[13px] w-[13px]" />
                {todo.recurring}
              </span>
            )}

            {todo.tag && (
              <span className="inline-flex items-center gap-1 text-[var(--accent-bright)]">
                <TagIcon className="h-[13px] w-[13px]" />
                {todo.tag}
              </span>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSubtasksExpanded((prev) => !prev);
              }}
              aria-expanded={subtasksExpanded}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-[0.78125rem] leading-[1.35] tracking-[0.005em] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {subtasksExpanded ? (
                <ChevronDownIcon className="h-3 w-3" />
              ) : (
                <ChevronRightIcon className="h-3 w-3" />
              )}
              <SubtasksIcon className="h-[13px] w-[13px]" />
              {todo.subtasks.length > 0
                ? `${doneSubtasks}/${todo.subtasks.length}`
                : "Subtasks"}
            </button>
          </div>

          {subtasksExpanded && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-2 ml-0.5 space-y-1 border-l border-[var(--row-divider)] pl-2.5"
            >
              {todo.subtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="group/sub flex items-center justify-between gap-2 rounded px-1 py-0.5 hover:bg-[var(--bg-subtle)]"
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
                        "[overflow-wrap:anywhere] text-[0.8125rem] leading-[1.38] tracking-[-0.004em]",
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
                    className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] opacity-50 hover:text-[var(--wax)] group-hover/sub:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <CloseIcon className="h-3 w-3" />
                  </button>
                </div>
              ))}

              <form onSubmit={handleSubtaskSubmit} className="flex min-w-0 gap-1.5 pt-0.5">
                <label htmlFor={subtaskInputId} className="sr-only">
                  Add subtask
                </label>
                <Input
                  id={subtaskInputId}
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder="Add checklist item…"
                  className="h-7 min-w-0 flex-1 px-2 text-xs"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={addingSubtask}
                  aria-label="Add checklist item"
                  className="h-7 px-2 text-xs"
                >
                  <PlusIcon className="h-3 w-3" />
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Row action controls */}
      <div
        className={cn(
          "absolute top-2 right-2 flex items-center gap-0.5 transition-opacity duration-150",
          isSelected
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
        )}
      >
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
              className="h-6 w-6"
            >
              <EditNibIcon className="h-3.5 w-3.5" />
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
              className="h-6 w-6"
            >
              <TrashIcon className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete todo (Del)</TooltipContent>
        </Tooltip>
      </div>
    </motion.div>
  );
}
