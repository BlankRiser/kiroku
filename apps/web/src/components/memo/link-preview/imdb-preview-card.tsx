import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import { formatRuntimeMinutes } from "@kiroku/shared/utils/media-titles";
import { Button } from "@kiroku/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { ArrowUpRight, Check, Clock, Copy, Film, Star, Tv } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

function formatVoteCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return String(count);
}

function ImdbMetadataRow({
  isTv,
  rating,
  releaseYear,
  reviewCount,
  runtimeLabel,
}: {
  isTv: boolean;
  rating: number | null | undefined;
  releaseYear: number | null | undefined;
  reviewCount: number | null | undefined;
  runtimeLabel: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className="inline-block size-1.5 shrink-0 rounded-full bg-amber-500" />
      <span className="font-medium text-foreground/85">IMDb</span>
      <span aria-hidden="true">·</span>
      <span>{isTv ? "TV Series" : "Movie"}</span>
      {releaseYear ? (
        <>
          <span aria-hidden="true">·</span>
          <span>{releaseYear}</span>
        </>
      ) : null}
      {runtimeLabel ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-0.5">
            <Clock className="size-3" />
            {runtimeLabel}
          </span>
        </>
      ) : null}
      {rating ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-0.5 font-medium text-amber-500">
            <Star className="size-3 fill-current" />
            {rating}
            {reviewCount ? (
              <span className="font-normal text-muted-foreground">
                ({formatVoteCount(reviewCount)})
              </span>
            ) : null}
          </span>
        </>
      ) : null}
    </div>
  );
}

interface ImdbPreviewCardProps {
  imageReady: boolean;
  preview: LinkPreviewItem;
}

export function ImdbPreviewCard({ imageReady, preview }: ImdbPreviewCardProps) {
  const { richMeta } = preview;
  const [isCopied, setIsCopied] = useState(false);

  const title = preview.title?.trim() || "IMDb Title";
  const isTv = richMeta?.mediaType === "tv";
  const runtimeLabel = richMeta?.runtimeMinutes
    ? formatRuntimeMinutes(richMeta.runtimeMinutes)
    : null;
  const genres = richMeta?.genres?.slice(0, 3) ?? [];
  const castLine = richMeta?.cast?.slice(0, 3).join(", ") ?? null;
  const creditsLine = [
    richMeta?.director ? `Dir. ${richMeta.director}` : null,
    castLine,
  ]
    .filter(Boolean)
    .join(" · ");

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
      className="group/imdb flex items-stretch gap-3 overflow-hidden rounded-xl border border-border/75 bg-card/85 p-2.5 shadow-2xs transition-colors duration-150 hover:border-border"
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
            {isTv ? <Tv className="size-7" /> : <Film className="size-7" />}
          </div>
        )}
      </a>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 py-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <ImdbMetadataRow
              isTv={isTv}
              rating={richMeta?.rating}
              releaseYear={richMeta?.releaseYear}
              reviewCount={richMeta?.reviewCount}
              runtimeLabel={runtimeLabel}
            />

            <a
              className="mt-0.5 block truncate font-medium text-[14px] text-foreground leading-snug hover:underline"
              href={preview.url}
              onClick={stopProp}
              rel="noopener noreferrer"
              target="_blank"
            >
              {title}
            </a>

            {creditsLine ? (
              <p className="mt-0.5 truncate text-muted-foreground text-xs">
                {creditsLine}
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
                    aria-label="Open on IMDb"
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
              <TooltipContent>Open on IMDb</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {preview.description ? (
          <p className="line-clamp-2 text-muted-foreground text-xs leading-relaxed">
            {preview.description}
          </p>
        ) : null}

        {genres.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {genres.map((genre) => (
              <span
                className="rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                key={genre}
              >
                {genre}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
