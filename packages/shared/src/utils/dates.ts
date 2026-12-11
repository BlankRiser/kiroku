import type { DateFilterPreset } from "../schemas/memo";

const MONTH_DAY_YEAR_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

const TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

const FULL_DATETIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function getLocalDayKey(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "unknown";
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDateGroupLabel(
  dayKey: string,
  referenceDate: Date = new Date()
): string {
  if (dayKey === "unknown") {
    return "Unknown date";
  }

  const todayKey = getLocalDayKey(referenceDate.toISOString());
  if (dayKey === todayKey) {
    return "Today";
  }

  const yesterday = new Date(referenceDate);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDayKey(yesterday.toISOString());
  if (dayKey === yesterdayKey) {
    return "Yesterday";
  }

  const parts = dayKey.split("-").map(Number);
  const [year, month, day] = parts;
  if (!(year && month && day)) {
    return dayKey;
  }

  return MONTH_DAY_YEAR_FORMATTER.format(new Date(year, month - 1, day));
}

export function formatMemoTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return TIME_FORMATTER.format(date);
}

export function formatMemoFullDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return FULL_DATETIME_FORMATTER.format(date);
}

function startOfLocalDay(date: Date): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    0,
    0,
    0,
    0
  );
}

function endOfLocalDay(date: Date): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999
  );
}

export function getDateRangeForPreset(
  preset: DateFilterPreset,
  customFrom?: string,
  customTo?: string,
  now: Date = new Date()
): { dateFrom?: string; dateTo?: string } {
  if (preset === "all") {
    return {};
  }

  if (preset === "today") {
    return {
      dateFrom: startOfLocalDay(now).toISOString(),
      dateTo: endOfLocalDay(now).toISOString(),
    };
  }

  if (preset === "yesterday") {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    return {
      dateFrom: startOfLocalDay(yesterday).toISOString(),
      dateTo: endOfLocalDay(yesterday).toISOString(),
    };
  }

  if (preset === "week") {
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 6);
    return {
      dateFrom: startOfLocalDay(weekStart).toISOString(),
      dateTo: endOfLocalDay(now).toISOString(),
    };
  }

  if (preset === "month") {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      dateFrom: startOfLocalDay(monthStart).toISOString(),
      dateTo: endOfLocalDay(now).toISOString(),
    };
  }

  const result: { dateFrom?: string; dateTo?: string } = {};
  if (customFrom) {
    const parsedFrom = new Date(`${customFrom}T00:00:00`);
    if (!Number.isNaN(parsedFrom.getTime())) {
      result.dateFrom = startOfLocalDay(parsedFrom).toISOString();
    }
  }
  if (customTo) {
    const parsedTo = new Date(`${customTo}T00:00:00`);
    if (!Number.isNaN(parsedTo.getTime())) {
      result.dateTo = endOfLocalDay(parsedTo).toISOString();
    }
  }
  return result;
}
