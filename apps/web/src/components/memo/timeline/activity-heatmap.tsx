import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { cn } from "@kiroku/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { useCallback, useMemo } from "react";

import { useMemoWorkspace } from "@/hooks/use-memo-workspace";
import { orpc } from "@/utils/orpc";

const WEEKS_TO_SHOW = 15;
const DAYS_IN_WEEK = 7;

interface HeatmapCell {
  count: number;
  dateKey: string;
  label: string;
}

function formatDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getIntensityClass(count: number, isSelected: boolean): string {
  if (isSelected) {
    return "bg-primary ring-2 ring-primary/40 ring-offset-1 ring-offset-sidebar";
  }
  if (count === 0) {
    return "bg-muted/60 hover:bg-muted";
  }
  if (count === 1) {
    return "bg-primary/25 hover:bg-primary/40";
  }
  if (count <= 3) {
    return "bg-primary/50 hover:bg-primary/65";
  }
  if (count <= 6) {
    return "bg-primary/75 hover:bg-primary/85";
  }
  return "bg-primary hover:bg-primary/90";
}

export function ActivityHeatmap() {
  const {
    customDateFrom,
    customDateTo,
    datePreset,
    setCustomDateFrom,
    setCustomDateTo,
    setDatePreset,
  } = useMemoWorkspace();

  const totalDays = WEEKS_TO_SHOW * DAYS_IN_WEEK;
  const heatmapQuery = useQuery({
    ...orpc.memos.activityHeatmap.queryOptions({
      input: { days: totalDays + 7 },
    }),
    staleTime: 60_000,
  });

  const { activeTotal, weeks } = useMemo(() => {
    const countByDate = new Map<string, number>();
    let total = 0;
    for (const item of heatmapQuery.data ?? []) {
      countByDate.set(item.date, item.count);
      total += item.count;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // Align grid so the rightmost column ends on Saturday (or includes today)
    const endOfWeek = new Date(today);
    const dayOfWeek = endOfWeek.getDay();
    const start = new Date(today);
    start.setDate(today.getDate() - ((WEEKS_TO_SHOW - 1) * 7 + dayOfWeek));

    const columns: HeatmapCell[][] = [];
    for (let w = 0; w < WEEKS_TO_SHOW; w += 1) {
      const weekCells: HeatmapCell[] = [];
      for (let d = 0; d < DAYS_IN_WEEK; d += 1) {
        const cellDate = new Date(start);
        cellDate.setDate(start.getDate() + w * 7 + d);
        if (cellDate > today) {
          continue;
        }
        const dateKey = formatDayKey(cellDate);
        const count = countByDate.get(dateKey) ?? 0;
        const label = cellDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        weekCells.push({ dateKey, count, label });
      }
      columns.push(weekCells);
    }

    return { weeks: columns, activeTotal: total };
  }, [heatmapQuery.data]);

  const selectedDay =
    datePreset === "custom" && customDateFrom && customDateFrom === customDateTo
      ? customDateFrom
      : null;

  const handleSelectDay = useCallback(
    (dateKey: string) => {
      if (selectedDay === dateKey) {
        setDatePreset("all");
        setCustomDateFrom("");
        setCustomDateTo("");
        return;
      }
      setDatePreset("custom");
      setCustomDateFrom(dateKey);
      setCustomDateTo(dateKey);
    },
    [selectedDay, setCustomDateFrom, setCustomDateTo, setDatePreset]
  );

  const handleCellClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { dateKey } = event.currentTarget.dataset;
      if (dateKey) {
        handleSelectDay(dateKey);
      }
    },
    [handleSelectDay]
  );

  return (
    <div className="space-y-2 px-2 py-1.5">
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1 font-medium">
          <Flame className="size-3 text-primary" />
          <span>Activity</span>
        </span>
        <span className="tabular-nums">{activeTotal} memos</span>
      </div>

      <div className="flex gap-1 overflow-x-auto pb-0.5">
        {weeks.map((week, weekIdx) => (
          <div
            className="flex flex-col gap-1"
            key={week[0]?.dateKey ?? weekIdx}
          >
            {week.map((cell) => {
              const isSelected = selectedDay === cell.dateKey;
              return (
                <Tooltip key={cell.dateKey}>
                  <TooltipTrigger
                    render={
                      <button
                        aria-label={`${cell.count} ${cell.count === 1 ? "memo" : "memos"} on ${cell.label}`}
                        aria-pressed={isSelected}
                        className={cn(
                          "size-2.5 rounded-[2px] transition-colors",
                          getIntensityClass(cell.count, isSelected)
                        )}
                        data-date-key={cell.dateKey}
                        onClick={handleCellClick}
                        type="button"
                      />
                    }
                  />
                  <TooltipContent className="text-[11px]" side="top">
                    {cell.count} {cell.count === 1 ? "memo" : "memos"} on{" "}
                    {cell.label}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
