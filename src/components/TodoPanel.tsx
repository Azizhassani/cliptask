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
import { CheckSquare, Plus, X } from "lucide-react";
import { PRIORITY_OPTIONS, TodoItem } from "@/components/TodoItem";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  addTodo,
  deleteTodo,
  listTodos,
  toggleComplete,
  updateTodo,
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
}

export function TodoPanel({ isActive, resetSignal }: TodoPanelProps) {
  const titleInputId = useId();
  const dueInputId = useId();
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

  const [title, setTitle] = useState("");
  const [titleInvalid, setTitleInvalid] = useState(false);
  const [priority, setPriority] = useState<TodoPriority>(2);
  const [dueDate, setDueDate] = useState("");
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
        tag: tag.trim() || null,
      });
      setTitle("");
      setTitleInvalid(false);
      setPriority(2);
      setDueDate("");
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

  useEffect(() => {
    setSelectedIndex(0);
  }, [resetSignal, filter]);

  useEffect(() => {
    if (filteredTodos.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= filteredTodos.length) {
      setSelectedIndex(filteredTodos.length - 1);
    }
  }, [filteredTodos.length, selectedIndex]);

  useEffect(() => {
    if (!isActive || isAnyEditing) return;

    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        titleInputRef.current?.focus();
        return;
      }

      if (filteredTodos.length === 0) return;
      const currentTodo = filteredTodos[selectedIndex];

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          Math.min(prev + 1, filteredTodos.length - 1),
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
    filteredTodos,
    selectedIndex,
    handleToggleComplete,
    handleDelete,
  ]);

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <form
        onSubmit={handleAddSubmit}
        className="border-b border-white/[0.06] bg-[#151720]/40 px-4 py-3"
        noValidate
      >
        <div className="flex items-center gap-2">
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
            placeholder="Add a task…"
            enterKeyHint="done"
            aria-invalid={titleInvalid}
            required
          />
          <Button type="submit" size="default" disabled={submitting}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <fieldset className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0a0b0f] p-0.5">
            <legend className="sr-only">Priority</legend>
            {PRIORITY_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={cn(
                  "cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                  priority === opt.value
                    ? "bg-[#8b5cf6]/25 text-[#f3f4f6] ring-1 ring-[#8b5cf6]/45"
                    : "text-[#8e93a4] hover:text-[#f3f4f6]",
                )}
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
              className="h-7 rounded-lg border border-white/10 bg-[#0a0b0f] px-2 text-[11px] text-[#f3f4f6] focus-visible:border-[#8b5cf6]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6]"
            />
            {dueDate && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear due date"
                onClick={() => setDueDate("")}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>

          <div className="min-w-[90px] flex-1">
            <label htmlFor={tagInputId} className="sr-only">
              Tag
            </label>
            <Input
              id={tagInputId}
              name="tag"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Tag"
              className="h-7 px-2.5 text-[11px]"
            />
          </div>
        </div>
      </form>

      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2">
        <div className="flex items-center gap-1">
          {(["all", "active", "done"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors",
                filter === tab
                  ? "bg-[#8b5cf6]/20 text-[#a78bfa]"
                  : "text-[#8e93a4] hover:bg-white/[0.05] hover:text-[#f3f4f6]",
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <Badge variant="secondary">
          {activeCount} open / {todos.length}
        </Badge>
      </div>

      {error && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 flex-col gap-2.5 p-4" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="skeleton-pulse rounded-xl border border-white/[0.06] bg-[#151720]/70 p-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 h-[18px] w-[18px] rounded-md bg-white/[0.08]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-3/4 rounded bg-white/[0.08]" />
                  <div className="flex gap-1.5">
                    <div className="h-4 w-12 rounded-md bg-white/[0.06]" />
                    <div className="h-4 w-16 rounded-md bg-white/[0.05]" />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filteredTodos.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="relative mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#8b5cf6]/30 bg-[#151720]/90 text-[#a78bfa] shadow-[0_0_28px_rgba(139,92,246,0.22)]">
            <CheckSquare className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-[#f3f4f6]">
            {todos.length === 0
              ? "No tasks yet"
              : `No ${filter} tasks`}
          </p>
          <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-[#8e93a4]">
            {todos.length === 0
              ? "Press N or add a task above with an optional priority, due date, or tag."
              : "Switch filters above to see your other tasks."}
          </p>
        </div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <div
            role="listbox"
            aria-label="Todo list"
            className="flex flex-col gap-2.5 p-4"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {filteredTodos.map((todo, index) => (
                <TodoItem
                  key={todo.id}
                  todo={todo}
                  isSelected={index === selectedIndex}
                  editTriggerCount={editTriggerCount}
                  onSelect={() => setSelectedIndex(index)}
                  onEditingChange={setIsAnyEditing}
                  onToggleComplete={handleToggleComplete}
                  onUpdate={handleUpdate}
                  onDelete={handleDelete}
                />
              ))}
            </AnimatePresence>
          </div>
        </ScrollArea>
      )}
    </section>
  );
}
