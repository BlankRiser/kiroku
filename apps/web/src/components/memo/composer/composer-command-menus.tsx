import {
  getTagBadgePresentation,
  type TagColor,
} from "@kiroku/shared/constants/tags";
import type { TagItem } from "@kiroku/shared/schemas/memo";
import { cn } from "@kiroku/ui/lib/utils";
import {
  CheckSquare,
  Code2,
  Hash,
  Heading2,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
} from "lucide-react";
import { useCallback } from "react";

import type { SlashCommandOption } from "./markdown-editor-helpers";

const SLASH_COMMAND_ICONS: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  todo: CheckSquare,
  bullet: List,
  numbered: ListOrdered,
  heading: Heading2,
  quote: Quote,
  code: Code2,
  divider: Minus,
  link: Link2,
};

function preventBlurMouseDown(event: React.MouseEvent) {
  event.preventDefault();
}

export function SlashCommandMenu({
  commands,
  highlightedIndex,
  onSelectCommand,
}: {
  commands: readonly SlashCommandOption[];
  highlightedIndex: number;
  onSelectCommand: (commandId: string) => void;
}) {
  const handleItemClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { commandId } = event.currentTarget.dataset;
      if (commandId) {
        onSelectCommand(commandId);
      }
    },
    [onSelectCommand]
  );

  if (commands.length === 0) {
    return (
      <div
        aria-label="Slash commands"
        className="mx-3 mb-2 rounded-xl border border-border/80 bg-popover/95 px-3 py-2 text-muted-foreground text-xs shadow-md"
        role="listbox"
      >
        No matching formatting block. Keep typing or press Esc.
      </div>
    );
  }

  return (
    <div
      aria-label="Insert formatting block"
      className="mx-3 mb-2 max-h-56 overflow-y-auto rounded-xl border border-border/80 bg-popover/95 p-1 shadow-md"
      role="listbox"
    >
      <div className="px-2 py-1 font-medium text-[10.5px] text-muted-foreground uppercase tracking-wider">
        Insert block · ↑↓ &amp; Enter
      </div>
      {commands.map((command, index) => {
        const Icon = SLASH_COMMAND_ICONS[command.id] ?? Hash;
        const isHighlighted = index === highlightedIndex;
        return (
          <button
            aria-selected={isHighlighted}
            className={cn(
              "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
              isHighlighted
                ? "bg-accent text-accent-foreground"
                : "text-foreground/90 hover:bg-muted/70"
            )}
            data-command-id={command.id}
            key={command.id}
            onClick={handleItemClick}
            onMouseDown={preventBlurMouseDown}
            role="option"
            type="button"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background text-muted-foreground">
                <Icon className="size-3.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium text-[12.5px]">
                  {command.label}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {command.description}
                </p>
              </div>
            </div>
            {command.shortcut ? (
              <kbd className="shrink-0 rounded border border-border/70 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {command.shortcut}
              </kbd>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function InlineTagMenu({
  canCreateTag,
  highlightedIndex,
  query,
  tags,
  onCreateTag,
  onSelectTag,
}: {
  canCreateTag: boolean;
  highlightedIndex: number;
  onCreateTag: (name: string, color?: TagColor) => void;
  onSelectTag: (tagId: string) => void;
  query: string;
  tags: readonly TagItem[];
}) {
  const handleSelectClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { tagId } = event.currentTarget.dataset;
      if (tagId) {
        onSelectTag(tagId);
      }
    },
    [onSelectTag]
  );

  const handleCreateClick = useCallback(() => {
    const trimmed = query.trim();
    if (trimmed) {
      onCreateTag(trimmed, "sage");
    }
  }, [onCreateTag, query]);

  if (tags.length === 0 && !canCreateTag) {
    return null;
  }

  return (
    <div
      aria-label="Attach tag"
      className="mx-3 mb-2 max-h-52 overflow-y-auto rounded-xl border border-border/80 bg-popover/95 p-1 shadow-md"
      role="listbox"
    >
      <div className="px-2 py-1 font-medium text-[10.5px] text-muted-foreground uppercase tracking-wider">
        Attach tag · Tab or Enter
      </div>
      {tags.map((tag, index) => {
        const presentation = getTagBadgePresentation(tag.color);
        const isHighlighted = index === highlightedIndex;
        return (
          <button
            aria-selected={isHighlighted}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
              isHighlighted
                ? "bg-accent text-accent-foreground"
                : "text-foreground/90 hover:bg-muted/70"
            )}
            data-tag-id={tag.id}
            key={tag.id}
            onClick={handleSelectClick}
            onMouseDown={preventBlurMouseDown}
            role="option"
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
              <span className="truncate font-medium">{tag.name}</span>
            </span>
            <Hash className="size-3 shrink-0 text-muted-foreground" />
          </button>
        );
      })}

      {canCreateTag ? (
        <button
          aria-selected={highlightedIndex === tags.length}
          className={cn(
            "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
            highlightedIndex === tags.length
              ? "bg-accent text-accent-foreground"
              : "text-foreground/90 hover:bg-muted/70"
          )}
          onClick={handleCreateClick}
          onMouseDown={preventBlurMouseDown}
          role="option"
          type="button"
        >
          <Plus className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">
            Create &amp; attach tag{" "}
            <strong className="font-semibold">#{query.trim()}</strong>
          </span>
        </button>
      ) : null}
    </div>
  );
}
