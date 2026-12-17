import type { Ionicons } from "@expo/vector-icons";
import type {
  TodoItem,
  TodoListColor,
  TodoSmartView,
} from "@kiroku/shared/schemas/todo";

export const LIST_COLOR_HEX: Record<TodoListColor, string> = {
  sky: "#0ea5e9",
  amber: "#f59e0b",
  sage: "#10b981",
  coral: "#f97316",
  violet: "#8b5cf6",
  teal: "#14b8a6",
  rose: "#f43f5e",
  slate: "#64748b",
};

export interface SmartViewConfig {
  icon: keyof typeof Ionicons.glyphMap;
  id: TodoSmartView;
  label: string;
}

export const SMART_VIEWS: readonly SmartViewConfig[] = [
  { id: "today", label: "Today", icon: "star-outline" },
  { id: "upcoming", label: "Upcoming", icon: "calendar-outline" },
  { id: "anytime", label: "All Open", icon: "layers-outline" },
  { id: "inbox", label: "Inbox", icon: "file-tray-outline" },
  { id: "logbook", label: "Logbook", icon: "checkmark-done-outline" },
];

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayIsoDate(): string {
  return toIsoDate(new Date());
}

export function getTomorrowIsoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toIsoDate(d);
}

export function getEndOfWeekIsoDate(): string {
  const d = new Date();
  const day = d.getDay();
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  d.setDate(d.getDate() + daysUntilSunday);
  return toIsoDate(d);
}

export function getEndOfMonthIsoDate(): string {
  const d = new Date();
  return toIsoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function parseIsoDateLocal(isoDate: string): Date | null {
  const parts = isoDate.split("-");
  if (parts.length !== 3) {
    return null;
  }
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
    return null;
  }
  return new Date(year, month - 1, day);
}

export function formatShortDate(isoDate: string): string {
  const date = parseIsoDateLocal(isoDate);
  if (!date) {
    return isoDate;
  }
  const today = getTodayIsoDate();
  const tomorrow = getTomorrowIsoDate();
  if (isoDate === today) {
    return "Today";
  }
  if (isoDate === tomorrow) {
    return "Tomorrow";
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function getDeadlineBadge(
  deadline: string | null
): { isOverdue: boolean; isUrgent: boolean; label: string } | null {
  if (!deadline) {
    return null;
  }
  const target = parseIsoDateLocal(deadline);
  const now = parseIsoDateLocal(getTodayIsoDate());
  if (!(target && now)) {
    return null;
  }
  const diffDays = Math.round(
    (target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) {
    return {
      label: `${Math.abs(diffDays)}d overdue`,
      isOverdue: true,
      isUrgent: true,
    };
  }
  if (diffDays === 0) {
    return { label: "Due today", isOverdue: false, isUrgent: true };
  }
  if (diffDays === 1) {
    return { label: "1d left", isOverdue: false, isUrgent: true };
  }
  if (diffDays <= 5) {
    return { label: `${diffDays}d left`, isOverdue: false, isUrgent: false };
  }
  return {
    label: formatShortDate(deadline),
    isOverdue: false,
    isUrgent: false,
  };
}

export function isTodoDueToday(item: TodoItem, todayIso: string): boolean {
  if (item.status !== "open") {
    return false;
  }
  if (item.scheduledDate && item.scheduledDate <= todayIso) {
    return true;
  }
  if (item.deadline && item.deadline <= todayIso) {
    return true;
  }
  return false;
}

export function matchesSmartView(
  item: TodoItem,
  view: TodoSmartView,
  todayIso: string
): boolean {
  if (view === "logbook") {
    return item.status === "completed" || item.status === "canceled";
  }
  if (item.status !== "open") {
    return false;
  }
  if (view === "inbox") {
    return !(item.listId || item.deadline);
  }
  if (view === "today") {
    return isTodoDueToday(item, todayIso);
  }
  if (view === "upcoming") {
    return Boolean(
      (item.deadline && item.deadline > todayIso) ||
        (item.scheduledDate && item.scheduledDate > todayIso)
    );
  }
  if (view === "anytime") {
    return true;
  }
  return false;
}
