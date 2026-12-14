import { insertTagOptimistic } from "@kiroku/query-collections/mutations/memo-mutations";
import {
  getTagBadgePresentation,
  type TagColor,
} from "@kiroku/shared/constants/tags";
import type { TagItem } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import { Input } from "@kiroku/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@kiroku/ui/components/popover";
import { cn } from "@kiroku/ui/lib/utils";
import { useLiveQuery } from "@tanstack/react-db";
import { ArrowLeft, Check, Hash, Minus, Palette, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { TagColorSelector } from "@/components/tags/tag-color-picker";
import { tagsCollection } from "@/lib/collections";

interface TagPickerPopoverProps {
  align?: "start" | "end";
  indeterminateTagIds?: readonly string[];
  onChange: (nextTagIds: string[]) => void;
  selectedTagIds: readonly string[];
  side?: "top" | "bottom";
  trigger: React.ReactElement;
}

function getTagAriaChecked(
  selected: boolean,
  indeterminate: boolean
): boolean | "mixed" {
  if (selected) {
    return true;
  }
  return indeterminate ? "mixed" : false;
}

function renderTagSelectionIcon(selected: boolean, indeterminate: boolean) {
  if (selected) {
    return <Check className="size-3.5 shrink-0 text-primary" />;
  }
  if (indeterminate) {
    return <Minus className="size-3.5 shrink-0 text-muted-foreground" />;
  }
  return null;
}

export function TagPickerPopover({
  selectedTagIds,
  indeterminateTagIds = [],
  onChange,
  trigger,
  align = "start",
  side = "bottom",
}: TagPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"list" | "create">("list");
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<TagColor>("sage");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const { data: tags = [] } = useLiveQuery((q) =>
    q.from({ tag: tagsCollection }).orderBy(({ tag }) => tag.name, "asc")
  );

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return tags;
    }
    return tags.filter((tag) => tag.name.toLowerCase().includes(q));
  }, [query, tags]);

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return tags.some((tag) => tag.name.toLowerCase() === q);
  }, [query, tags]);

  const toggleTag = useCallback(
    (tagId: string) => {
      const exists = selectedTagIds.includes(tagId);
      const next = exists
        ? selectedTagIds.filter((id) => id !== tagId)
        : [...selectedTagIds, tagId];
      onChange(next);
    },
    [onChange, selectedTagIds]
  );

  const commitNewTag = useCallback(
    (nameToCreate: string, colorToUse: TagColor) => {
      const trimmed = nameToCreate.trim();
      if (!trimmed) {
        return;
      }
      const existing = tags.find(
        (tag) => tag.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (existing) {
        if (!selectedTagIds.includes(existing.id)) {
          onChange([...selectedTagIds, existing.id]);
        }
      } else {
        const { tag } = insertTagOptimistic(tagsCollection, {
          name: trimmed,
          color: colorToUse,
        });
        onChange([...selectedTagIds, tag.id]);
      }
      setQuery("");
      setNewName("");
      setNewColor("sage");
      setMode("list");
      setHighlightedIndex(0);
    },
    [onChange, selectedTagIds, tags]
  );

  const handleOpenCreateView = useCallback(() => {
    setNewName(query.trim());
    setMode("create");
  }, [query]);

  const handleBackToList = useCallback(() => {
    setMode("list");
  }, []);

  const handleCreateSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      commitNewTag(newName, newColor);
    },
    [commitNewTag, newColor, newName]
  );

  const handleQueryChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setQuery(event.target.value);
      setHighlightedIndex(0);
    },
    []
  );

  const handleNewNameChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setNewName(event.target.value);
    },
    []
  );

  const handleArrowNavigation = useCallback(
    (direction: 1 | -1, totalItems: number) => {
      if (totalItems <= 0) {
        return;
      }
      setHighlightedIndex(
        (prev) => (prev + direction + totalItems) % totalItems
      );
    },
    []
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      const canCreate = !exactMatchExists && query.trim().length > 0;
      const totalItems = filteredTags.length + (canCreate ? 1 : 0);

      if (event.key === "ArrowDown") {
        event.preventDefault();
        handleArrowNavigation(1, totalItems);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        handleArrowNavigation(-1, totalItems);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        const picked = filteredTags[highlightedIndex];
        if (picked) {
          toggleTag(picked.id);
        } else if (canCreate) {
          commitNewTag(query, newColor);
        }
        return;
      }
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    },
    [
      commitNewTag,
      exactMatchExists,
      filteredTags,
      handleArrowNavigation,
      highlightedIndex,
      newColor,
      query,
      toggleTag,
    ]
  );

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      setNewName("");
      setMode("list");
      setHighlightedIndex(0);
    }
  }, []);

  const handleTagClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { tagId } = event.currentTarget.dataset;
      if (tagId) {
        toggleTag(tagId);
      }
    },
    [toggleTag]
  );

  const handleTagMouseEnter = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const index = Number(event.currentTarget.dataset.index);
      if (!Number.isNaN(index)) {
        setHighlightedIndex(index);
      }
    },
    []
  );

  const handleQuickCreateClick = useCallback(() => {
    commitNewTag(query, newColor);
  }, [commitNewTag, newColor, query]);

  const showCreateAction = !exactMatchExists && query.trim().length > 0;

  return (
    <Popover onOpenChange={handleOpenChange} open={open}>
      <PopoverTrigger render={trigger} />
      <PopoverContent
        align={align}
        className={cn("p-2.5", mode === "create" ? "w-76" : "w-68")}
        side={side}
      >
        {mode === "create" ? (
          <form className="space-y-3" onSubmit={handleCreateSubmit}>
            <div className="flex items-center justify-start">
              <button
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
                onClick={handleBackToList}
                type="button"
              >
                <ArrowLeft className="size-3.5" />
                <span>Back</span>
              </button>
            </div>

            <Input
              aria-label="New tag name"
              autoFocus
              className="h-8 text-xs"
              onChange={handleNewNameChange}
              placeholder="Tag name..."
              value={newName}
            />

            <TagColorSelector inline onChange={setNewColor} value={newColor} />

            <div className="flex justify-end gap-1.5 border-border/60 border-t pt-2">
              <Button
                onClick={handleBackToList}
                size="xs"
                type="button"
                variant="ghost"
              >
                Cancel
              </Button>
              <Button disabled={!newName.trim()} size="xs" type="submit">
                Create tag
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-input bg-background px-2.5 py-1.5 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
              <Hash className="size-3.5 shrink-0 text-muted-foreground" />
              <input
                aria-label="Search or create tag"
                autoFocus
                className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                onChange={handleQueryChange}
                onKeyDown={handleKeyDown}
                placeholder="Search or create tag..."
                type="text"
                value={query}
              />
            </div>

            <div className="max-h-48 space-y-0.5 overflow-y-auto">
              {filteredTags.map((tag: TagItem, index) => {
                const selected = selectedTagIds.includes(tag.id);
                const indeterminate =
                  !selected && indeterminateTagIds.includes(tag.id);
                const presentation = getTagBadgePresentation(tag.color);
                const isHighlighted = index === highlightedIndex;
                return (
                  <button
                    aria-checked={getTagAriaChecked(selected, indeterminate)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-xs transition-colors",
                      isHighlighted ? "bg-muted" : "hover:bg-muted/70"
                    )}
                    data-index={index}
                    data-tag-id={tag.id}
                    key={tag.id}
                    onClick={handleTagClick}
                    onMouseEnter={handleTagMouseEnter}
                    role="menuitemcheckbox"
                    type="button"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          presentation.dotClass
                        )}
                        style={
                          presentation.dotColor
                            ? { backgroundColor: presentation.dotColor }
                            : undefined
                        }
                      />
                      <span className="truncate font-medium text-foreground">
                        {tag.name}
                      </span>
                    </span>
                    {renderTagSelectionIcon(selected, indeterminate)}
                  </button>
                );
              })}

              {filteredTags.length === 0 && !query.trim() ? (
                <p className="px-2 py-3 text-center text-muted-foreground text-xs">
                  No tags yet. Type a name or create one below.
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5 border-border border-t pt-2">
              {showCreateAction ? (
                <Button
                  className="min-w-0 flex-1 justify-start"
                  onClick={handleQuickCreateClick}
                  size="xs"
                  type="button"
                  variant="secondary"
                >
                  <Plus className="size-3.5 shrink-0" />
                  <span className="truncate">
                    Create &ldquo;{query.trim()}&rdquo;
                  </span>
                </Button>
              ) : null}
              <Button
                className={
                  showCreateAction ? "shrink-0" : "w-full justify-start"
                }
                onClick={handleOpenCreateView}
                size="xs"
                type="button"
                variant="outline"
              >
                <Palette className="size-3.5" />
                <span>
                  {showCreateAction ? "Pick color" : "New tag with color"}
                </span>
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
