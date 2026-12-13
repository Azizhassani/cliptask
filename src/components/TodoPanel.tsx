import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { AnimatePresence } from "framer-motion";
import Fuse from "fuse.js";
import {
  PRIORITY_OPTIONS,
  RECURRING_OPTIONS,
  TodoItem,
} from "@/components/TodoItem";
import {
  CloseIcon,
  LedgerTabIcon,
  PlusIcon,
  SearchLoupeIcon,
} from "@/components/icons/DeskIcons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  addSubtask,
  addTodo,
  deleteSubtask,
  deleteTodo,
  listTodos,
  onTodosChanged,
  reorderTodos,
  toggleComplete,
  toggleSubtask,
  updateTodo,
  type RecurringInterval,
  type Todo,
  type TodoPriority,
  type UpdateTodoInput,
} from "@/lib/api";
import { dateInputValueToDueAt } from "@/lib/dates";
import { cn, isEditableTarget } from "@/lib/utils";

type TodoFilter = "all" | "active" | "done";

interface TodoPanelProps {
  isActive: boolean;
  resetSignal: number;
  searchQuery: string;
  onMatchCountChange?: (count: number) => void;
}

export function TodoPanel({
  isActive,
  resetSignal,
  searchQuery,
  onMatchCountChange,
}: TodoPanelProps) {
  const titleInputId = useId();
  const dueInputId = useId();
  const recurringId = useId();
  const tagInputId = useId();
  const priorityGroupName = useId();

  const titleInputRef = useRef<HTMLInputElement>(null);

  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TodoFilter>("all");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isAnyEditing, setIsAnyEditing] = useState(false);
  const [editTriggerCount, setEditTriggerCount] = useState(0);

  const [draggedTodoId, setDraggedTodoId] = useState<number | null>(null);
  const [dragTargetId, setDragTargetId] = useState<number | null>(null);

  const [title, setTitle] = useState("");
  const [titleInvalid, setTitleInvalid] = useState(false);
  const [priority, setPriority] = useState<TodoPriority>(2);
  const [dueDate, setDueDate] = useState("");
  const [recurring, setRecurring] = useState<"" | RecurringInterval>("");
  const [tag, setTag] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const refreshTodos = useCallback(async () => {
    try {
      const items = await listTodos();
      setTodos(items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTodos();

    let unlisten: (() => void) | undefined;
    let active = true;

    void onTodosChanged(() => {
      if (active) {
        void refreshTodos();
      }
    }).then((fn) => {
      if (active) unlisten = fn;
      else fn();
    });

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [refreshTodos]);

  async function handleAddSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleInvalid(true);
      setError("Please enter a todo title.");
      titleInputRef.current?.focus();
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      await addTodo({
        title: trimmed,
        priority,
        due_at: dateInputValueToDueAt(dueDate),
        recurring: recurring || null,
        tag: tag.trim() || null,
      });
      setTitle("");
      setTitleInvalid(false);
      setPriority(2);
      setDueDate("");
      setRecurring("");
      setTag("");
      await refreshTodos();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  function handleTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape" && title) {
      e.preventDefault();
      setTitle("");
      setTitleInvalid(false);
    }
  }

  const handleToggleComplete = useCallback(
    async (id: number) => {
      try {
        await toggleComplete(id);
        await refreshTodos();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [refreshTodos],
  );

  const handleUpdate = useCallback(
    async (input: UpdateTodoInput) => {
      try {
        await updateTodo(input);
        await refreshTodos();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        throw err;
      }
    },
    [refreshTodos],
  );

  const handleDelete = useCallback(async (id: number) => {
    try {
      await deleteTodo(id);
      setTodos((prev) => prev.filter((item) => item.id !== id));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handleAddSubtask = useCallback(
    async (todoId: number, subTitle: string) => {
      try {
        await addSubtask(todoId, subTitle);
        await refreshTodos();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [refreshTodos],
  );

  const handleToggleSubtask = useCallback(
    async (subId: number) => {
      try {
        await toggleSubtask(subId);
        await refreshTodos();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [refreshTodos],
  );

  const handleDeleteSubtask = useCallback(
    async (subId: number) => {
      try {
        await deleteSubtask(subId);
        await refreshTodos();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [refreshTodos],
  );

  const applyActiveReorder = useCallback(
    async (orderedActiveIds: number[]) => {
      try {
        await reorderTodos(orderedActiveIds);
        await refreshTodos();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [refreshTodos],
  );

  const handleDropOnItem = useCallback(
    (targetId: number) => {
      if (draggedTodoId === null || draggedTodoId === targetId) {
        setDraggedTodoId(null);
        setDragTargetId(null);
        return;
      }
      const activeIds = todos.filter((t) => !t.completed).map((t) => t.id);
      const fromIdx = activeIds.indexOf(draggedTodoId);
      const toIdx = activeIds.indexOf(targetId);
      setDraggedTodoId(null);
      setDragTargetId(null);
      if (fromIdx === -1 || toIdx === -1) return;

      const next = [...activeIds];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      void applyActiveReorder(next);
    },
    [draggedTodoId, todos, applyActiveReorder],
  );

  const activeCount = todos.filter((t) => !t.completed).length;
  const filteredTodos = useMemo(
    () =>
      todos.filter((t) => {
        if (filter === "active") return !t.completed;
        if (filter === "done") return t.completed;
        return true;
      }),
    [todos, filter],
  );

  const fuse = useMemo(
    () =>
      new Fuse(filteredTodos, {
        keys: [
          { name: "title", weight: 2 },
          { name: "notes", weight: 1.2 },
          { name: "tag", weight: 1 },
          { name: "subtasks.title", weight: 1 },
        ],
        threshold: 0.38,
        ignoreLocation: true,
      }),
    [filteredTodos],
  );

  const trimmedQuery = searchQuery.trim();
  const visibleTodos = useMemo(() => {
    if (!trimmedQuery) return filteredTodos;
    return fuse.search(trimmedQuery).map((res) => res.item);
  }, [filteredTodos, fuse, trimmedQuery]);

  useEffect(() => {
    onMatchCountChange?.(visibleTodos.length);
  }, [visibleTodos.length, onMatchCountChange]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [resetSignal, filter, trimmedQuery]);

  useEffect(() => {
    if (visibleTodos.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= visibleTodos.length) {
      setSelectedIndex(visibleTodos.length - 1);
    }
  }, [visibleTodos.length, selectedIndex]);

  useEffect(() => {
    if (!isActive || isAnyEditing) return;

    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      if (isEditableTarget(e.target)) return;

      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !trimmedQuery &&
        (e.key === "ArrowUp" || e.key === "ArrowDown")
      ) {
        const currentTodo = visibleTodos[selectedIndex];
        if (!currentTodo || currentTodo.completed) return;
        const activeIds = todos.filter((t) => !t.completed).map((t) => t.id);
        const idx = activeIds.indexOf(currentTodo.id);
        const targetIdx = e.key === "ArrowUp" ? idx - 1 : idx + 1;
        if (idx === -1 || targetIdx < 0 || targetIdx >= activeIds.length) {
          return;
        }
        e.preventDefault();
        const next = [...activeIds];
        const [moved] = next.splice(idx, 1);
        next.splice(targetIdx, 0, moved);
        setSelectedIndex(targetIdx);
        void applyActiveReorder(next);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        titleInputRef.current?.focus();
        return;
      }

      if (visibleTodos.length === 0) return;
      const currentTodo = visibleTodos[selectedIndex];

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          Math.min(prev + 1, visibleTodos.length - 1),
        );
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
      } else if ((e.key === "Enter" || e.key === " ") && currentTodo) {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === "BUTTON" || target?.tagName === "INPUT") return;
        e.preventDefault();
        void handleToggleComplete(currentTodo.id);
      } else if ((e.key === "e" || e.key === "E") && currentTodo) {
        e.preventDefault();
        setEditTriggerCount((c) => c + 1);
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        currentTodo
      ) {
        e.preventDefault();
        void handleDelete(currentTodo.id);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isActive,
    isAnyEditing,
    trimmedQuery,
    visibleTodos,
    selectedIndex,
    todos,
    handleToggleComplete,
    handleDelete,
    applyActiveReorder,
  ]);

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]">
      {/* Quick-add folio entry */}
      <form
        onSubmit={handleAddSubmit}
        className="min-w-0 px-4 pt-2 pb-1.5"
        noValidate
      >
        <div className="group-card p-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <label htmlFor={titleInputId} className="sr-only">
              New todo title
            </label>
            <Input
              ref={titleInputRef}
              id={titleInputId}
              name="title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleInvalid) {
                  setTitleInvalid(false);
                  setError(null);
                }
              }}
              onKeyDown={handleTitleKeyDown}
              placeholder="Record a task… (N)"
              enterKeyHint="done"
              aria-invalid={titleInvalid}
              required
              className="min-w-0 flex-1"
            />
            <Button type="submit" size="default" disabled={submitting} className="shrink-0">
              <PlusIcon className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>

          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
            <fieldset className="flex items-center gap-1.5">
              <legend className="sr-only">Priority</legend>
              {PRIORITY_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  data-priority={opt.value}
                  data-selected={priority === opt.value}
                  className="priority-choice"
                >
                  <input
                    type="radio"
                    name={priorityGroupName}
                    value={opt.value}
                    checked={priority === opt.value}
                    onChange={() => setPriority(opt.value)}
                    className="sr-only"
                  />
                  {opt.label}
                </label>
              ))}
            </fieldset>

            <div className="flex items-center gap-1">
              <label htmlFor={dueInputId} className="sr-only">
                Due date
              </label>
              <input
                id={dueInputId}
                name="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                aria-label="Due date"
                className="tabular-nums h-7 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-[0.75rem] text-[var(--text-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60"
              />
              {dueDate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear due date"
                  onClick={() => setDueDate("")}
                >
                  <CloseIcon className="h-3 w-3" />
                </Button>
              )}
            </div>

            <div>
              <label htmlFor={recurringId} className="sr-only">
                Repeat
              </label>
              <select
                id={recurringId}
                aria-label="Repeat"
                value={recurring}
                onChange={(e) =>
                  setRecurring(e.target.value as "" | RecurringInterval)
                }
                className="h-7 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-[0.75rem] text-[var(--text-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60"
              >
                {RECURRING_OPTIONS.map((opt) => (
                  <option key={opt.value || "none"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[74px] flex-1">
              <label htmlFor={tagInputId} className="sr-only">
                Tag
              </label>
              <Input
                id={tagInputId}
                name="tag"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Tag"
                className="h-7 px-2 text-[0.75rem]"
              />
            </div>
          </div>
        </div>
      </form>

      {/* Quiet inline filter & count row */}
      <div className="flex items-center justify-between px-4 pt-1 pb-1.5 text-[0.78125rem] leading-[1.35] tracking-[0.005em]">
        <div className="flex items-center gap-1">
          {(["all", "active", "done"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={cn(
                "cursor-pointer rounded-full px-2.5 py-0.5 text-[0.78125rem] font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                filter === tab
                  ? "bg-[var(--accent-soft)] text-[var(--accent-bright)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <span className="tabular-nums text-[var(--text-muted)]/85">
          {activeCount} open · {todos.length}
        </span>
      </div>

      {error && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 mb-1.5 rounded-lg border border-[var(--wax-border)] bg-[var(--wax-soft)] px-3 py-1.5 text-[0.8125rem] text-[var(--wax)]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="px-4 pt-1.5 pb-5" aria-busy="true">
          <div className="group-card skeleton-slip divide-y divide-[var(--row-divider)]">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="flex items-start gap-2.5 p-3">
                <div className="mt-0.5 h-4 w-4 rounded bg-[var(--bg-subtle)]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-3/4 rounded bg-[var(--bg-subtle)]" />
                  <div className="flex gap-2">
                    <div className="h-3 w-10 rounded bg-[var(--bg-subtle)]" />
                    <div className="h-3 w-14 rounded bg-[var(--bg-subtle)]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : visibleTodos.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="group-card mb-3.5 inline-flex h-12 w-12 items-center justify-center text-[var(--accent-bright)]">
            {trimmedQuery ? (
              <SearchLoupeIcon className="h-5 w-5" />
            ) : (
              <LedgerTabIcon className="h-5 w-5" />
            )}
          </div>
          <p className="font-serif text-[1.0625rem] font-semibold leading-[1.25] tracking-[-0.014em] text-[var(--text-primary)]">
            {trimmedQuery
              ? "No matching tasks"
              : todos.length === 0
                ? "The ledger is open"
                : `No ${filter} tasks`}
          </p>
          <p className="mt-1 max-w-[270px] text-[0.78125rem] leading-[1.45] text-[var(--text-muted)]">
            {trimmedQuery
              ? `No tasks matched "${trimmedQuery}".`
              : todos.length === 0
                ? "Press N or jot a task above with an optional priority, due date, repeat, or tag."
                : "Switch filters above to review your other tasks."}
          </p>
        </div>
      ) : (
        <ScrollArea className="min-h-0 min-w-0 flex-1">
          <div className="min-w-0 px-4 pt-1.5 pb-5">
            {/* Unified elevated ledger group */}
            <div
              role="listbox"
              aria-label="Todo list"
              className="group-card min-w-0"
            >
              <AnimatePresence initial={false}>
                {visibleTodos.map((todo, index) => (
                  <TodoItem
                    key={todo.id}
                    todo={todo}
                    isSelected={index === selectedIndex}
                    editTriggerCount={editTriggerCount}
                    canReorder={
                      !todo.completed && !trimmedQuery && filter !== "done"
                    }
                    isDragTarget={
                      dragTargetId === todo.id && draggedTodoId !== todo.id
                    }
                    onSelect={() => setSelectedIndex(index)}
                    onEditingChange={setIsAnyEditing}
                    onToggleComplete={handleToggleComplete}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                    onAddSubtask={handleAddSubtask}
                    onToggleSubtask={handleToggleSubtask}
                    onDeleteSubtask={handleDeleteSubtask}
                    onDragStart={(id) => setDraggedTodoId(id)}
                    onDragOverItem={(id) => setDragTargetId(id)}
                    onDropOnItem={handleDropOnItem}
                    onDragEnd={() => {
                      setDraggedTodoId(null);
                      setDragTargetId(null);
                    }}
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>
        </ScrollArea>
      )}
    </section>
  );
}
