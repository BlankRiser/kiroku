import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { ArrowUpRight, BookOpen, Check, Copy, Star } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

const MAX_VISIBLE_GENRES = 3;

interface HardcoverPreviewCardProps {
  imageReady: boolean;
  preview: LinkPreviewItem;
}

export function HardcoverPreviewCard({
  imageReady,
  preview,
}: HardcoverPreviewCardProps) {
  const { richMeta } = preview;
  const [isCopied, setIsCopied] = useState(false);

  const title = preview.title?.trim() || "Hardcover Book";
  const authorsLine = richMeta?.authors?.join(", ") ?? null;
  const allGenres = richMeta?.genres ?? [];
  const visibleGenres = allGenres.slice(0, MAX_VISIBLE_GENRES);
  const hiddenGenres = allGenres.slice(MAX_VISIBLE_GENRES);

  const handleCopyUrl = useCallback(
    async (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        await copyTextToClipboard(preview.url);
        setIsCopied(true);
        toast.success("Link copied");
        setTimeout(() => setIsCopied(false), 1600);
      } catch {
        toast.error("Failed to copy link");
      }
    },
    [preview.url]
  );

  const stopProp = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
  }, []);

  return (
    <div
      className="group/book flex items-start gap-3 overflow-hidden rounded-xl border border-border/75 bg-card/85 p-2.5 shadow-2xs transition-colors duration-150 hover:border-border"
      data-memo-preview="true"
    >
      <a
        className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/60 sm:w-22"
        href={preview.url}
        onClick={stopProp}
        rel="noopener noreferrer"
        target="_blank"
      >
        {preview.image && imageReady ? (
          <img
            alt={title}
            className="size-full object-cover"
            height={132}
            loading="lazy"
            src={preview.image}
            width={88}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <BookOpen className="size-7" />
          </div>
        )}
      </a>

      <div className="flex min-w-0 flex-1 flex-col justify-start gap-1.5 py-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="inline-block size-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span className="font-medium text-foreground/85">Hardcover</span>
              <span aria-hidden="true">·</span>
              <span>Book</span>
              {richMeta?.releaseYear ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{richMeta.releaseYear}</span>
                </>
              ) : null}
              {richMeta?.pages ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{richMeta.pages} pages</span>
                </>
              ) : null}
              {richMeta?.rating ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 font-medium text-amber-500">
                    <Star className="size-3 fill-current" />
                    {richMeta.rating}
                    {richMeta.reviewCount ? (
                      <span className="font-normal text-muted-foreground">
                        ({richMeta.reviewCount.toLocaleString()})
                      </span>
                    ) : null}
                  </span>
                </>
              ) : null}
            </div>

            <a
              className="mt-0.5 block truncate font-medium text-[14px] text-foreground leading-snug hover:underline"
              href={preview.url}
              onClick={stopProp}
              rel="noopener noreferrer"
              target="_blank"
            >
              {title}
            </a>

            {authorsLine ? (
              <p className="truncate text-muted-foreground text-xs">
                by {authorsLine}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Copy link"
                    className="size-7 text-muted-foreground hover:text-foreground"
                    onClick={handleCopyUrl}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                {isCopied ? (
                  <Check className="size-3.5 text-primary" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </TooltipTrigger>
              <TooltipContent>Copy link</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <a
                    aria-label="Open on Hardcover"
                    className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    href={preview.url}
                    onClick={stopProp}
                    rel="noopener noreferrer"
                    target="_blank"
                  />
                }
              >
                <ArrowUpRight className="size-3.5" />
              </TooltipTrigger>
              <TooltipContent>Open on Hardcover</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {preview.description ? (
          <p className="line-clamp-3 text-muted-foreground text-xs leading-relaxed">
            {preview.description}
          </p>
        ) : null}

        {visibleGenres.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {visibleGenres.map((genre) => (
              <span
                className="rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                key={genre}
              >
                {genre}
              </span>
            ))}
            {hiddenGenres.length > 0 ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <span className="cursor-default rounded-md border border-border/60 bg-muted/35 px-1.5 py-0.5 text-[10.5px] text-muted-foreground tabular-nums" />
                  }
                >
                  +{hiddenGenres.length}
                </TooltipTrigger>
                <TooltipContent>{hiddenGenres.join(", ")}</TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
