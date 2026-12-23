import type { MemoStatus } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@kiroku/ui/components/popover";
import { cn } from "@kiroku/ui/lib/utils";
import {
  Archive,
  ArrowUp,
  Check,
  CheckSquare,
  Hash,
  Layers,
  Lock,
  LockOpen,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useState } from "react";

import { TagPickerPopover } from "@/components/tags/tag-picker-popover";
import { useMemoWorkspace } from "@/hooks/use-memo-workspace";

const VIEW_STATUS_OPTIONS: readonly {
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  id: MemoStatus;
  label: string;
}[] = [
  {
    id: "active",
    label: "Timeline",
    description: "Active timeline memos",
    icon: Layers,
  },
  {
    id: "archived",
    label: "Archive",
    description: "Hidden from timeline",
    icon: Archive,
  },
  {
    id: "trashed",
    label: "Trash",
    description: "Soft-deleted memos",
    icon: Trash2,
  },
];

interface MemoFloatingDockProps {
  areAllSelectedPrivate: boolean;
  batchCommonTagIds: readonly string[];
  batchPartialTagIds: readonly string[];
  isBatchMode: boolean;
  isScrolledDown: boolean;
  isSignedIn: boolean;
  onBatchClear: () => void;
  onBatchDelete: () => void;
  onBatchSelectAll: () => void;
  onBatchSetPrivacy: (isPrivate: boolean) => Promise<void>;
  onBatchTagsChange: (nextTagIds: string[]) => void;
  onScrollToTop: () => void;
  onToggleBatchMode: () => void;
  selectedCount: number;
  totalSelectableCount: number;
}

function DockMenuFab({
  onSelectStatus,
  onToggleBatchMode,
  viewStatus,
}: {
  onSelectStatus: (status: MemoStatus) => void;
  onToggleBatchMode: () => void;
  viewStatus: MemoStatus;
}) {
  const [open, setOpen] = useState(false);

  const activeOption =
    VIEW_STATUS_OPTIONS.find((opt) => opt.id === viewStatus) ??
    VIEW_STATUS_OPTIONS[0];
  const ActiveIcon = activeOption.icon;

  const handleOptionClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { statusId } = event.currentTarget.dataset;
      if (
        statusId === "active" ||
        statusId === "archived" ||
        statusId === "trashed"
      ) {
        onSelectStatus(statusId);
        setOpen(false);
      }
    },
    [onSelectStatus]
  );

  const handleSelectModeClick = useCallback(() => {
    setOpen(false);
    onToggleBatchMode();
  }, [onToggleBatchMode]);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <Button
            aria-label={`Timeline actions (${activeOption.label})`}
            className={cn(
              "size-10 rounded-full border shadow-md transition-all duration-150",
              viewStatus === "active"
                ? "border-border/80 bg-card text-foreground hover:bg-muted/80"
                : "border-primary/40 bg-card text-primary hover:bg-primary/10 hover:text-primary"
            )}
            size="icon"
            title={`Timeline actions (${activeOption.label})`}
            type="button"
            variant="ghost"
          />
        }
      >
        <ActiveIcon className="size-4" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-60 p-1.5"
        side="top"
        sideOffset={8}
      >
        <p className="px-2.5 pt-1 pb-1 font-medium text-[11px] text-muted-foreground uppercase tracking-wider">
          View
        </p>
        <div className="space-y-0.5">
          {VIEW_STATUS_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = viewStatus === option.id;
            return (
              <button
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                  isSelected
                    ? "bg-primary/10 text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                data-status-id={option.id}
                key={option.id}
                onClick={handleOptionClick}
                type="button"
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className={cn(
                      "size-3.5",
                      isSelected ? "text-primary" : "text-muted-foreground"
                    )}
                  />
                  <div>
                    <p className="font-medium leading-none">{option.label}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground leading-none">
                      {option.description}
                    </p>
                  </div>
                </div>
                {isSelected ? (
                  <Check className="size-3.5 text-primary" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="my-1.5 h-px bg-border/70" />

        <button
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
          onClick={handleSelectModeClick}
          type="button"
        >
          <CheckSquare className="size-3.5 text-muted-foreground" />
          <div>
            <p className="font-medium text-foreground leading-none">
              Select memos
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground leading-none">
              Batch tag, privacy, or delete
            </p>
          </div>
        </button>
      </PopoverContent>
    </Popover>
  );
}

function DockBatchControls({
  areAllSelected,
  areAllSelectedPrivate,
  batchCommonTagIds,
  batchPartialTagIds,
  isSignedIn,
  onBatchClear,
  onBatchDelete,
  onBatchTagsChange,
  onToggleBatchMode,
  onTogglePrivacy,
  onToggleSelectAll,
  selectedCount,
  totalSelectableCount,
}: {
  areAllSelected: boolean;
  areAllSelectedPrivate: boolean;
  batchCommonTagIds: readonly string[];
  batchPartialTagIds: readonly string[];
  isSignedIn: boolean;
  onBatchClear: () => void;
  onBatchDelete: () => void;
  onBatchTagsChange: (nextTagIds: string[]) => void;
  onToggleBatchMode: () => void;
  onTogglePrivacy: () => void;
  onToggleSelectAll: () => void;
  selectedCount: number;
  totalSelectableCount: number;
}) {
  return (
    <>
      <span className="px-2 font-medium text-foreground text-xs tabular-nums">
        {selectedCount} selected
      </span>
      <Button
        className="h-8 rounded-full px-2.5 text-xs"
        disabled={totalSelectableCount === 0}
        onClick={onToggleSelectAll}
        size="xs"
        type="button"
        variant="ghost"
      >
        {areAllSelected ? "Deselect all" : "Select all"}
      </Button>

      {selectedCount > 0 ? (
        <>
          {areAllSelected ? null : (
            <Button
              className="h-8 rounded-full px-2.5 text-xs"
              onClick={onBatchClear}
              size="xs"
              type="button"
              variant="ghost"
            >
              Clear
            </Button>
          )}

          <TagPickerPopover
            align="end"
            indeterminateTagIds={batchPartialTagIds}
            onChange={onBatchTagsChange}
            selectedTagIds={batchCommonTagIds}
            side="top"
            trigger={
              <Button
                className="h-8 gap-1 rounded-full px-2.5 text-xs"
                size="xs"
                type="button"
                variant="secondary"
              >
                <Hash className="size-3" />
                <span>Tag</span>
              </Button>
            }
          />

          {isSignedIn ? (
            <Button
              aria-label={
                areAllSelectedPrivate
                  ? "Make selected memos public"
                  : "Make selected memos private"
              }
              aria-pressed={areAllSelectedPrivate}
              className={cn(
                "h-8 gap-1 rounded-full px-2.5 text-xs",
                areAllSelectedPrivate &&
                  "bg-primary/12 text-primary hover:bg-primary/18 hover:text-primary"
              )}
              onClick={onTogglePrivacy}
              size="xs"
              type="button"
              variant="secondary"
            >
              {areAllSelectedPrivate ? (
                <>
                  <LockOpen className="size-3" />
                  <span className="hidden sm:inline">Make public</span>
                </>
              ) : (
                <>
                  <Lock className="size-3" />
                  <span className="hidden sm:inline">Make private</span>
                </>
              )}
            </Button>
          ) : null}

          <Button
            className="h-8 gap-1 rounded-full px-2.5 text-destructive text-xs hover:bg-destructive/10 hover:text-destructive"
            onClick={onBatchDelete}
            size="xs"
            type="button"
            variant="ghost"
          >
            <Trash2 className="size-3" />
            <span>Delete</span>
          </Button>
        </>
      ) : null}

      <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border/80" />

      <Button
        aria-label="Done selecting"
        className="h-8 gap-1 rounded-full px-2.5 text-xs"
        onClick={onToggleBatchMode}
        size="xs"
        type="button"
        variant="ghost"
      >
        <X className="size-3.5" />
        <span>Done</span>
      </Button>
    </>
  );
}

export function MemoFloatingDock({
  areAllSelectedPrivate,
  batchCommonTagIds,
  batchPartialTagIds,
  isBatchMode,
  isScrolledDown,
  isSignedIn,
  onBatchClear,
  onBatchDelete,
  onBatchSelectAll,
  onBatchSetPrivacy,
  onBatchTagsChange,
  onScrollToTop,
  onToggleBatchMode,
  selectedCount,
  totalSelectableCount,
}: MemoFloatingDockProps) {
  const { setViewStatus, viewStatus } = useMemoWorkspace();

  const handleToggleSelectedPrivacy = useCallback(() => {
    onBatchSetPrivacy(!areAllSelectedPrivate).catch(() => undefined);
  }, [areAllSelectedPrivate, onBatchSetPrivacy]);

  const areAllSelected =
    totalSelectableCount > 0 && selectedCount >= totalSelectableCount;

  const handleToggleSelectAll = useCallback(() => {
    if (areAllSelected) {
      onBatchClear();
    } else {
      onBatchSelectAll();
    }
  }, [areAllSelected, onBatchClear, onBatchSelectAll]);

  return (
    <div
      className={cn(
        "pointer-events-none absolute z-20 flex",
        isBatchMode
          ? "inset-x-0 bottom-4 justify-center px-3 sm:px-4"
          : "right-4 bottom-4 justify-end sm:right-6 sm:bottom-5"
      )}
    >
      {isBatchMode ? (
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full border border-border/80 bg-card px-2 py-1.5 shadow-lg transition-all duration-150">
          <DockBatchControls
            areAllSelected={areAllSelected}
            areAllSelectedPrivate={areAllSelectedPrivate}
            batchCommonTagIds={batchCommonTagIds}
            batchPartialTagIds={batchPartialTagIds}
            isSignedIn={isSignedIn}
            onBatchClear={onBatchClear}
            onBatchDelete={onBatchDelete}
            onBatchTagsChange={onBatchTagsChange}
            onToggleBatchMode={onToggleBatchMode}
            onTogglePrivacy={handleToggleSelectedPrivacy}
            onToggleSelectAll={handleToggleSelectAll}
            selectedCount={selectedCount}
            totalSelectableCount={totalSelectableCount}
          />
        </div>
      ) : (
        <div className="pointer-events-auto flex items-center gap-2">
          <Button
            aria-hidden={!isScrolledDown}
            aria-label="Scroll to top memo"
            className={cn(
              "h-10 gap-1.5 rounded-full border border-border/80 bg-card/95 px-3 text-muted-foreground shadow-lg backdrop-blur-xs transition-[opacity,transform,color] duration-180 ease-[cubic-bezier(0.23,1,0.32,1)] hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
              isScrolledDown
                ? "translate-y-0 scale-100 opacity-100"
                : "pointer-events-none translate-y-1.5 scale-95 opacity-0"
            )}
            onClick={onScrollToTop}
            size="sm"
            tabIndex={isScrolledDown ? 0 : -1}
            title="Scroll to top memo"
            type="button"
            variant="outline"
          >
            <ArrowUp className="size-3.5" />
            <span className="hidden font-medium text-xs sm:inline">Top</span>
          </Button>
          <DockMenuFab
            onSelectStatus={setViewStatus}
            onToggleBatchMode={onToggleBatchMode}
            viewStatus={viewStatus}
          />
        </div>
      )}
    </div>
  );
}
