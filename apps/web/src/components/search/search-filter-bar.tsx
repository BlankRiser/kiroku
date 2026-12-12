import type { DateFilterPreset, TagItem } from "@kiroku/shared/schemas/memo";
import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { Calendar } from "@kiroku/ui/components/calendar";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@kiroku/ui/components/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@kiroku/ui/components/popover";
import { cn } from "@kiroku/ui/lib/utils";
import {
  Calendar as CalendarIcon,
  Loader2,
  Lock,
  LockOpen,
  Search,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { TagBadge } from "@/components/tags/tag-badge";
import { useMemoWorkspace } from "@/hooks/use-memo-workspace";
import { usePrivateMemos } from "@/hooks/use-private-memos";

interface SelectedDateRange {
  from: Date | undefined;
  to?: Date | undefined;
}

const DATE_PRESETS: readonly { id: DateFilterPreset; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "custom", label: "Custom" },
];

const DAY_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDayKey(dayKey: string): Date | undefined {
  const match = DAY_KEY_REGEX.exec(dayKey);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!(year && month && day)) {
    return undefined;
  }
  return new Date(year, month - 1, day);
}

function formatDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getActiveDateLabel(
  datePreset: DateFilterPreset,
  customDateFrom: string,
  customDateTo: string
): string {
  if (datePreset === "custom" && (customDateFrom || customDateTo)) {
    if (customDateFrom && customDateTo) {
      return `${customDateFrom} to ${customDateTo}`;
    }
    return customDateFrom || customDateTo;
  }
  return (
    DATE_PRESETS.find((preset) => preset.id === datePreset)?.label ?? "All time"
  );
}

function SecondaryFilterChips({
  resultCount,
  selectedTags,
  datePreset,
  activeDateLabel,
  focusedMemoId,
  onClearFocusedMemo,
  onRemoveTag,
  onClearDatePreset,
  onClearAll,
}: {
  activeDateLabel: string;
  datePreset: DateFilterPreset;
  focusedMemoId: string | null;
  onClearAll: () => void;
  onClearDatePreset: () => void;
  onClearFocusedMemo: () => void;
  onRemoveTag: (tagId: string) => void;
  resultCount: number;
  selectedTags: readonly TagItem[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground tabular-nums">
        Showing {resultCount} {resultCount === 1 ? "memo" : "memos"}
      </span>
      {focusedMemoId ? (
        <Badge className="gap-1 pr-1" variant="secondary">
          <span>Linked memo</span>
          <button
            aria-label="Show all memos"
            className="rounded-full p-0.5 hover:bg-background"
            onClick={onClearFocusedMemo}
            type="button"
          >
            <X className="size-2.5" />
          </button>
        </Badge>
      ) : null}
      {selectedTags.map((tag) => (
        <TagBadge key={tag.id} onRemove={onRemoveTag} tag={tag} />
      ))}
      {datePreset === "all" ? null : (
        <Badge className="gap-1 pr-1" variant="secondary">
          <span>{activeDateLabel}</span>
          <button
            aria-label="Clear date filter"
            className="rounded-full p-0.5 hover:bg-background"
            onClick={onClearDatePreset}
            type="button"
          >
            <X className="size-2.5" />
          </button>
        </Badge>
      )}
      <button
        className="ml-1 text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
        onClick={onClearAll}
        type="button"
      >
        Show all memos
      </button>
    </div>
  );
}

export function SearchFilterBar({
  tagsById,
  resultCount,
  isSearching = false,
}: {
  isSearching?: boolean;
  resultCount: number;
  tagsById: ReadonlyMap<string, TagItem>;
}) {
  const {
    searchInputRef,
    searchQuery,
    setSearchQuery,
    selectedTagIds,
    toggleTagFilter,
    datePreset,
    setDatePreset,
    customDateFrom,
    setCustomDateFrom,
    customDateTo,
    setCustomDateTo,
    focusedMemoId,
    clearFocusedMemo,
    clearFilters,
  } = useMemoWorkspace();

  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const { isSignedIn, isUnlocked, toggleGlobalPrivateView } = usePrivateMemos();

  const handleTogglePrivateView = useCallback(() => {
    toggleGlobalPrivateView().catch(() => undefined);
  }, [toggleGlobalPrivateView]);

  const selectedTags = useMemo(
    () =>
      selectedTagIds
        .map((id) => tagsById.get(id))
        .filter((tag): tag is TagItem => tag !== undefined),
    [selectedTagIds, tagsById]
  );

  const customRange = useMemo<SelectedDateRange | undefined>(() => {
    const from = parseDayKey(customDateFrom);
    const to = parseDayKey(customDateTo);
    if (!(from || to)) {
      return;
    }
    return { from, to };
  }, [customDateFrom, customDateTo]);

  const activeDateLabel = getActiveDateLabel(
    datePreset,
    customDateFrom,
    customDateTo
  );

  const hasSecondaryFilters = Boolean(
    selectedTags.length > 0 || datePreset !== "all" || focusedMemoId
  );

  const handleSearchChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setSearchQuery(event.target.value);
    },
    [setSearchQuery]
  );

  const handleSearchKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInputRef.current?.blur();
        }
      }
    },
    [searchInputRef, searchQuery, setSearchQuery]
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery("");
    searchInputRef.current?.focus();
  }, [searchInputRef, setSearchQuery]);

  const handlePresetClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { presetId } = event.currentTarget.dataset;
      if (!presetId) {
        return;
      }
      const next = presetId as DateFilterPreset;
      setDatePreset(next);
      if (next !== "custom") {
        setDateMenuOpen(false);
      }
    },
    [setDatePreset]
  );

  const handleCustomRangeSelect = useCallback(
    (range: SelectedDateRange | undefined) => {
      if (!range) {
        setCustomDateFrom("");
        setCustomDateTo("");
        return;
      }
      setCustomDateFrom(range.from ? formatDayKey(range.from) : "");
      setCustomDateTo(range.to ? formatDayKey(range.to) : "");
    },
    [setCustomDateFrom, setCustomDateTo]
  );

  const handleRemoveSelectedTag = useCallback(
    (tagId: string) => {
      toggleTagFilter(tagId);
    },
    [toggleTagFilter]
  );

  const handleClearDatePreset = useCallback(() => {
    setDatePreset("all");
  }, [setDatePreset]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="h-9 min-w-48 flex-1 rounded-xl border border-border/80 bg-background/80">
          <InputGroupAddon align="inline-start">
            <Search className="size-3.5 text-muted-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Search memos"
            autoComplete="off"
            className="text-sm placeholder:text-muted-foreground/80"
            onChange={handleSearchChange}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search thoughts, links, tags..."
            ref={searchInputRef}
            role="searchbox"
            spellCheck={false}
            type="text"
            value={searchQuery}
          />
          <InputGroupAddon align="inline-end" className="gap-1.5">
            {isSearching ? (
              <Loader2
                aria-hidden="true"
                className="size-3 animate-spin text-muted-foreground"
              />
            ) : null}
            {searchQuery.trim() ? (
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {resultCount}
              </span>
            ) : null}
            {searchQuery ? (
              <InputGroupButton
                aria-label="Clear search"
                onClick={handleClearSearch}
                size="icon-xs"
              >
                <X className="size-3.5" />
              </InputGroupButton>
            ) : (
              <kbd className="hidden rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
                /
              </kbd>
            )}
          </InputGroupAddon>
        </InputGroup>

        <Popover onOpenChange={setDateMenuOpen} open={dateMenuOpen}>
          <PopoverTrigger
            render={
              <Button
                className={cn(
                  datePreset === "all"
                    ? undefined
                    : "border-primary/40 bg-accent/60 text-accent-foreground"
                )}
                size="sm"
                type="button"
                variant="outline"
              />
            }
          >
            <CalendarIcon className="size-3.5" />
            <span>{activeDateLabel}</span>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className={cn("p-2.5", datePreset === "custom" ? "w-auto" : "w-56")}
          >
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1">
                {DATE_PRESETS.map((preset) => (
                  <button
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                      datePreset === preset.id
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted"
                    )}
                    data-preset-id={preset.id}
                    key={preset.id}
                    onClick={handlePresetClick}
                    type="button"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {datePreset === "custom" ? (
                <div className="border-border border-t pt-2">
                  <Calendar
                    className="p-0"
                    mode="range"
                    onSelect={handleCustomRangeSelect}
                    selected={customRange}
                  />
                </div>
              ) : null}
            </div>
          </PopoverContent>
        </Popover>

        {isSignedIn ? (
          <Button
            aria-label={
              isUnlocked ? "Lock private memos" : "Unlock private memos"
            }
            aria-pressed={isUnlocked}
            className={cn(
              isUnlocked
                ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                : undefined
            )}
            onClick={handleTogglePrivateView}
            size="sm"
            type="button"
            variant="outline"
          >
            {isUnlocked ? (
              <LockOpen className="size-3.5" />
            ) : (
              <Lock className="size-3.5" />
            )}
            <span className="hidden sm:inline">
              {isUnlocked ? "Private: Open" : "Private"}
            </span>
          </Button>
        ) : null}
      </div>

      {hasSecondaryFilters ? (
        <SecondaryFilterChips
          activeDateLabel={activeDateLabel}
          datePreset={datePreset}
          focusedMemoId={focusedMemoId}
          onClearAll={clearFilters}
          onClearDatePreset={handleClearDatePreset}
          onClearFocusedMemo={clearFocusedMemo}
          onRemoveTag={handleRemoveSelectedTag}
          resultCount={resultCount}
          selectedTags={selectedTags}
        />
      ) : null}
    </div>
  );
}
