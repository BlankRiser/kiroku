import {
  deleteTagOptimistic,
  insertTagOptimistic,
  updateTagOptimistic,
} from "@kiroku/query-collections/mutations/memo-mutations";
import {
  getTagBadgePresentation,
  type TagColor,
} from "@kiroku/shared/constants/tags";
import type { TagItem } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@kiroku/ui/components/dropdown-menu";
import { Input } from "@kiroku/ui/components/input";
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarInput,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@kiroku/ui/components/sidebar";
import { cn } from "@kiroku/ui/lib/utils";
import { useLiveQuery } from "@tanstack/react-db";
import {
  Check,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { TagBadge } from "@/components/tags/tag-badge";
import { TagColorSelector } from "@/components/tags/tag-color-picker";
import { useMemoWorkspace } from "@/hooks/use-memo-workspace";
import { tagsCollection } from "@/lib/collections";

export function TagSidebarSection() {
  const { selectedTagIds, setSelectedTagIds, toggleTagFilter, tagSearchRef } =
    useMemoWorkspace();
  const { setOpenMobile } = useSidebar();

  const [tagSearch, setTagSearch] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState<TagColor>("sage");
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<TagColor>("sage");

  const { data: tags = [] } = useLiveQuery((q) =>
    q.from({ tag: tagsCollection }).orderBy(({ tag }) => tag.name, "asc")
  );

  const filteredTags = useMemo(() => {
    const query = tagSearch.trim().toLowerCase();
    if (!query) {
      return tags;
    }
    return tags.filter((tag) => tag.name.toLowerCase().includes(query));
  }, [tagSearch, tags]);

  const tagsById = useMemo(
    () => new Map<string, TagItem>(tags.map((tag) => [tag.id, tag])),
    [tags]
  );

  const handleClearTags = useCallback(() => {
    setSelectedTagIds([]);
  }, [setSelectedTagIds]);

  const handleToggleCreating = useCallback(() => {
    setIsCreating((prev) => !prev);
    setEditingTagId(null);
  }, []);

  const handleNewTagNameChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setNewTagName(event.target.value);
    },
    []
  );

  const handleTagSearchChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setTagSearch(event.target.value);
    },
    []
  );

  const handleCreate = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      const name = newTagName.trim();
      if (!name) {
        return;
      }
      const duplicate = tags.find(
        (tag) => tag.name.toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        toast.info(`Tag "${duplicate.name}" already exists`);
        setNewTagName("");
        setIsCreating(false);
        return;
      }

      insertTagOptimistic(tagsCollection, { name, color: newTagColor });
      setNewTagName("");
      setNewTagColor("sage");
      setIsCreating(false);
    },
    [newTagColor, newTagName, tags]
  );

  const startEditing = useCallback((tag: TagItem) => {
    setIsCreating(false);
    setEditingTagId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
  }, []);

  const cancelEditing = useCallback(() => {
    setEditingTagId(null);
  }, []);

  const handleEditNameChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setEditName(event.target.value);
    },
    []
  );

  const handleEditKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") {
        setEditingTagId(null);
      }
    },
    []
  );

  const handleSaveEdit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!editingTagId) {
        return;
      }
      const trimmed = editName.trim();
      if (!trimmed) {
        return;
      }
      updateTagOptimistic(tagsCollection, editingTagId, {
        name: trimmed,
        color: editColor,
      });
      setEditingTagId(null);
    },
    [editColor, editName, editingTagId]
  );

  const handleDeleteTag = useCallback(
    (tag: TagItem) => {
      deleteTagOptimistic(tagsCollection, tag.id);
      setSelectedTagIds(selectedTagIds.filter((id) => id !== tag.id));
      toast.success(`Deleted tag "${tag.name}"`);
    },
    [selectedTagIds, setSelectedTagIds]
  );

  const handleFilterButtonClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { tagId } = event.currentTarget.dataset;
      if (tagId) {
        toggleTagFilter(tagId);
        setOpenMobile(false);
      }
    },
    [setOpenMobile, toggleTagFilter]
  );

  const handleMenuEdit = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const { tagId } = event.currentTarget.dataset;
      const found = tagId ? tagsById.get(tagId) : undefined;
      if (found) {
        startEditing(found);
      }
    },
    [startEditing, tagsById]
  );

  const handleMenuDelete = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const { tagId } = event.currentTarget.dataset;
      const found = tagId ? tagsById.get(tagId) : undefined;
      if (found) {
        handleDeleteTag(found);
      }
    },
    [handleDeleteTag, tagsById]
  );

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel className="justify-between pr-8">
        <span>Tags</span>
        {selectedTagIds.length > 0 ? (
          <button
            className="rounded-md px-1.5 py-0.5 font-normal text-[11px] text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={handleClearTags}
            type="button"
          >
            Clear
          </button>
        ) : null}
      </SidebarGroupLabel>
      <SidebarGroupAction
        aria-label={isCreating ? "Close new tag form" : "Create tag"}
        onClick={handleToggleCreating}
        title={isCreating ? "Close" : "Create tag"}
        type="button"
      >
        {isCreating ? (
          <X className="size-3.5" />
        ) : (
          <Plus className="size-3.5" />
        )}
      </SidebarGroupAction>

      <SidebarGroupContent className="space-y-2">
        {isCreating ? (
          <form
            className="space-y-2.5 rounded-2xl border border-border bg-card/90 p-3 shadow-xs"
            onSubmit={handleCreate}
          >
            <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/45 px-2.5 py-1.5">
              <span className="text-[11px] text-muted-foreground">Preview</span>
              <TagBadge
                size="sm"
                tag={{
                  id: "new-preview",
                  name: newTagName.trim() || "tag-name",
                  color: newTagColor,
                }}
              />
            </div>

            <Input
              aria-label="New tag name"
              autoFocus
              className="h-8 text-xs"
              onChange={handleNewTagNameChange}
              placeholder="e.g. reading-notes"
              type="text"
              value={newTagName}
            />

            <TagColorSelector onChange={setNewTagColor} value={newTagColor} />

            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <Button
                onClick={handleToggleCreating}
                size="xs"
                type="button"
                variant="ghost"
              >
                Cancel
              </Button>
              <Button disabled={!newTagName.trim()} size="xs" type="submit">
                Create tag
              </Button>
            </div>
          </form>
        ) : null}

        {tags.length > 4 ? (
          <div className="relative px-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3 -translate-y-1/2 text-muted-foreground" />
            <SidebarInput
              aria-label="Filter tags"
              className="h-7 pl-7 text-xs"
              onChange={handleTagSearchChange}
              placeholder="Filter tags..."
              ref={tagSearchRef}
              type="text"
              value={tagSearch}
            />
          </div>
        ) : null}

        <SidebarMenu>
          {filteredTags.map((tag) => {
            const isSelected = selectedTagIds.includes(tag.id);
            const presentation = getTagBadgePresentation(tag.color);

            if (editingTagId === tag.id) {
              return (
                <li key={tag.id}>
                  <form
                    className="space-y-2.5 rounded-2xl border border-border bg-card p-3 shadow-xs"
                    onSubmit={handleSaveEdit}
                  >
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/45 px-2.5 py-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        Preview
                      </span>
                      <TagBadge
                        size="sm"
                        tag={{
                          id: tag.id,
                          name: editName.trim() || tag.name,
                          color: editColor,
                        }}
                      />
                    </div>

                    <Input
                      aria-label="Edit tag name"
                      autoFocus
                      className="h-8 text-xs"
                      onChange={handleEditNameChange}
                      onKeyDown={handleEditKeyDown}
                      type="text"
                      value={editName}
                    />

                    <TagColorSelector
                      onChange={setEditColor}
                      value={editColor}
                    />

                    <div className="flex items-center justify-end gap-1">
                      <Button
                        aria-label="Cancel tag edit"
                        onClick={cancelEditing}
                        size="xs"
                        type="button"
                        variant="ghost"
                      >
                        Cancel
                      </Button>
                      <Button
                        aria-label="Save tag edit"
                        disabled={!editName.trim()}
                        size="xs"
                        type="submit"
                      >
                        <Check className="size-3" />
                        <span>Save</span>
                      </Button>
                    </div>
                  </form>
                </li>
              );
            }

            return (
              <SidebarMenuItem key={tag.id}>
                <SidebarMenuButton
                  data-tag-id={tag.id}
                  isActive={isSelected}
                  onClick={handleFilterButtonClick}
                  size="sm"
                  type="button"
                >
                  <span
                    aria-hidden="true"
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
                  <span className="truncate">{tag.name}</span>
                </SidebarMenuButton>

                <SidebarMenuBadge className="right-6 text-[11px] text-muted-foreground">
                  {tag.memoCount}
                </SidebarMenuBadge>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <SidebarMenuAction
                        aria-label={`Actions for tag ${tag.name}`}
                        showOnHover
                      />
                    }
                  >
                    <MoreHorizontal className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      data-tag-id={tag.id}
                      onClick={handleMenuEdit}
                    >
                      <Pencil className="size-3.5" />
                      <span>Rename / Color</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      data-tag-id={tag.id}
                      onClick={handleMenuDelete}
                      variant="destructive"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Delete tag</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            );
          })}

          {tags.length === 0 && !isCreating ? (
            <li className="px-3 py-1.5 text-muted-foreground text-xs">
              Click + above to create a tag.
            </li>
          ) : null}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
