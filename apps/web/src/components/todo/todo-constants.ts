import type {
  TodoItem,
  TodoListColor,
  TodoSmartView,
} from "@kiroku/shared/schemas/todo";
import {
  Archive,
  BookCheck,
  CalendarRange,
  Inbox,
  Layers,
  Star,
} from "lucide-react";

export const TODO_LIST_COLOR_META: Record<
  TodoListColor,
  {
    bgClass: string;
    dotClass: string;
    label: string;
    ringClass: string;
    strokeColor: string;
    textClass: string;
  }
> = {
  sky: {
    label: "Sky",
    dotClass: "bg-sky-500",
    textClass: "text-sky-600 dark:text-sky-400",
    bgClass: "bg-sky-500/12",
    ringClass: "ring-sky-500/30",
    strokeColor: "#0ea5e9",
  },
  amber: {
    label: "Amber",
    dotClass: "bg-amber-500",
    textClass: "text-amber-600 dark:text-amber-400",
    bgClass: "bg-amber-500/12",
    ringClass: "ring-amber-500/30",
    strokeColor: "#f59e0b",
  },
  sage: {
    label: "Sage",
    dotClass: "bg-emerald-600",
    textClass: "text-emerald-700 dark:text-emerald-400",
    bgClass: "bg-emerald-500/12",
    ringClass: "ring-emerald-500/30",
    strokeColor: "#10b981",
  },
  coral: {
    label: "Coral",
    dotClass: "bg-orange-500",
    textClass: "text-orange-600 dark:text-orange-400",
    bgClass: "bg-orange-500/12",
    ringClass: "ring-orange-500/30",
    strokeColor: "#f97316",
  },
  violet: {
    label: "Violet",
    dotClass: "bg-violet-500",
    textClass: "text-violet-600 dark:text-violet-400",
    bgClass: "bg-violet-500/12",
    ringClass: "ring-violet-500/30",
    strokeColor: "#8b5cf6",
  },
  teal: {
    label: "Teal",
    dotClass: "bg-teal-500",
    textClass: "text-teal-600 dark:text-teal-400",
    bgClass: "bg-teal-500/12",
    ringClass: "ring-teal-500/30",
    strokeColor: "#14b8a6",
  },
  rose: {
    label: "Rose",
    dotClass: "bg-rose-500",
    textClass: "text-rose-600 dark:text-rose-400",
    bgClass: "bg-rose-500/12",
    ringClass: "ring-rose-500/30",
    strokeColor: "#f43f5e",
  },
  slate: {
    label: "Slate",
    dotClass: "bg-slate-500",
    textClass: "text-slate-600 dark:text-slate-400",
    bgClass: "bg-slate-500/12",
    ringClass: "ring-slate-500/30",
    strokeColor: "#64748b",
  },
};

export interface SmartViewMeta {
  accentClass: string;
  description: string;
  icon: typeof Inbox;
  id: TodoSmartView;
  label: string;
  shortcut: string;
}

export const SMART_VIEWS: readonly SmartViewMeta[] = [
  {
    id: "inbox",
    label: "Inbox",
    description: "Quickly captured tasks waiting to be organized.",
    icon: Inbox,
    accentClass: "text-primary",
    shortcut: "1",
  },
  {
    id: "today",
    label: "Today",
    description: "Your focus for today and this evening.",
    icon: Star,
    accentClass: "text-primary",
    shortcut: "2",
  },
  {
    id: "upcoming",
    label: "Upcoming",
    description: "Scheduled tasks and deadlines on your horizon.",
    icon: CalendarRange,
    accentClass: "text-primary",
    shortcut: "3",
  },
  {
    id: "anytime",
    label: "Anytime",
    description: "Active tasks ready whenever you have time.",
    icon: Layers,
    accentClass: "text-primary",
    shortcut: "4",
  },
  {
    id: "someday",
    label: "Someday",
    description: "Ideas and tasks deferred for later.",
    icon: Archive,
    accentClass: "text-muted-foreground",
    shortcut: "5",
  },
  {
    id: "logbook",
    label: "Logbook",
    description: "Completed and canceled tasks.",
    icon: BookCheck,
    accentClass: "text-muted-foreground",
    shortcut: "6",
  },
] as const;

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
  const day = d.getDay(); // 0 = Sun, 1 = Mon...
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  d.setDate(d.getDate() + daysUntilSunday);
  return toIsoDate(d);
}

export function getEndOfMonthIsoDate(): string {
  const d = new Date();
  return toIsoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function getEndOfQuarterIsoDate(): string {
  const d = new Date();
  const quarterEndMonth = Math.floor(d.getMonth() / 3) * 3 + 3;
  return toIsoDate(new Date(d.getFullYear(), quarterEndMonth, 0));
}

export function getEndOfYearIsoDate(): string {
  const d = new Date();
  return toIsoDate(new Date(d.getFullYear(), 11, 31));
}

export interface EndDatePreset {
  getDate: () => string | null;
  id:
    | "today"
    | "tomorrow"
    | "end-of-week"
    | "end-of-month"
    | "end-of-quarter"
    | "end-of-year"
    | "custom"
    | "none";
  label: string;
}

export const END_DATE_PRESETS: readonly EndDatePreset[] = [
  { id: "today", label: "Today", getDate: getTodayIsoDate },
  { id: "tomorrow", label: "Tomorrow", getDate: getTomorrowIsoDate },
  { id: "end-of-week", label: "End of week", getDate: getEndOfWeekIsoDate },
  { id: "end-of-month", label: "End of month", getDate: getEndOfMonthIsoDate },
  {
    id: "end-of-quarter",
    label: "End of quarter",
    getDate: getEndOfQuarterIsoDate,
  },
  { id: "end-of-year", label: "End of year", getDate: getEndOfYearIsoDate },
  { id: "custom", label: "Custom", getDate: () => null },
  { id: "none", label: "No due date", getDate: () => null },
] as const;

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

export function formatSectionDateHeading(isoDate: string): string {
  const date = parseIsoDateLocal(isoDate);
  if (!date) {
    return isoDate;
  }
  const tomorrow = getTomorrowIsoDate();
  if (isoDate === tomorrow) {
    return `Tomorrow · ${date.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    })}`;
  }
  return date.toLocaleDateString(undefined, {
    weekday: "long",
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
    return {
      label: "Due today",
      isOverdue: false,
      isUrgent: true,
    };
  }
  if (diffDays === 1) {
    return {
      label: "1d left",
      isOverdue: false,
      isUrgent: true,
    };
  }
  if (diffDays <= 5) {
    return {
      label: `${diffDays}d left`,
      isOverdue: false,
      isUrgent: false,
    };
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
  if (item.whenBucket === "today" || item.whenBucket === "evening") {
    return true;
  }
  if (item.scheduledDate && item.scheduledDate <= todayIso) {
    return true;
  }
  if (item.deadline && item.deadline <= todayIso) {
    return true;
  }
  return false;
}
