export function dateInputValueToDueAt(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parts = trimmed.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return null;
  }
  const [year, month, day] = parts;
  return new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
}

export function dueAtToDateInputValue(dueAt: number | null): string {
  if (dueAt == null) return "";
  const d = new Date(dueAt);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDueDate(
  dueAt: number,
  completed: boolean,
): { label: string; isOverdue: boolean; isToday: boolean } {
  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0,
  ).getTime();

  const d = new Date(dueAt);
  const dueStart = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    0,
    0,
    0,
    0,
  ).getTime();

  const dayDiff = Math.round((dueStart - todayStart) / 86_400_000);
  if (dayDiff < 0) {
    const formatted = d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    return {
      label: completed ? formatted : `Overdue (${formatted})`,
      isOverdue: !completed,
      isToday: false,
    };
  }
  if (dayDiff === 0) {
    return { label: "Today", isOverdue: false, isToday: true };
  }
  if (dayDiff === 1) {
    return { label: "Tomorrow", isOverdue: false, isToday: false };
  }

  return {
    label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    isOverdue: false,
    isToday: false,
  };
}
