import { getTagBadgePresentation } from "@kiroku/shared/constants/tags";
import type { TagItem } from "@kiroku/shared/schemas/memo";
import { Badge } from "@kiroku/ui/components/badge";
import { cn } from "@kiroku/ui/lib/utils";
import { X } from "lucide-react";
import { useCallback, useMemo } from "react";

interface TagBadgeProps {
  active?: boolean;
  className?: string;
  onClick?: (tagId: string, event: React.MouseEvent) => void;
  onRemove?: (tagId: string, event: React.MouseEvent) => void;
  size?: "sm" | "xs";
  tag: Pick<TagItem, "color" | "id" | "name">;
}

export function TagBadge({
  tag,
  active = false,
  onClick,
  onRemove,
  size = "xs",
  className,
}: TagBadgeProps) {
  const presentation = useMemo(
    () => getTagBadgePresentation(tag.color),
    [tag.color]
  );

  const handleClick = useCallback(
    (event: React.MouseEvent) => {
      onClick?.(tag.id, event);
    },
    [onClick, tag.id]
  );

  const handleRemove = useCallback(
    (event: React.MouseEvent) => {
      onRemove?.(tag.id, event);
    },
    [onRemove, tag.id]
  );

  const dotStyle = useMemo(
    () =>
      presentation.dotColor
        ? { backgroundColor: presentation.dotColor }
        : undefined,
    [presentation.dotColor]
  );

  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", presentation.dotClass)}
        style={dotStyle}
      />
      <span className="truncate">{tag.name}</span>
    </>
  );

  return (
    <Badge
      className={cn(
        "max-w-44 gap-1.5 border font-medium transition-colors",
        size === "xs" ? "h-5 px-2 py-0 text-[11px]" : "h-6 px-2.5 text-xs",
        presentation.pillClass,
        active ? "ring-2 ring-ring/50" : undefined,
        className
      )}
      style={presentation.pillStyle}
      variant="outline"
    >
      {onClick ? (
        <button
          className="inline-flex min-w-0 items-center gap-1.5 text-left outline-none hover:opacity-85"
          onClick={handleClick}
          type="button"
        >
          {content}
        </button>
      ) : (
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {content}
        </span>
      )}
      {onRemove ? (
        <button
          aria-label={`Remove tag ${tag.name}`}
          className="ml-0.5 rounded-full p-0.5 opacity-70 transition-opacity hover:bg-foreground/10 hover:opacity-100"
          onClick={handleRemove}
          type="button"
        >
          <X className="size-2.5" />
        </button>
      ) : null}
    </Badge>
  );
}
